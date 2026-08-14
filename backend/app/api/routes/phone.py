import json
import logging

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect, status

from app.schemas.phone import PhoneSessionResponse, SessionStatusResponse
from app.schemas.phone import STATUS_CONNECTED, STATUS_EXPIRED, STATUS_WAITING
from app.services.phone_session import get_phone_store

router = APIRouter(prefix="/phone", tags=["phone"])
logger = logging.getLogger(__name__)

VALID_SIGNAL_TYPES = {
    "offer",
    "answer",
    "candidate",
    "ping",
    "camera-start",
    "camera-stop",
    "media-ready",
    "end-session",
}
ROLES = {"controller", "phone"}


def _validate_signal(raw: str) -> tuple[dict | None, str | None]:
    try:
        payload = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return None, "invalid JSON"
    if not isinstance(payload, dict):
        return None, "signal must be a JSON object"
    msg_type = payload.get("type")
    if not isinstance(msg_type, str) or msg_type not in VALID_SIGNAL_TYPES:
        logger.warning("phone signaling: rejected unknown signal type %r", msg_type)
        return None, f"unknown signal type: {msg_type!r}"
    if msg_type in ("offer", "answer") and not isinstance(payload.get("sdp"), str):
        return None, "offer/answer requires a string 'sdp'"
    if msg_type == "candidate" and "candidate" not in payload:
        return None, "candidate signal requires a 'candidate' field"
    return payload, None


@router.post("/sessions", response_model=PhoneSessionResponse, status_code=status.HTTP_201_CREATED)
def create_session() -> PhoneSessionResponse:
    session = get_phone_store().create()
    return PhoneSessionResponse(
        session_id=session.session_id,
        short_code=session.short_code,
        phone_path=session.phone_path,
        expires_at=session.expires_at,
        status=STATUS_WAITING,
    )


@router.get("/sessions/{session_id}", response_model=SessionStatusResponse)
def get_session(session_id: str) -> SessionStatusResponse:
    store = get_phone_store()
    session = store.get_any(session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    if session.expired:
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Session expired")
    return SessionStatusResponse(
        session_id=session.session_id,
        status=STATUS_CONNECTED if session.claimed else STATUS_WAITING,
        expires_at=session.expires_at,
    )


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(session_id: str) -> None:
    get_phone_store().delete(session_id)


@router.websocket("/ws/{session_id}")
async def phone_signaling(websocket: WebSocket, session_id: str, role: str) -> None:
    if role not in ROLES:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="invalid role")
        return

    store = get_phone_store()
    if role == "phone":
        session, err = store.claim_phone(session_id, websocket)
    else:
        session, err = store.attach_controller(session_id, websocket)

    if session is None:
        reason = err if err is not None else "session unavailable"
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason=reason)
        return

    await websocket.accept()
    await websocket.send_json(
        {"type": "session", "status": STATUS_CONNECTED if session.claimed else STATUS_WAITING}
    )

    peer = store.peer_ws(session, websocket)
    if peer is not None:
        await peer.send_json({"type": "session", "status": STATUS_CONNECTED})

    try:
        while True:
            raw = await websocket.receive_text()
            payload, err = _validate_signal(raw)
            if payload is None:
                await websocket.send_json({"type": "error", "message": err})
                continue
            if payload["type"] == "ping":
                await websocket.send_json({"type": "pong"})
                continue
            peer = store.peer_ws(session, websocket)
            if peer is not None:
                await peer.send_text(raw)
    except WebSocketDisconnect:
        pass
    finally:
        store.detach(session_id, websocket)
