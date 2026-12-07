import asyncio
from dataclasses import replace
from types import SimpleNamespace
import pytest

import app.agent as agent_module
from app.agent import (
    create_agent,
    handle_faq_tool,
    handle_push_tool,
    current_tool_calls_var,
    get_response,
)
from app.prompts import SCOPE_FALLBACK_RESPONSE


def test_create_agent():
    agent = create_agent()
    assert agent.name == "Prernova"
    assert len(agent.tools) == 2
    tool_names = [t.name for t in agent.tools]
    assert "faq_tool" in tool_names
    assert "push_tool" in tool_names

    push_tool_obj = next(t for t in agent.tools if t.name == "push_tool")
    assert "genuine professional contact intent" in push_tool_obj.description
    assert "duplicate contact requests" in push_tool_obj.description


def test_faq_tool_invocation():
    current_tool_calls_var.set([])
    result = handle_faq_tool(3)
    assert "WBJECA" in result
    assert "62" in result
    calls = current_tool_calls_var.get()
    assert len(calls) == 1
    assert calls[0]["tool"] == "faq_tool"
    assert calls[0]["args"]["question_number"] == 3


def test_push_tool_invocation(monkeypatch):
    current_tool_calls_var.set([])
    agent_module._init_notification_context([], "")
    monkeypatch.setattr(
        agent_module,
        "settings",
        replace(agent_module.settings, pushover_user="", pushover_token=""),
    )

    result = handle_push_tool("Recruiter wants to contact Prerna")
    assert "notification" in result.lower()
    calls = current_tool_calls_var.get()
    assert len(calls) == 1
    assert calls[0]["tool"] == "push_tool"
    assert any(tc.get("tool") == "push_tool" for tc in calls) is True


def _mock_pushover_success(monkeypatch):
    sent_payloads: list[dict] = []
    monkeypatch.setattr(
        agent_module,
        "settings",
        replace(agent_module.settings, pushover_user="dummy-user", pushover_token="dummy-token"),
    )

    def fake_post(url, data=None, timeout=5):
        sent_payloads.append({"url": url, "data": data, "timeout": timeout})
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr(agent_module.requests, "post", fake_post)
    return sent_payloads


def test_normal_project_question_no_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    async def fake_run(agent, task):
        assert SCOPE_FALLBACK_RESPONSE in agent.instructions
        return SimpleNamespace(
            final_output="Prerna built the Agentic Literature Review Assistant using LangGraph."
        )

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response("Tell me about Prerna's Agentic Literature Review Assistant project.")
    )
    assert "LangGraph" in response
    assert needs_attention is False
    assert tool_calls == []
    assert sent == []


def test_faq_question_no_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    async def fake_run(agent, task):
        faq_result = handle_faq_tool(7)
        assert "Question 7" in faq_result
        return SimpleNamespace(final_output=faq_result)

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response("What are Prerna's career goals?")
    )
    assert response
    assert needs_attention is False
    assert [tc["tool"] for tc in tool_calls] == ["faq_tool"]
    assert sent == []


def test_unrelated_general_question_scope_response_no_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    async def fake_run(agent, task):
        assert SCOPE_FALLBACK_RESPONSE in agent.instructions
        assert "Prernova, Prerna's digital twin" in agent.instructions
        assert "ai assistant" not in agent.instructions.lower()
        return SimpleNamespace(final_output=SCOPE_FALLBACK_RESPONSE)

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response("What is the capital of France?")
    )
    assert response == SCOPE_FALLBACK_RESPONSE
    assert "Prernova, Prerna's digital twin" in response
    assert "ai assistant" not in response.lower()
    assert needs_attention is False
    assert tool_calls == []
    assert sent == []


def test_unrelated_personal_question_scope_response_no_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    async def fake_run(agent, task):
        assert SCOPE_FALLBACK_RESPONSE in agent.instructions
        assert "Prernova, Prerna's digital twin" in agent.instructions
        assert "ai assistant" not in agent.instructions.lower()
        return SimpleNamespace(final_output=SCOPE_FALLBACK_RESPONSE)

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response("What is Prerna's favorite food and hometown address?")
    )
    assert response == SCOPE_FALLBACK_RESPONSE
    assert "Prernova, Prerna's digital twin" in response
    assert "ai assistant" not in response.lower()
    assert needs_attention is False
    assert tool_calls == []
    assert sent == []


def test_explicit_collaboration_request_triggers_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    async def fake_run(agent, task):
        status_msg = handle_push_tool(
            "Collaboration request on Agentic Literature Review Assistant from alex@example.com"
        )
        assert "delivered successfully" in status_msg
        return SimpleNamespace(
            final_output="I have passed your collaboration request along to Prerna."
        )

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response(
            "I want to collaborate with Prerna on her Agentic Literature Review project. My email is alex@example.com."
        )
    )
    assert "collaboration" in response.lower()
    assert needs_attention is True
    assert [tc["tool"] for tc in tool_calls] == ["push_tool"]
    assert len(sent) == 1
    assert sent[0]["url"] == "https://api.pushover.net/1/messages.json"
    assert "Collaboration request" in sent[0]["data"]["message"]


def test_job_or_internship_opportunity_triggers_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    async def fake_run(agent, task):
        status_msg = handle_push_tool(
            "AI Engineering internship interview invitation for Prerna from careers@acme.dev"
        )
        assert "delivered successfully" in status_msg
        return SimpleNamespace(
            final_output="Thank you! I have forwarded this internship opportunity to Prerna."
        )

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response(
            "We would like to offer Prerna an AI engineering internship interview. Contact careers@acme.dev."
        )
    )
    assert "internship" in response.lower()
    assert needs_attention is True
    assert [tc["tool"] for tc in tool_calls] == ["push_tool"]
    assert len(sent) == 1
    assert "internship" in sent[0]["data"]["message"].lower()


def test_casual_collaboration_mention_no_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    async def fake_run(agent, task):
        return SimpleNamespace(
            final_output="In her projects, Prerna collaborates using structured Git workflows and modular design."
        )

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response(
            "How does Prerna usually handle project collaboration and contact in hypothetical team examples?"
        )
    )
    assert "collaborates" in response.lower()
    assert needs_attention is False
    assert tool_calls == []
    assert sent == []


def test_duplicate_contact_request_no_duplicate_notification(monkeypatch):
    sent = _mock_pushover_success(monkeypatch)

    # Case 1: Duplicate push_tool attempt within the same turn
    current_tool_calls_var.set([])
    agent_module._init_notification_context([], "")
    first = handle_push_tool("Collaboration request from dev@example.com on Prernova")
    second = handle_push_tool("Collaboration request from dev@example.com on Prernova")
    assert "delivered successfully" in first
    assert "already recorded" in second.lower()
    assert len(sent) == 1
    assert len(current_tool_calls_var.get()) == 1

    # Case 2: Duplicate contact request across turns in the same conversation
    history = [
        {
            "role": "visitor",
            "content": "Hi, I want to collaborate with Prerna on her RAG project. Email: dev@example.com",
        },
        {
            "role": "avatar",
            "content": "I have passed your collaboration note to Prerna.",
            "needs_attention": True,
            "tool_calls": [
                {
                    "tool": "push_tool",
                    "args": {"message": "Collaboration request from dev@example.com on RAG project"},
                }
            ],
        },
    ]

    async def fake_run(agent, task):
        dup_status = handle_push_tool(
            "Collaboration request from dev@example.com on RAG project"
        )
        assert "already recorded" in dup_status.lower()
        return SimpleNamespace(
            final_output="Prerna has already been notified about your collaboration request."
        )

    monkeypatch.setattr(agent_module.Runner, "run", fake_run)
    response, needs_attention, tool_calls = asyncio.run(
        get_response(
            "Hi, I want to collaborate with Prerna on her RAG project. Email: dev@example.com",
            history=history,
        )
    )
    assert "already" in response.lower()
    assert needs_attention is False
    assert tool_calls == []
    assert len(sent) == 1  # Still only the first notification; no duplicate sent


def test_pushover_delivery_status_validation_and_no_credential_leak(monkeypatch):
    monkeypatch.setattr(
        agent_module,
        "settings",
        replace(agent_module.settings, pushover_user="secret-user-key", pushover_token="secret-api-token"),
    )

    current_tool_calls_var.set([])
    agent_module._init_notification_context([], "")
    monkeypatch.setattr(
        agent_module.requests,
        "post",
        lambda *args, **kwargs: SimpleNamespace(status_code=503),
    )
    non_200 = handle_push_tool("Hiring inquiry from recruiter@company.com")
    assert "503" in non_200
    assert "secret-user-key" not in non_200
    assert "secret-api-token" not in non_200

    current_tool_calls_var.set([])
    agent_module._init_notification_context([], "")

    def raise_err(*args, **kwargs):
        raise RuntimeError("sensitive-endpoint-error")

    monkeypatch.setattr(agent_module.requests, "post", raise_err)
    err_res = handle_push_tool("Hiring inquiry from recruiter2@company.com")
    assert "delivery error" in err_res.lower()
    assert "secret-user-key" not in err_res
    assert "secret-api-token" not in err_res
    assert "sensitive-endpoint-error" not in err_res


@pytest.mark.llm
def test_agent_get_response_llm():
    response, needs_attention, tool_calls = asyncio.run(get_response("Who are you?"))
    assert "Prernova" in response
    assert isinstance(needs_attention, bool)
