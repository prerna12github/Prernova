from uuid import uuid4
import pytest
from fastapi.testclient import TestClient

from app.main import app, admin_serializer, ADMIN_COOKIE_NAME, VISITOR_COOKIE_NAME, rate_limiter, chat_rate_limit
from app.config import settings
from app.database import get_supabase_client


client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "prernova"}


def test_get_config():
    res = client.get("/api/config")
    assert res.status_code == 200
    data = res.json()
    assert data["owner_name"] == "Prerna Kumari Sharma"
    assert data["model"] == "gemini-3.1-flash-lite"


def test_reset_conversation():
    res = client.post("/api/conversations/reset")
    assert res.status_code == 200
    data = res.json()
    assert "conversation_id" in data
    # Check visitor cookie set
    assert VISITOR_COOKIE_NAME in res.cookies
    assert res.cookies[VISITOR_COOKIE_NAME] == data["conversation_id"]


def test_get_conversation_invalid_uuid():
    res = client.get("/api/conversations/invalid-uuid-123")
    assert res.status_code == 400


def test_instant_faq_chat_and_history():
    db = get_supabase_client()
    cid = str(uuid4())

    try:
        # Submit Q3 via /api/chat
        res = client.post(
            "/api/chat",
            json={"message": "Q3", "conversation_id": cid, "name": "TestVisitor"},
        )
        assert res.status_code == 200
        assert "text/event-stream" in res.headers["content-type"]
        text = res.text
        assert "event: instant" in text
        assert "WBJECA" in text
        assert "62" in text

        # Verify conversation history was populated
        history_res = client.get(f"/api/conversations/{cid}")
        assert history_res.status_code == 200
        data = history_res.json()
        assert data["conversation_id"] == cid
        assert data["conversation_name"] == "TestVisitor"
        assert len(data["messages"]) == 2
        assert data["messages"][0]["role"] == "visitor"
        assert data["messages"][0]["content"] == "Q3"
        assert data["messages"][1]["role"] == "avatar"
        assert "62" in data["messages"][1]["content"]

    finally:
        db.table("messages").delete().eq("conversation_id", cid).execute()


def test_message_clamping():
    db = get_supabase_client()
    cid = str(uuid4())

    try:
        long_message = "A" * 25000
        res = client.post(
            "/api/chat",
            json={"message": long_message, "conversation_id": cid},
        )
        # Even if Gemini responds or streams, the stored visitor message must be clamped
        history_res = client.get(f"/api/conversations/{cid}")
        data = history_res.json()
        assert len(data["messages"]) >= 1
        stored_visitor_msg = data["messages"][0]["content"]
        assert len(stored_visitor_msg) < 25000
        assert "[...message truncated as it's too long;" in stored_visitor_msg
    finally:
        db.table("messages").delete().eq("conversation_id", cid).execute()


def test_rate_limiting():
    cid = str(uuid4())
    # Fill up the rate limit of 20
    for _ in range(20):
        rate_limiter.hit(chat_rate_limit, cid)

    # The 21st attempt should be rejected with 429
    res = client.post(
        "/api/chat",
        json={"message": "Hello", "conversation_id": cid},
    )
    assert res.status_code == 429
    assert "too quickly" in res.json()["detail"]


def test_admin_authentication_and_protected_routes():
    # 1. Unauthenticated access should be rejected with 401
    unauth = client.get("/api/admin/conversations")
    assert unauth.status_code == 401

    # 2. Login with wrong password
    bad_login = client.post("/admin/login", json={"password": "wrong-password"})
    assert bad_login.status_code == 401

    # 3. Login with correct password
    good_login = client.post("/admin/login", json={"password": settings.admin_password})
    assert good_login.status_code == 200
    assert good_login.json()["authenticated"] is True
    assert ADMIN_COOKIE_NAME in good_login.cookies

    # 4. Check admin/me with cookie
    me_res = client.get("/admin/me", cookies=good_login.cookies)
    assert me_res.status_code == 200
    assert me_res.json()["authenticated"] is True

    # 5. Access admin conversations list
    conv_list = client.get("/api/admin/conversations", cookies=good_login.cookies)
    assert conv_list.status_code == 200
    assert isinstance(conv_list.json(), list)

    # 6. Admin reply to conversation
    db = get_supabase_client()
    cid = str(uuid4())
    try:
        # Create a visitor message first
        client.post(
            "/api/chat",
            json={"message": "Q1", "conversation_id": cid, "name": "Bob"},
        )

        # Open thread as admin
        open_res = client.get(
            f"/api/admin/conversations/{cid}",
            cookies=good_login.cookies,
        )
        assert open_res.status_code == 200
        assert open_res.json()["conversation_id"] == cid

        # Send human reply
        reply_res = client.post(
            f"/api/admin/conversations/{cid}/reply",
            json={"content": "Hello Bob! Prerna here."},
            cookies=good_login.cookies,
        )
        assert reply_res.status_code == 200
        reply_data = reply_res.json()
        assert reply_data["role"] == "human"
        assert reply_data["content"] == "Hello Bob! Prerna here."

        # Mark resolved
        res_resolve = client.post(
            f"/api/admin/conversations/{cid}/resolve",
            cookies=good_login.cookies,
        )
        assert res_resolve.status_code == 200
        assert res_resolve.json()["status"] == "resolved"

    finally:
        db.table("messages").delete().eq("conversation_id", cid).execute()

    # 7. Logout
    logout_res = client.post("/admin/logout")
    assert logout_res.status_code == 200
    assert logout_res.json()["authenticated"] is False
