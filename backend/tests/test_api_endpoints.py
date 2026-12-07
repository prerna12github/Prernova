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
    assert data["model"] == "openai/gpt-oss-20b"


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
        # Even if Groq responds or streams, the stored visitor message must be clamped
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


def test_cors_allows_vercel_frontend_with_credentials():
    vercel_origin = "https://prernova.vercel.app"

    preflight = client.options(
        "/admin/login",
        headers={
            "Origin": vercel_origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == vercel_origin
    assert preflight.headers.get("access-control-allow-credentials") == "true"

    me_res = client.get("/admin/me", headers={"Origin": vercel_origin})
    assert me_res.status_code == 200
    assert me_res.headers.get("access-control-allow-origin") == vercel_origin
    assert me_res.headers.get("access-control-allow-credentials") == "true"


def test_admin_cross_origin_cookie_attributes_and_authenticated_requests():
    vercel_origin = "https://prernova.vercel.app"
    cross_origin_headers = {
        "Origin": vercel_origin,
        "X-Forwarded-Proto": "https",
    }

    https_client = TestClient(app, base_url="https://testserver")

    # Unauthenticated request must remain protected
    unauth = https_client.get("/api/admin/conversations", headers=cross_origin_headers)
    assert unauth.status_code == 401

    # Login over HTTPS / cross-origin Vercel origin
    login_res = https_client.post(
        "/admin/login",
        json={"password": settings.admin_password},
        headers=cross_origin_headers,
    )
    assert login_res.status_code == 200
    assert login_res.json()["authenticated"] is True
    assert login_res.headers.get("access-control-allow-origin") == vercel_origin
    assert login_res.headers.get("access-control-allow-credentials") == "true"

    set_cookie_header = login_res.headers.get("set-cookie", "")
    set_cookie_lower = set_cookie_header.lower()
    assert f"{ADMIN_COOKIE_NAME}=" in set_cookie_header
    assert "httponly" in set_cookie_lower
    assert "secure" in set_cookie_lower
    assert "samesite=none" in set_cookie_lower
    assert "path=/" in set_cookie_lower

    # Browser-like automatic cookie persistence across subsequent requests
    me_res = https_client.get("/admin/me", headers=cross_origin_headers)
    assert me_res.status_code == 200
    assert me_res.json()["authenticated"] is True

    conv_list = https_client.get("/api/admin/conversations", headers=cross_origin_headers)
    assert conv_list.status_code == 200
    assert isinstance(conv_list.json(), list)

    db = get_supabase_client()
    cid = str(uuid4())
    try:
        https_client.post(
            "/api/chat",
            json={"message": "Q1", "conversation_id": cid, "name": "CrossOriginVisitor"},
            headers=cross_origin_headers,
        )
        history_res = https_client.get(
            f"/api/admin/conversations/{cid}",
            headers=cross_origin_headers,
        )
        assert history_res.status_code == 200
        assert history_res.json()["conversation_id"] == cid
        assert len(history_res.json()["messages"]) >= 1
    finally:
        db.table("messages").delete().eq("conversation_id", cid).execute()

    # Logout clears cookie with matching cross-origin attributes
    logout_res = https_client.post("/admin/logout", headers=cross_origin_headers)
    assert logout_res.status_code == 200
    assert logout_res.json()["authenticated"] is False
    logout_cookie_lower = logout_res.headers.get("set-cookie", "").lower()
    assert f"{ADMIN_COOKIE_NAME}=" in logout_cookie_lower
    assert "httponly" in logout_cookie_lower
    assert "secure" in logout_cookie_lower
    assert "samesite=none" in logout_cookie_lower
    assert "path=/" in logout_cookie_lower

    # Protected route rejects requests after logout
    after_logout = https_client.get("/api/admin/conversations", headers=cross_origin_headers)
    assert after_logout.status_code == 401
