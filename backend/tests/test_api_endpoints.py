import json
from uuid import UUID, uuid4
import pytest
from fastapi.testclient import TestClient

from app.main import (
    app,
    admin_serializer,
    ADMIN_COOKIE_NAME,
    VISITOR_COOKIE_NAME,
    VISITOR_COOKIE_MAX_AGE,
    rate_limiter,
    chat_rate_limit,
)
from app.config import settings
from app.database import get_supabase_client
from app.knowledge import get_instant_answer


client = TestClient(app)


def _parse_sse_events(raw_text: str) -> list[tuple[str, dict | str]]:
    events: list[tuple[str, dict | str]] = []
    for chunk in raw_text.strip().split("\n\n"):
        if not chunk.strip():
            continue
        event_type = "message"
        data_text = ""
        for line in chunk.split("\n"):
            if line.startswith("event: "):
                event_type = line[7:].strip()
            elif line.startswith("data: "):
                data_text = line[6:]
        if data_text:
            try:
                events.append((event_type, json.loads(data_text)))
            except json.JSONDecodeError:
                events.append((event_type, data_text))
    return events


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


def test_instant_faq_sse_emits_answer_once_without_duplicate_delta():
    db = get_supabase_client()
    cid = str(uuid4())
    expected_answer = get_instant_answer("Q7")
    assert expected_answer is not None

    try:
        res = client.post(
            "/api/chat",
            json={"message": "Q7", "conversation_id": cid},
        )
        assert res.status_code == 200
        events = _parse_sse_events(res.text)
        event_names = [evt for evt, _ in events]

        # Instant FAQ stream must emit instant and done, without a duplicate delta payload
        assert event_names == ["instant", "done"]

        instant_payload = events[0][1]
        done_payload = events[1][1]
        assert isinstance(instant_payload, dict)
        assert isinstance(done_payload, dict)
        assert instant_payload["faq"] == 7
        assert instant_payload["content"] == expected_answer
        assert done_payload["content"] == expected_answer

        # Stored avatar message must contain the formatted FAQ answer exactly once
        history_res = client.get(f"/api/conversations/{cid}")
        assert history_res.status_code == 200
        messages = history_res.json()["messages"]
        assert len(messages) == 2
        assert messages[1]["role"] == "avatar"
        assert messages[1]["content"] == expected_answer
        assert messages[1]["content"].count(expected_answer) == 1
    finally:
        db.table("messages").delete().eq("conversation_id", cid).execute()


def test_visitor_cookie_attributes_for_https_and_http():
    # Local HTTP development preserves SameSite=lax without Secure (when COOKIE_SECURE is unset/false)
    local_reset = client.post("/api/conversations/reset")
    assert local_reset.status_code == 200
    local_cookie = local_reset.headers.get("set-cookie", "").lower()
    assert f"{VISITOR_COOKIE_NAME}=" in local_cookie
    assert "samesite=lax" in local_cookie
    assert "path=/" in local_cookie
    assert f"max-age={VISITOR_COOKIE_MAX_AGE}" in local_cookie
    if not settings.cookie_secure:
        assert "; secure" not in local_cookie

    # Production / HTTPS cross-origin sets SameSite=none and Secure
    https_client = TestClient(app, base_url="https://testserver")
    cross_origin_headers = {
        "Origin": "https://prernova.vercel.app",
        "X-Forwarded-Proto": "https",
    }

    https_reset = https_client.post("/api/conversations/reset", headers=cross_origin_headers)
    assert https_reset.status_code == 200
    https_reset_cookie = https_reset.headers.get("set-cookie", "").lower()
    assert f"{VISITOR_COOKIE_NAME}=" in https_reset_cookie
    assert "samesite=none" in https_reset_cookie
    assert "secure" in https_reset_cookie
    assert "path=/" in https_reset_cookie
    assert f"max-age={VISITOR_COOKIE_MAX_AGE}" in https_reset_cookie

    db = get_supabase_client()
    cid = https_reset.json()["conversation_id"]
    try:
        https_chat = https_client.post(
            "/api/chat",
            json={"message": "Q1", "conversation_id": cid},
            headers=cross_origin_headers,
        )
        assert https_chat.status_code == 200
        https_chat_cookie = https_chat.headers.get("set-cookie", "").lower()
        assert f"{VISITOR_COOKIE_NAME}={cid}".lower() in https_chat_cookie
        assert "samesite=none" in https_chat_cookie
        assert "secure" in https_chat_cookie
        assert "path=/" in https_chat_cookie
        assert f"max-age={VISITOR_COOKIE_MAX_AGE}" in https_chat_cookie
    finally:
        db.table("messages").delete().eq("conversation_id", cid).execute()


def test_chat_sse_includes_conversation_id_and_restores_across_requests():
    db = get_supabase_client()
    https_client = TestClient(app, base_url="https://testserver")
    cross_origin_headers = {
        "Origin": "https://prernova.vercel.app",
        "X-Forwarded-Proto": "https",
    }

    cid: str | None = None
    try:
        # 1. First message without conversation_id: backend mints one and returns it in SSE events & cookie
        first_res = https_client.post(
            "/api/chat",
            json={"message": "Q2", "conversation_id": None, "name": "ReturningVisitor"},
            headers=cross_origin_headers,
        )
        assert first_res.status_code == 200
        events = _parse_sse_events(first_res.text)
        instant_events = [data for evt, data in events if evt == "instant" and isinstance(data, dict)]
        done_events = [data for evt, data in events if evt == "done" and isinstance(data, dict)]
        assert len(instant_events) == 1
        assert len(done_events) == 1

        cid = instant_events[0].get("conversation_id")
        assert cid is not None
        assert done_events[0].get("conversation_id") == cid
        assert str(UUID(cid, version=4)) == cid

        # 2. Second message without explicit body conversation_id reuses cookie-stored conversation
        second_res = https_client.post(
            "/api/chat",
            json={"message": "Q3", "conversation_id": None},
            headers=cross_origin_headers,
        )
        assert second_res.status_code == 200
        second_events = _parse_sse_events(second_res.text)
        second_done = [data for evt, data in second_events if evt == "done" and isinstance(data, dict)]
        assert second_done[0].get("conversation_id") == cid

        # 3. Page refresh / Admin->Viewer return restores full history for that conversation_id
        history_res = https_client.get(
            f"/api/conversations/{cid}",
            headers=cross_origin_headers,
        )
        assert history_res.status_code == 200
        history = history_res.json()
        assert history["conversation_id"] == cid
        assert history["conversation_name"] == "ReturningVisitor"
        assert len(history["messages"]) == 4
        assert history["messages"][0]["content"] == "Q2"
        assert history["messages"][2]["content"] == "Q3"

        # 4. Explicit reset mints a new conversation_id without deleting old messages
        reset_res = https_client.post("/api/conversations/reset", headers=cross_origin_headers)
        assert reset_res.status_code == 200
        new_cid = reset_res.json()["conversation_id"]
        assert str(UUID(new_cid, version=4)) == new_cid
        assert new_cid != cid

        new_history = https_client.get(
            f"/api/conversations/{new_cid}",
            headers=cross_origin_headers,
        ).json()
        assert new_history["messages"] == []

        # Original messages remain intact in Supabase
        preserved = https_client.get(
            f"/api/conversations/{cid}",
            headers=cross_origin_headers,
        ).json()
        assert len(preserved["messages"]) == 4

    finally:
        if cid:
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
