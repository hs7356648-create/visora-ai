from pydantic import BaseModel, Field


class ModelRequest(BaseModel):
    model: str = Field(min_length=1)


class ModelResponse(BaseModel):
    model: str
    state: str
    loads: int = 0
    available: list[str] = []
