from app.knowledge import load_knowledge
from app.prompts import build_system_prompt, build_user_task


def test_build_system_prompt():
    kb = load_knowledge()
    prompt = build_system_prompt(kb)
    assert "Prernova" in prompt
    assert "Prerna Kumari Sharma" in prompt
    assert "faq_tool" in prompt
    assert "push_tool" in prompt
    assert "WBJECA 2025 rank" in prompt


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
