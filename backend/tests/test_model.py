import io
import threading

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.services import models
from app.services.detector import Detector, get_detector


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


def make_png_bytes(width: int = 320, height: int = 240) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), "red").save(buf, format="PNG")
    return buf.getvalue()


def _enable_fake(monkeypatch: pytest.MonkeyPatch, name: str) -> None:
    """Register an extra available model name that reuses the on-disk yolo11n.pt, so
    tests exercise model-switching without downloading anything."""
    monkeypatch.setattr(
        models, "MODEL_REGISTRY", {**models.MODEL_REGISTRY, name: "yolo11n.pt"}
    )
    monkeypatch.setattr(
        models,
        "resolve_model",
        lambda n: "yolo11n.pt" if n == name else models.MODEL_REGISTRY.get(n),
    )


class _FakeResults:
    speed = {"preprocess": 0, "inference": 0, "postprocess": 0}

    def summary(self):
        return []


class _FakeModel:
    calls: list[dict] = []

    def __init__(self):
        _FakeModel.calls = []

    def predict(self, source, conf, iou, device, **kwargs):
        _FakeModel.calls.append({"conf": conf, "iou": iou})
        return [_FakeResults()]


def test_get_available_models(client: TestClient) -> None:
    response = client.get("/model")
    assert response.status_code == 200
    body = response.json()
    assert body["state"] in ("ready", "loading", "idle")
    real = set(models.available_models())
    assert real.issubset(set(body["available"]))


def test_default_model_is_valid(client: TestClient) -> None:
    real = models.available_models()
    assert "yolo11n" in real


def test_valid_model_selection_accepted(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    _enable_fake(monkeypatch, "yolo11s")
    response = client.post("/model", json={"model": "yolo11s"})
    assert response.status_code == 200
    body = response.json()
    assert body["model"] == "yolo11s"
    assert body["state"] == "ready"


def test_invalid_model_rejected(client: TestClient) -> None:
    response = client.post("/model", json={"model": "does-not-exist"})
    assert response.status_code == 422


def test_model_path_is_restricted(client: TestClient) -> None:
    for bad in ["../../etc/passwd", "/abs/path.pt", "yolo11n.pt", "yolo11s.pt"]:
        response = client.post("/model", json={"model": bad})
        assert response.status_code == 422, bad


def test_model_load_failure_preserves_previous_active(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    det = get_detector()
    _enable_fake(monkeypatch, "failmodel")
    before = det.current_model

    def fail_activate(self, name):
        return False

    monkeypatch.setattr(Detector, "_activate", fail_activate)
    response = client.post("/model", json={"model": "failmodel"})
    assert response.status_code == 500
    assert det.current_model == before


def test_successful_model_change_updates_active_model(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    det = get_detector()
    _enable_fake(monkeypatch, "yolo11s")
    response = client.post("/model", json={"model": "yolo11s"})
    assert response.status_code == 200
    assert det.current_model == "yolo11s"
    assert det.load_count >= 1


def test_only_one_active_model_exposed(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    det = get_detector()
    _enable_fake(monkeypatch, "yolo11s")
    client.post("/model", json={"model": "yolo11s"})
    body = client.get("/model").json()
    assert body["model"] == "yolo11s"
    assert isinstance(det.current_model, str)


def test_detect_uses_currently_selected_model(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    det = get_detector()
    _enable_fake(monkeypatch, "yolo11s")
    response = client.post("/model", json={"model": "yolo11s"})
    assert response.status_code == 200
    assert det.current_model == "yolo11s"
    r = client.post(
        "/detect", files={"file": ("test.png", make_png_bytes(320, 240), "image/png")}
    )
    assert r.status_code == 200
    assert det.current_model == "yolo11s"


def test_confidence_still_reaches_predict(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    _enable_fake(monkeypatch, "fakeconf")

    def fake_activate(self, name):
        self._model = _FakeModel()
        self._model_name = name
        self._load_count += 1
        self._ready = True
        self._last_error = None
        return True

    monkeypatch.setattr(Detector, "_activate", fake_activate)
    client.post("/model", json={"model": "fakeconf"})
    r = client.post(
        "/detect",
        files={"file": ("test.png", make_png_bytes(320, 240), "image/png")},
        data={"confidence": "0.70"},
    )
    assert r.status_code == 200
    assert _FakeModel.calls and _FakeModel.calls[-1]["conf"] == 0.70


def test_nms_still_reaches_predict(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    _enable_fake(monkeypatch, "fakenms")

    def fake_activate(self, name):
        self._model = _FakeModel()
        self._model_name = name
        self._load_count += 1
        self._ready = True
        self._last_error = None
        return True

    monkeypatch.setattr(Detector, "_activate", fake_activate)
    client.post("/model", json={"model": "fakenms"})
    r = client.post(
        "/detect",
        files={"file": ("test.png", make_png_bytes(320, 240), "image/png")},
        data={"nms": "0.20"},
    )
    assert r.status_code == 200
    assert _FakeModel.calls and _FakeModel.calls[-1]["iou"] == 0.20


def test_old_model_active_while_new_loads(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    det = get_detector()
    _enable_fake(monkeypatch, "slowmodel")
    before = det.current_model

    entered = threading.Event()
    release = threading.Event()
    original_activate = Detector._activate

    def slow_activate(self, name):
        if name == "slowmodel":
            entered.set()
            assert release.wait(timeout=5)
        return original_activate(self, name)

    monkeypatch.setattr(Detector, "_activate", slow_activate)

    result: dict = {}

    def do_switch():
        try:
            result["body"] = det.switch_model("slowmodel")
        except Exception as exc:  # pragma: no cover
            result["error"] = exc

    t = threading.Thread(target=do_switch, daemon=True)
    t.start()
    assert entered.wait(timeout=5)
    # While the new model loads, the old model is still the active one.
    assert det.current_model == before
    release.set()
    t.join(timeout=10)
    assert det.current_model == "slowmodel"


def test_health_reports_current_model(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    det = get_detector()
    _enable_fake(monkeypatch, "yolo11s")
    try:
        client.post("/model", json={"model": "yolo11s"})
    except Exception:
        pass
    body = client.get("/health").json()
    assert body["model_name"] == det.current_model or body["state"] == "loading"


def test_repeated_model_change_requests_are_safe(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    det = get_detector()
    _enable_fake(monkeypatch, "yolo11s")
    before = det.load_count
    for _ in range(5):
        r = client.post("/model", json={"model": "yolo11s"})
        assert r.status_code == 200
    assert det.current_model == "yolo11s"
    # Re-selecting the active model must not trigger repeated loads.
    assert det.load_count <= before + 1
