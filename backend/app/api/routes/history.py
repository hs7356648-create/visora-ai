from fastapi import APIRouter

from app.storage.history import HistoryStore

router = APIRouter(prefix="/history", tags=["history"])

store = HistoryStore()


@router.get("")
def list_detections(limit: int = 20) -> list[dict]:
    return store.recent(limit)