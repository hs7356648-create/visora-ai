from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status

from app.core.config import get_settings
from app.schemas.detection import DetectionResponse
from app.services.detector import get_detector

router = APIRouter(prefix="/detect", tags=["detect"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/bmp", "image/gif"}


def _validate_confidence(confidence: float) -> None:
    if not (0.0 <= confidence <= 1.0):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="confidence must be a number between 0 and 1",
        )


def _validate_nms(nms: float) -> None:
    if not (0.0 <= nms <= 1.0):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="nms must be a number between 0 and 1",
        )


@router.post("", response_model=DetectionResponse)
async def detect_image(
    file: UploadFile = File(...),
    confidence: float | None = Form(default=None),
    nms: float | None = Form(default=None),
) -> DetectionResponse:
    conf = get_settings().yolo_conf if confidence is None else confidence
    iou = get_settings().yolo_iou if nms is None else nms
    _validate_confidence(conf)
    _validate_nms(iou)

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty")
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Image too large (max 10 MB)")

    content_type = file.content_type or ""
    if content_type and content_type != "application/octet-stream" and content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported content type '{content_type}'",
        )

    try:
        return get_detector().detect_bytes(contents, confidence=conf, nms=iou)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Detection failed") from exc