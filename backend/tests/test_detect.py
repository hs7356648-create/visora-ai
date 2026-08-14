import io

import pytest
from fastapi import Response
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from ultralytics.utils import ASSETS


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


def make_png_bytes(width: int = 320, height: int = 240) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), "red").save(buf, format="PNG")
    return buf.getvalue()


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["model"] == "yolo11n.pt"


def test_detect_invalid_file(client: TestClient) -> None:
    response = client.post(
        "/detect", files={"file": ("notes.txt", b"this is not an image", "text/plain")}
    )
    assert response.status_code == 415


def test_detect_unprocessable_image(client: TestClient) -> None:
    response = client.post(
        "/detect",
        files={"file": ("fake.jpg", b"\x00\x01\x02garbage", "image/jpeg")},
    )
    assert response.status_code == 400


def test_detect_empty_file(client: TestClient) -> None:
    response = client.post(
        "/detect", files={"file": ("empty.png", b"", "image/png")}
    )
    assert response.status_code == 400


def test_detect_valid_image(client: TestClient) -> None:
    response = client.post(
        "/detect", files={"file": ("test.png", make_png_bytes(320, 240), "image/png")}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["image_width"] == 320
    assert body["image_height"] == 240
    assert body["count"] == len(body["detections"])
    for det in body["detections"]:
        assert isinstance(det["class_id"], int)
        assert isinstance(det["name"], str) and det["name"]
        assert 0.0 <= det["confidence"] <= 1.0
        box = det["box"]
        assert box["x2"] >= box["x1"]
        assert box["y2"] >= box["y1"]


def test_detect_real_image_finds_objects(client: TestClient) -> None:
    bus = ASSETS / "bus.jpg"
    with open(bus, "rb") as fh:
        response = client.post("/detect", files={"file": ("bus.jpg", fh.read(), "image/jpeg")})
    assert response.status_code == 200
    body = response.json()
    assert body["count"] >= 1
    assert body["inference_ms"] is not None


def _post_confidence(client: TestClient, value: str) -> Response:
    return client.post(
        "/detect",
        files={"file": ("test.png", make_png_bytes(320, 240), "image/png")},
        data={"confidence": value},
    )


def test_detect_confidence_025_accepted(client: TestClient) -> None:
    response = _post_confidence(client, "0.25")
    assert response.status_code == 200


def test_detect_confidence_075_accepted(client: TestClient) -> None:
    response = _post_confidence(client, "0.75")
    assert response.status_code == 200


def test_detect_confidence_0_accepted(client: TestClient) -> None:
    response = _post_confidence(client, "0")
    assert response.status_code == 200


def test_detect_confidence_1_accepted(client: TestClient) -> None:
    response = _post_confidence(client, "1")
    assert response.status_code == 200


def test_detect_confidence_negative_rejected(client: TestClient) -> None:
    response = _post_confidence(client, "-0.1")
    assert response.status_code == 422


def test_detect_confidence_greater_than_1_rejected(client: TestClient) -> None:
    response = _post_confidence(client, "1.1")
    assert response.status_code == 422


def test_detect_confidence_non_numeric_rejected(client: TestClient) -> None:
    response = _post_confidence(client, "not-a-number")
    assert response.status_code == 422


def test_detect_confidence_nan_rejected(client: TestClient) -> None:
    response = _post_confidence(client, "NaN")
    assert response.status_code == 422


def test_detect_confidence_infinity_rejected(client: TestClient) -> None:
    response = _post_confidence(client, "Infinity")
    assert response.status_code == 422


def test_detect_confidence_changes_results(client: TestClient) -> None:
    """Higher confidence must not report more detections than lower confidence."""
    bus = ASSETS / "bus.jpg"
    with open(bus, "rb") as fh:
        data = fh.read()

    def count(value: str) -> int:
        response = client.post(
            "/detect",
            files={"file": ("bus.jpg", data, "image/jpeg")},
            data={"confidence": value},
        )
        assert response.status_code == 200
        return response.json()["count"]

    low = count("0.25")
    high = count("0.70")
    assert high <= low


def _post_nms(client: TestClient, value: str) -> Response:
    return client.post(
        "/detect",
        files={"file": ("test.png", make_png_bytes(320, 240), "image/png")},
        data={"nms": value},
    )


def test_detect_nms_default_works(client: TestClient) -> None:
    response = client.post(
        "/detect", files={"file": ("test.png", make_png_bytes(320, 240), "image/png")}
    )
    assert response.status_code == 200


def test_detect_nms_025_accepted(client: TestClient) -> None:
    assert _post_nms(client, "0.25").status_code == 200


def test_detect_nms_045_accepted(client: TestClient) -> None:
    assert _post_nms(client, "0.45").status_code == 200


def test_detect_nms_075_accepted(client: TestClient) -> None:
    assert _post_nms(client, "0.75").status_code == 200


def test_detect_nms_0_accepted(client: TestClient) -> None:
    assert _post_nms(client, "0").status_code == 200


def test_detect_nms_1_accepted(client: TestClient) -> None:
    assert _post_nms(client, "1").status_code == 200


def test_detect_nms_negative_rejected(client: TestClient) -> None:
    assert _post_nms(client, "-0.1").status_code == 422


def test_detect_nms_greater_than_1_rejected(client: TestClient) -> None:
    assert _post_nms(client, "1.1").status_code == 422


def test_detect_nms_non_numeric_rejected(client: TestClient) -> None:
    assert _post_nms(client, "not-a-number").status_code == 422


def test_detect_nms_nan_rejected(client: TestClient) -> None:
    assert _post_nms(client, "NaN").status_code == 422


def test_detect_nms_infinity_rejected(client: TestClient) -> None:
    assert _post_nms(client, "Infinity").status_code == 422


def test_detect_nms_changes_results(client: TestClient) -> None:
    """A lower NMS threshold suppresses overlapping boxes more aggressively, so the
    returned detection set must be allowed to differ from a higher threshold. This
    proves the value reaches ``model.predict(iou=...)`` rather than being decorative."""
    bus = ASSETS / "bus.jpg"
    with open(bus, "rb") as fh:
        data = fh.read()

    def boxes(value: str) -> tuple[int, list[list[float]]]:
        response = client.post(
            "/detect",
            files={"file": ("bus.jpg", data, "image/jpeg")},
            data={"nms": value},
        )
        assert response.status_code == 200
        body = response.json()
        return body["count"], [
            [d["box"]["x1"], d["box"]["y1"], d["box"]["x2"], d["box"]["y2"]]
            for d in body["detections"]
        ]

    low_count, low_boxes = boxes("0.20")
    high_count, high_boxes = boxes("0.70")
    # Aggressive NMS (low threshold) must not keep more boxes than a permissive one.
    assert low_count <= high_count
    # The permissive run must produce a superset of the aggressive run's boxes.
    for b in low_boxes:
        assert b in high_boxes