import time


class HistoryStore:
    """In-memory history of detections. Replace with a DB later."""

    def __init__(self) -> None:
        self._records: list[dict] = []

    def add(self, record: dict) -> None:
        record.setdefault("timestamp", time.time())
        self._records.append(record)

    def recent(self, limit: int = 20) -> list[dict]:
        return list(reversed(self._records[-limit:]))