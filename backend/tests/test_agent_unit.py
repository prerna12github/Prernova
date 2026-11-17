import asyncio
import pytest
from app.agent import (
    create_agent,
    handle_faq_tool,
    handle_push_tool,
    current_tool_calls_var,
    get_response,
)


def test_create_agent():
    agent = create_agent()
    assert agent.name == "Prernova"
    assert len(agent.tools) == 2
    tool_names = [t.name for t in agent.tools]
    assert "faq_tool" in tool_names
    assert "push_tool" in tool_names


def test_faq_tool_invocation():
    current_tool_calls_var.set([])
    result = handle_faq_tool(3)
    assert "WBJECA" in result
    assert "62" in result
    calls = current_tool_calls_var.get()
    assert len(calls) == 1
    assert calls[0]["tool"] == "faq_tool"
    assert calls[0]["args"]["question_number"] == 3


def test_push_tool_invocation():
    current_tool_calls_var.set([])

    result = handle_push_tool("Recruiter wants to contact Prerna")
    assert "notification" in result.lower()
    calls = current_tool_calls_var.get()
    assert len(calls) == 1
    assert calls[0]["tool"] == "push_tool"
    assert any(tc.get("tool") == "push_tool" for tc in calls) is True


@pytest.mark.llm
def test_agent_get_response_llm():
    response, needs_attention, tool_calls = asyncio.run(get_response("Who are you?"))
    assert "Prernova" in response
    assert isinstance(needs_attention, bool)
