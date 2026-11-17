from uuid import uuid4
import pytest
from fastapi.testclient import TestClient

from app.main import app, ADMIN_COOKIE_NAME, VISITOR_COOKIE_NAME
from app.config import settings
from app.database import get_supabase_client


client = TestClient(app)


def test_complete_end_to_end_flow():
    db = get_supabase_client()
    cid1 = str(uuid4())
    cid2 = str(uuid4())

    try:
        # 1. Visitor 1 starts conversation and asks Q2
        res1 = client.post(
            "/api/chat",
            json={"message": "Q2", "conversation_id": cid1, "name": "Visitor One"},
        )
        assert res1.status_code == 200
        assert "event: instant" in res1.text
        assert "Kalyani Government Engineering College" in res1.text

        # 2. Visitor 2 starts conversation and asks Q4
        res2 = client.post(
            "/api/chat",
            json={"message": "Q4", "conversation_id": cid2, "name": "Visitor Two"},
        )
        assert res2.status_code == 200
        assert "event: instant" in res2.text
        assert "Python" in res2.text

        # 3. Verify conversation isolation
        v1_thread = client.get(f"/api/conversations/{cid1}").json()
        v2_thread = client.get(f"/api/conversations/{cid2}").json()

        assert len(v1_thread["messages"]) == 2
        assert len(v2_thread["messages"]) == 2
        assert v1_thread["conversation_name"] == "Visitor One"
        assert v2_thread["conversation_name"] == "Visitor Two"
        assert "Kalyani Government Engineering College" in v1_thread["messages"][1]["content"]
        assert "Kalyani Government Engineering College" not in v2_thread["messages"][1]["content"]

        # 4. Admin logs in
        login_res = client.post("/admin/login", json={"password": settings.admin_password})
        assert login_res.status_code == 200
        admin_cookies = login_res.cookies

        # 5. Admin lists conversations and verifies both appear
        inbox = client.get("/api/admin/conversations", cookies=admin_cookies).json()
        ids = [c["conversation_id"] for c in inbox]
        assert cid1 in ids
        assert cid2 in ids

        # 6. Admin opens Visitor 1's conversation (marks as read)
        opened = client.get(f"/api/admin/conversations/{cid1}", cookies=admin_cookies).json()
        assert opened["conversation_id"] == cid1
        assert all(m["read"] is True for m in opened["messages"])

        # 7. Admin sends human reply to Visitor 1
        reply_res = client.post(
            f"/api/admin/conversations/{cid1}/reply",
            json={"content": "Hi Visitor One, Prerna here! Thanks for stopping by."},
            cookies=admin_cookies,
        )
        assert reply_res.status_code == 200
        assert reply_res.json()["role"] == "human"

        # 8. Visitor 1 polls conversation and receives the human response
        v1_updated = client.get(f"/api/conversations/{cid1}").json()
        assert len(v1_updated["messages"]) == 3
        assert v1_updated["messages"][2]["role"] == "human"
        assert "Prerna here!" in v1_updated["messages"][2]["content"]

        # 9. Verify Visitor 2 is completely unaffected
        v2_check = client.get(f"/api/conversations/{cid2}").json()
        assert len(v2_check["messages"]) == 2
        assert all(m["role"] != "human" for m in v2_check["messages"])

    finally:
        # Clean up database test messages
        db.table("messages").delete().eq("conversation_id", cid1).execute()
        db.table("messages").delete().eq("conversation_id", cid2).execute()
