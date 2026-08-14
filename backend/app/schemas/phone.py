from datetime import datetime

from pydantic import BaseModel

STATUS_WAITING = "waiting"
STATUS_CONNECTED = "connected"
STATUS_EXPIRED = "expired"


class PhoneSessionResponse(BaseModel):
    session_id: str
    short_code: str
    phone_path: str
    expires_at: datetime
    status: str


class SessionStatusResponse(BaseModel):
    session_id: str
    status: str
    expires_at: datetime


class SignalMessage(BaseModel):
    type: str
    sdp: str | None = None
    candidate: str | None = None
    sdp_mid: str | None = None
    sdp_mline_index: int | None = None
