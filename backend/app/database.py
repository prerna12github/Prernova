from collections import defaultdict
from functools import lru_cache
from typing import Any

from supabase import Client, create_client

from app.config import settings


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    """Create and reuse the Supabase client."""
    return create_client(
        settings.supabase_url,
        settings.supabase_key,
    )


def save_message(
    conversation_id: str,
    role: str,
    content: str,
    conversation_name: str | None = None,
    needs_attention: bool = False,
    read: bool = False,
    tool_calls: Any = None,
) -> dict:
    """Save a message in the Supabase messages table."""
    message = {
        "conversation_id": conversation_id,
        "role": role,
        "content": content,
        "needs_attention": needs_attention,
        "read": read,
    }

    if conversation_name is not None:
        message["conversation_name"] = conversation_name

    if tool_calls is not None:
        message["tool_calls"] = tool_calls

    result = (
        get_supabase_client()
        .table("messages")
        .insert(message)
        .execute()
    )

    return result.data[0] if result.data else {}


def get_messages(conversation_id: str) -> list[dict]:
    """Retrieve messages from a conversation in chronological order."""
    result = (
        get_supabase_client()
        .table("messages")
        .select("*")
        .eq("conversation_id", conversation_id)
        .order("created_at", desc=False)
        .execute()
    )

    return result.data or []


def get_conversation_name(conversation_id: str) -> str | None:
    """Retrieve the conversation name if one has been set."""
    result = (
        get_supabase_client()
        .table("messages")
        .select("conversation_name")
        .eq("conversation_id", conversation_id)
        .not_.is_("conversation_name", "null")
        .limit(1)
        .execute()
    )
    if result.data and result.data[0].get("conversation_name"):
        return result.data[0]["conversation_name"]
    return None


def update_conversation_name(conversation_id: str, conversation_name: str) -> None:
    """Update conversation_name for all messages in a conversation."""
    get_supabase_client().table("messages").update({
        "conversation_name": conversation_name,
    }).eq("conversation_id", conversation_id).execute()


def save_human_reply(
    conversation_id: str,
    content: str,
    conversation_name: str | None = None,
) -> dict:
    """Save a reply sent by the human owner from the admin panel."""
    return save_message(
        conversation_id=conversation_id,
        role="human",
        content=content,
        conversation_name=conversation_name,
        needs_attention=False,
        read=True,
    )


def open_conversation_as_admin(conversation_id: str) -> list[dict]:
    """
    Open a conversation in the admin dashboard:
    Mark all messages in the thread as read and clear needs_attention,
    returning the full thread in chronological order.
    """
    client = get_supabase_client()

    # PostgREST single round-trip update returning all rows
    update_res = (
        client.table("messages")
        .update({"read": True, "needs_attention": False})
        .eq("conversation_id", conversation_id)
        .execute()
    )

    rows = update_res.data or []
    if not rows:
        # If no rows were updated (e.g. all were already read), fetch them directly
        rows = get_messages(conversation_id)
    else:
        # Sort chronologically
        rows.sort(key=lambda item: item.get("created_at", ""))

    return rows


def mark_conversation_resolved(conversation_id: str) -> None:
    """Clear the needs_attention flag on a conversation."""
    get_supabase_client().table("messages").update({
        "needs_attention": False,
    }).eq("conversation_id", conversation_id).execute()


def get_admin_conversations(limit: int = 500) -> list[dict]:
    """
    Retrieve summarized conversation threads for the admin inbox,
    sorted by most recent activity descending.
    """
    client = get_supabase_client()
    result = (
        client.table("messages")
        .select("*")
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )

    rows = result.data or []
    grouped: dict[str, list[dict]] = defaultdict(list)

    for row in rows:
        cid = str(row["conversation_id"])
        grouped[cid].append(row)

    summaries = []
    for cid, msg_list in grouped.items():
        # Rows were loaded created_at desc, so the first row is the newest message
        latest = msg_list[0]

        # Oldest message is the last one in desc order
        oldest = msg_list[-1]

        # Extract conversation name if present in any message
        convo_name = None
        for m in msg_list:
            if m.get("conversation_name"):
                convo_name = m["conversation_name"]
                break

        # Check if any visitor message is unread
        has_unread = any(
            m.get("role") == "visitor" and not m.get("read", False)
            for m in msg_list
        )

        # Check if conversation needs human attention
        needs_attention = any(
            m.get("needs_attention", False)
            for m in msg_list
        )

        summaries.append({
            "conversation_id": cid,
            "conversation_name": convo_name,
            "last_message": latest.get("content", "")[:120],
            "last_message_at": latest.get("created_at"),
            "started_at": oldest.get("created_at"),
            "last_role": latest.get("role"),
            "is_unread": has_unread,
            "needs_attention": needs_attention,
            "message_count": len(msg_list),
        })

    # Sort summaries by latest activity descending
    summaries.sort(
        key=lambda s: s.get("last_message_at") or "",
        reverse=True,
    )

    return summaries
