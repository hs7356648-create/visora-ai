import io
import os
import threading

import numpy as np
from PIL import Image, UnidentifiedImageError

from app.core.config import get_settings
from app.schemas.detection import Box, Detection, DetectionResponse
from app.services import models

# Capped before the first PyTorch import. PyTorch/MKL read these at import time to
# size their CPU thread pools; a 1-thread pool is dramatically faster to spin up
# for the one-time cold-start, and threads are restored to the full core count
# before the model is marked READY (see load()). Real inference is unaffected.
# NumPy (already imported above, before this runs) keeps its default threads.
def _cap_cold_start_threads() -> None:
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    os.environ.setdefault("MKL_NUM_THREADS", "1")
    os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")


def _restore_threads() -> None:
    try:
        import torch

        torch.set_num_threads(max(1, os.cpu_count() or 1))
    except Exception:
        pass


class Detector:
    """Thread-safe Ultralytics YOLO wrapper.

    Exactly one model is loaded and kept in memory as the active model at a time.
    Model switching loads + warms the new model separately, then atomically swaps it
    in, so a failed load leaves the previously active model operational and /detect
    never observes a half-loaded model.
    """

    def __init__(self) -> None:
        self._model = None
        self._model_name: str | None = None
        self._lock = threading.Lock()
        self._load_lock = threading.Lock()
        self._loading = False
        self._loading_target: str | None = None
        self._ready = False
        self._load_count = 0
        self._last_error: str | None = None
        self.settings = get_settings()

    @property
    def loading(self) -> bool:
        with self._lock:
            return self._loading

    @property
    def loading_target(self) -> str | None:
        with self._lock:
            return self._loading_target

    @property
    def ready(self) -> bool:
        with self._lock:
            return self._ready

    @property
    def load_count(self) -> int:
        with self._lock:
            return self._load_count

    @property
    def current_model(self) -> str | None:
        with self._lock:
            return self._model_name

    @property
    def current_model_filename(self) -> str:
        with self._lock:
            name = self._model_name
        if name:
            return models.MODEL_REGISTRY.get(name, name)
        return self.settings.yolo_model

    @property
    def last_error(self) -> str | None:
        with self._lock:
            return self._last_error

    def _default_model_name(self) -> str | None:
        for name, filename in models.MODEL_REGISTRY.items():
            if filename == self.settings.yolo_model:
                return name
        return None

    def _load(self) -> None:
        """Load + warm the default model. Caller must hold _load_lock."""
        name = self._default_model_name() or next(iter(models.available_models()), None)
        if name is None:
            return
        with self._lock:
            self._loading = True
            self._loading_target = name
        try:
            self._activate(name)
        finally:
            with self._lock:
                self._loading = False
                self._loading_target = None

    def load(self) -> None:
        """Load the default YOLO model exactly once (thread-safe). Runs a warm-up so
        the first real /detect frame is fast instead of paying the cold-start cost."""
        with self._load_lock:
            with self._lock:
                if self._model is not None:
                    return
            self._load()

    def _activate(self, name: str) -> bool:
        """Load + warm the named model and atomically swap it in as the active model.

        Caller must hold _load_lock. Returns True on success. On failure the
        previously active model (if any) is left untouched."""
        filename = models.resolve_model(name)
        if filename is None:
            return False
        try:
            _cap_cold_start_threads()
            from ultralytics import YOLO

            new_model = YOLO(filename)
            # Restore full threads BEFORE the warm-up so the warm-up runs at the same
            # thread count as real inference (see original load() rationale).
            _restore_threads()
            self._warmup_model(new_model)
        except Exception:
            return False

        with self._lock:
            self._model = new_model
            self._model_name = name
            self._load_count += 1
            self._ready = True
            self._last_error = None
        return True

    def switch_model(self, name: str) -> dict[str, object]:
        """Switch the active model to ``name``. Validates against the allowlist and
        only loads files that exist on disk. A failed load raises and keeps the
        currently active model operational."""
        if models.resolve_model(name) is None:
            raise ValueError(f"Unknown or unavailable model: {name}")

        with self._load_lock:
            with self._lock:
                if self._model_name == name and self._model is not None:
                    return {
                        "model": self._model_name,
                        "state": "ready",
                        "loads": self._load_count,
                    }
            with self._lock:
                self._loading = True
                self._loading_target = name
            try:
                ok = self._activate(name)
            finally:
                with self._lock:
                    self._loading = False
                    self._loading_target = None
            if not ok:
                with self._lock:
                    self._last_error = f"Failed to load model '{name}'"
                raise RuntimeError(f"Could not load model '{name}'")

        with self._lock:
            return {
                "model": self._model_name,
                "state": "ready",
                "loads": self._load_count,
            }

    def _warmup_model(self, model) -> None:
        """Run one inference on a blank frame so the CPU kernel layout / auto-shape /
        torch graph are initialised before the user's first real frame."""
        warm = np.zeros((640, 640, 3), dtype=np.uint8)
        model.predict(
            source=warm,
            conf=self.settings.yolo_conf,
            iou=self.settings.yolo_iou,
            device=self.settings.yolo_device,
            verbose=False,
        )

    def detect_bytes(
        self,
        data: bytes,
        confidence: float | None = None,
        nms: float | None = None,
    ) -> DetectionResponse:
        """Run detection on raw image bytes. Raises ValueError if not a valid image.

        ``confidence`` overrides the server default (0.25) and ``nms`` overrides the
        server default (0.45) for this inference. When omitted (None) the server
        defaults are used, preserving existing behaviour. Uses the currently active
        model."""
        try:
            image = Image.open(io.BytesIO(data))
            image.load()
        except UnidentifiedImageError as exc:
            raise ValueError("Uploaded file is not a valid image") from exc

        width, height = image.size
        array = np.array(image.convert("RGB"))
        conf = self.settings.yolo_conf if confidence is None else confidence
        iou = self.settings.yolo_iou if nms is None else nms
        return self._predict(array, width, height, conf, iou)

    def _predict(
        self,
        image: np.ndarray,
        width: int,
        height: int,
        confidence: float,
        nms: float,
    ) -> DetectionResponse:
        if self._model is None:
            self.load()
        model = self._model
        if model is None:
            raise RuntimeError("No YOLO model is loaded")

        results = model.predict(
            source=image,
            conf=confidence,
            iou=nms,
            device=self.settings.yolo_device,
        )
        result = results[0]

        detections = []
        for item in result.summary():
            box = item["box"]
            x1, y1, x2, y2 = box["x1"], box["y1"], box["x2"], box["y2"]
            detections.append(
                Detection(
                    class_id=item["class"],
                    name=item["name"],
                    confidence=round(item["confidence"], 4),
                    box=Box(
                        x1=round(float(x1), 2),
                        y1=round(float(y1), 2),
                        x2=round(float(x2), 2),
                        y2=round(float(y2), 2),
                    ),
                )
            )

        return DetectionResponse(
            detections=detections,
            count=len(detections),
            image_width=width,
            image_height=height,
            inference_ms=round(sum(result.speed.values()), 2),
        )


_detector: Detector | None = None


def get_detector() -> Detector:
    global _detector
    if _detector is None:
        _detector = Detector()
    return _detector
