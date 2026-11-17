from uuid import uuid4
import pytest
from app.database import (
    get_supabase_client,
    save_message,
    get_messages,
    update_conversation_name,
    save_human_reply,
    open_conversation_as_admin,
    mark_conversation_resolved,
    get_admin_conversations,
)


def test_database_lifecycle():
    client = get_supabase_client()
    cid = str(uuid4())

    try:
        # 1. Visitor message
        m1 = save_message(
            conversation_id=cid,
            role="visitor",
            content="Hello Prerna!",
            conversation_name="Alice",
            read=False,
            needs_attention=False,
        )
        assert m1["id"] is not None
        assert m1["role"] == "visitor"
        assert m1["read"] is False

        # 2. Avatar response with needs_attention
        m2 = save_message(
            conversation_id=cid,
            role="avatar",
            content="Hello Alice, I am Prernova.",
            needs_attention=True,
            read=False,
            tool_calls=[{"tool": "push_tool"}],
        )
        assert m2["needs_attention"] is True

        # 3. Verify get_messages
        messages = get_messages(cid)
        assert len(messages) == 2
        assert messages[0]["content"] == "Hello Prerna!"
        assert messages[1]["content"] == "Hello Alice, I am Prernova."

        # 4. Check admin inbox summaries
        summaries = get_admin_conversations()
        target = next((s for s in summaries if s["conversation_id"] == cid), None)
        assert target is not None
        assert target["is_unread"] is True
        assert target["needs_attention"] is True
        assert target["message_count"] == 2
        assert target["conversation_name"] == "Alice"

        # 5. Open conversation as admin (should mark read and clear attention)
        opened = open_conversation_as_admin(cid)
        assert len(opened) == 2
        assert all(row["read"] is True for row in opened)
        assert all(row["needs_attention"] is False for row in opened)

        # 6. Post human reply
        h_msg = save_human_reply(cid, "Hi Alice, Prerna here live!")
        assert h_msg["role"] == "human"
        assert h_msg["read"] is True
        assert h_msg["needs_attention"] is False

        # Verify updated count
        messages_after = get_messages(cid)
        assert len(messages_after) == 3

    finally:
        client.table("messages").delete().eq("conversation_id", cid).execute()
