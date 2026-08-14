from pydantic import BaseModel, Field


class Box(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class Detection(BaseModel):
    class_id: int
    name: str
    confidence: float = Field(ge=0.0, le=1.0)
    box: Box


class DetectionResponse(BaseModel):
    detections: list[Detection]
    count: int
    image_width: int
    image_height: int
    inference_ms: float | None = None