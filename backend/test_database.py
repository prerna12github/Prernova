from uuid import uuid4

from app.database import (
    get_supabase_client,
    save_message,
    get_messages,
)


def main():
    conversation_id = str(uuid4())
    client = get_supabase_client()
    inserted_id = None

    try:
        # Save a test message.
        saved = save_message(
            conversation_id=conversation_id,
            role="visitor",
            content="Testing Prernova database integration.",
        )

        inserted_id = saved["id"]
        print("Message saved successfully!")
        print("Message ID:", inserted_id)

        # Retrieve the message.
        messages = get_messages(conversation_id)

        print("Messages retrieved:", len(messages))
        print("Retrieved content:", messages[0]["content"])

        assert len(messages) == 1
        assert messages[0]["content"] == (
            "Testing Prernova database integration."
        )

        print("\nDatabase integration test PASSED!")

    finally:
        # Remove the temporary test message.
        if inserted_id is not None:
            client.table("messages").delete().eq(
                "id", inserted_id
            ).execute()

            print("Temporary test message deleted.")


if __name__ == "__main__":
    main()
