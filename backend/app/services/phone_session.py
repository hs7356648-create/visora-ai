import secrets
import threading
import time
from dataclasses import dataclass, field

from app.core.config import get_settings

STATUS_WAITING = "waiting"
STATUS_CONNECTED = "connected"
STATUS_EXPIRED = "expired"


@dataclass
class PhoneSession:
    session_id: str
    short_code: str
    phone_path: str
    created_at: float
    expires_at: float
    claimed: bool = False
    controller_present: bool = False
    phone_present: bool = False
    controller_ws: object | None = field(default=None, repr=False)
    phone_ws: object | None = field(default=None, repr=False)

    @property
    def expired(self) -> bool:
        return time.time() >= self.expires_at


class PhoneSessionStore:
    """In-memory, thread-safe registry of short-lived pairing sessions."""

    def __init__(self) -> None:
        self._sessions: dict[str, PhoneSession] = {}
        self._lock = threading.Lock()
        self._settings = get_settings()

    def create(self) -> PhoneSession:
        session_id = secrets.token_urlsafe(24)
        digits = self._settings.phone_short_code_digits
        short_code = str(secrets.randbelow(10**digits)).zfill(digits)
        now = time.time()
        session = PhoneSession(
            session_id=session_id,
            short_code=short_code,
            phone_path=f"/phone/{session_id}",
            created_at=now,
            expires_at=now + self._settings.phone_session_ttl_seconds,
        )
        with self._lock:
            self._sessions[session_id] = session
        return session

    def get(self, session_id: str) -> PhoneSession | None:
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None or session.expired:
                if session is not None:
                    self._sessions.pop(session_id, None)
                return None
            return session

    def get_any(self, session_id: str) -> PhoneSession | None:
        with self._lock:
            return self._sessions.get(session_id)

    def claim_phone(self, session_id: str, ws: object) -> tuple[PhoneSession | None, str | None]:
        """Claim a session for the phone. Returns (session, error)."""
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None or session.expired:
                return None, STATUS_EXPIRED
            if session.claimed:
                return None, "session already claimed by another phone"
            session.claimed = True
            session.phone_present = True
            session.phone_ws = ws
            return session, None

    def attach_controller(self, session_id: str, ws: object) -> tuple[PhoneSession | None, str | None]:
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None or session.expired:
                return None, STATUS_EXPIRED
            if session.controller_present:
                return None, "session already has a controller"
            session.controller_present = True
            session.controller_ws = ws
            return session, None

    def detach(self, session_id: str, ws: object) -> None:
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None:
                return
            if session.phone_ws is ws:
                session.phone_present = False
                session.phone_ws = None
                # Release the phone claim so a reconnecting phone can rejoin the
                # same session (camera stop/start must not end the pairing).
                session.claimed = False
            if session.controller_ws is ws:
                session.controller_present = False
                session.controller_ws = None
            if not session.phone_present and not session.controller_present:
                self._sessions.pop(session_id, None)

    def peer_ws(self, session: PhoneSession, self_ws: object) -> object | None:
        with self._lock:
            if self_ws is session.phone_ws:
                return session.controller_ws
            return session.phone_ws

    def delete(self, session_id: str) -> bool:
        with self._lock:
            return self._sessions.pop(session_id, None) is not None

    def expire_now(self, session_id: str) -> None:
        """Force a session to expire (used by tests)."""
        with self._lock:
            session = self._sessions.get(session_id)
            if session is not None:
                session.expires_at = 0

    def status(self, session_id: str) -> str:
        session = self.get(session_id)
        if session is None:
            return STATUS_EXPIRED
        if session.claimed:
            return STATUS_CONNECTED
        return STATUS_WAITING


_phone_store: PhoneSessionStore | None = None
_store_lock = threading.Lock()


def get_phone_store() -> PhoneSessionStore:
    global _phone_store
    if _phone_store is None:
        with _store_lock:
            if _phone_store is None:
                _phone_store = PhoneSessionStore()
    return _phone_store
