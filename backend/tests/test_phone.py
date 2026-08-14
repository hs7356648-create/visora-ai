import pytest
from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient

from app.main import app
from app.services.phone_session import get_phone_store


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture()
def store():
    store = get_phone_store()
    return store


def create_session(client: TestClient) -> dict:
    response = client.post("/phone/sessions")
    assert response.status_code == 201
    return response.json()


def test_create_session(client: TestClient) -> None:
    body = create_session(client)
    assert body["session_id"]
    assert len(body["short_code"]) == 6 and body["short_code"].isdigit()
    assert body["phone_path"].startswith("/phone/")
    assert body["status"] == "waiting"
    assert body["expires_at"]


def test_get_session_valid(client: TestClient) -> None:
    body = create_session(client)
    response = client.get(f"/phone/sessions/{body['session_id']}")
    assert response.status_code == 200
    assert response.json()["status"] == "waiting"


def test_invalid_session(client: TestClient) -> None:
    response = client.get("/phone/sessions/does-not-exist")
    assert response.status_code == 404


def test_expired_session(client: TestClient, store) -> None:
    body = create_session(client)
    store.expire_now(body["session_id"])
    response = client.get(f"/phone/sessions/{body['session_id']}")
    assert response.status_code == 410


def test_phone_join_valid(client: TestClient) -> None:
    body = create_session(client)
    with client.websocket_connect(f"/phone/ws/{body['session_id']}?role=phone") as ws:
        msg = ws.receive_json()
        assert msg["type"] == "session"
        assert msg["status"] == "connected"
        assert client.get(f"/phone/sessions/{body['session_id']}").json()["status"] == "connected"


def test_phone_join_invalid_session(client: TestClient) -> None:
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/phone/ws/does-not-exist?role=phone"):
            pass


def test_phone_join_expired_session(client: TestClient, store) -> None:
    body = create_session(client)
    store.expire_now(body["session_id"])
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/phone/ws/{body['session_id']}?role=phone"):
            pass


def test_duplicate_phone_join(client: TestClient) -> None:
    body = create_session(client)
    with client.websocket_connect(f"/phone/ws/{body['session_id']}?role=phone"):
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(f"/phone/ws/{body['session_id']}?role=phone"):
                pass


def test_invalid_role(client: TestClient) -> None:
    body = create_session(client)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/phone/ws/{body['session_id']}?role=hacker"):
            pass


def test_session_cleanup(client: TestClient, store) -> None:
    body = create_session(client)
    session_id = body["session_id"]
    with client.websocket_connect(f"/phone/ws/{session_id}?role=phone"):
        pass
    assert client.get(f"/phone/sessions/{session_id}").status_code == 404


def test_delete_session(client: TestClient) -> None:
    body = create_session(client)
    response = client.delete(f"/phone/sessions/{body['session_id']}")
    assert response.status_code == 204
    assert client.get(f"/phone/sessions/{body['session_id']}").status_code == 404


def test_signaling_message_validation(client: TestClient) -> None:
    body = create_session(client)
    session_id = body["session_id"]
    with client.websocket_connect(f"/phone/ws/{session_id}?role=controller") as controller, client.websocket_connect(
        f"/phone/ws/{session_id}?role=phone"
    ) as phone:
        controller.receive_json()
        phone.receive_json()
        joined = controller.receive_json()
        assert joined["type"] == "session"
        assert joined["status"] == "connected"

        controller.send_json({"type": "bogus"})
        error = controller.receive_json()
        assert error["type"] == "error"

        controller.send_json("this is not json")
        error = controller.receive_json()
        assert error["type"] == "error"

        controller.send_json({"type": "candidate", "candidate": "candidate:1 1 udp 1 host 0.0.0.0 typ host", "sdpMid": "0"})
        relayed = phone.receive_json()
        assert relayed["type"] == "candidate"
        assert relayed["candidate"].startswith("candidate:")
