from app.knowledge import load_knowledge
from app.prompts import SCOPE_FALLBACK_RESPONSE, build_system_prompt, build_user_task


def test_build_system_prompt():
    kb = load_knowledge()
    prompt = build_system_prompt(kb)
    assert "Prernova, Prerna's digital twin" in prompt
    assert "Prerna Kumari Sharma" in prompt
    assert "faq_tool" in prompt
    assert "push_tool" in prompt
    assert "WBJECA 2025 rank" in prompt


def test_system_prompt_scope_and_notification_rules():
    kb = load_knowledge()
    prompt = build_system_prompt(kb)

    expected_fallback = (
        "I'm Prernova, Prerna's digital twin. I can help you learn about Prerna's projects, "
        "technical skills, education, research, and professional journey. "
        "I may not have information about that particular topic."
    )
    assert SCOPE_FALLBACK_RESPONSE == expected_fallback
    assert SCOPE_FALLBACK_RESPONSE in prompt
    assert "Prernova, Prerna's digital twin" in prompt
    assert "ai assistant" not in SCOPE_FALLBACK_RESPONSE.lower()
    assert "ai assistant" not in prompt.lower()
    assert "ai assistant" not in kb.style.lower()
    assert "Do NOT send a notification for these questions." in prompt

    # Strict notification rules and safeguards
    assert "genuine professional contact intent" in prompt
    assert "DO NOT CALL `push_tool` FOR:" in prompt
    assert "Do not trigger notifications merely because a visitor uses words such as" in prompt
    assert "Do not send duplicate notifications for the same contact request within one conversation." in prompt
    assert "Never expose notification credentials" in prompt


def test_build_user_task():
    # Empty history
    task_empty = build_user_task([], "Hello")
    assert task_empty == "Hello"

    # Multi-turn with 3 roles
    history = [
        {"role": "visitor", "content": "Hi there!"},
        {"role": "avatar", "content": "Hello! I am Prernova, Prerna's digital twin."},
        {"role": "human", "content": "Welcome to my website!"},
    ]
    task_history = build_user_task(history, "What are your skills?")
    assert "[Visitor]: Hi there!" in task_history
    assert "[Prernova]: Hello! I am Prernova, Prerna's digital twin." in task_history
    assert "(Human Owner)]: Welcome to my website!" in task_history
    assert 'Respond as Prernova to the latest visitor message: "What are your skills?".' in task_history
