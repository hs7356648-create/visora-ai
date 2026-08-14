from fastapi import APIRouter, HTTPException, status

from app.schemas.model import ModelRequest, ModelResponse
from app.services import models
from app.services.detector import get_detector

router = APIRouter(prefix="/model", tags=["model"])


def _model_response(detector) -> ModelResponse:
    name = detector.current_model or ""
    state = "ready" if detector.ready else ("loading" if detector.loading else "idle")
    return ModelResponse(
        model=name,
        state=state,
        loads=detector.load_count,
        available=sorted(models.available_models()),
    )


@router.get("", response_model=ModelResponse)
def get_current_model() -> ModelResponse:
    return _model_response(get_detector())


@router.post("", response_model=ModelResponse)
def select_model(request: ModelRequest) -> ModelResponse:
    detector = get_detector()
    try:
        detector.switch_model(request.model)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc
    return _model_response(detector)
