from app.knowledge import load_knowledge
from app.prompts import SCOPE_FALLBACK_RESPONSE, build_system_prompt, build_user_task


def test_build_system_prompt():
    kb = load_knowledge()
    prompt = build_system_prompt(kb)
    assert "Prernova" in prompt
    assert "Prerna Kumari Sharma" in prompt
    assert "faq_tool" in prompt
    assert "push_tool" in prompt
    assert "WBJECA 2025 rank" in prompt


def test_system_prompt_scope_and_notification_rules():
    kb = load_knowledge()
    prompt = build_system_prompt(kb)

    # Exact polite fallback response for unrelated/out-of-scope questions
    assert SCOPE_FALLBACK_RESPONSE in prompt
    assert "I'm Prerna's AI assistant." in prompt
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
        {"role": "avatar", "content": "Hello! I am Prernova."},
        {"role": "human", "content": "Welcome to my website!"},
    ]
    task_history = build_user_task(history, "What are your skills?")
    assert "[Visitor]: Hi there!" in task_history
    assert "[Prernova]: Hello! I am Prernova." in task_history
    assert "(Human Owner)]: Welcome to my website!" in task_history
    assert 'Respond as Prernova to the latest visitor message: "What are your skills?".' in task_history
