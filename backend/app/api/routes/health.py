from fastapi import APIRouter

from app.core.config import get_settings
from app.services import models
from app.services.detector import get_detector

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict[str, str]:
    settings = get_settings()
    detector = get_detector()
    state = "ready" if detector.ready else ("loading" if detector.loading else "idle")
    return {
        "status": "ok",
        "version": "0.1.0",
        "model": detector.current_model_filename,
        "device": settings.yolo_device,
        "state": state,
        "loads": str(detector.load_count),
        "model_name": detector.current_model or "",
        "loading_model": detector.loading_target or "",
        "available_models": ",".join(sorted(models.available_models())),
    }