import asyncio
from contextvars import ContextVar
import json
from typing import AsyncGenerator
import requests
import logging
import time

logger = logging.getLogger("uvicorn.error")

from agents import (
    Agent,
    Runner,
    OpenAIChatCompletionsModel,
    function_tool,
    set_tracing_disabled,
)
from openai import AsyncOpenAI
from openai.types.responses import ResponseTextDeltaEvent

from app.config import settings, GEMINI_BASE_URL
from app.knowledge import (
    load_knowledge,
    get_faq,
    format_faq_tool_result,
)
from app.prompts import (
    build_system_prompt,
    build_user_task,
)


# Disable OpenAI tracing for external providers.
set_tracing_disabled(True)


# Gemini API client via OpenAI-compatible endpoint.
gemini_client = AsyncOpenAI(
    api_key=settings.gemini_api_key,
    base_url=GEMINI_BASE_URL,
)

gemini_model = OpenAIChatCompletionsModel(
    model=settings.model,
    openai_client=gemini_client,
)


# Context variable for tracking per-request execution state.
current_tool_calls_var: ContextVar[list[dict]] = ContextVar("current_tool_calls")


def handle_faq_tool(question_number: int) -> str:
    """Core logic for looking up an FAQ by question number."""
    try:
        tool_calls = current_tool_calls_var.get()
    except LookupError:
        tool_calls = []
        current_tool_calls_var.set(tool_calls)

    tool_calls.append({
        "tool": "faq_tool",
        "args": {"question_number": question_number},
    })

    faq = get_faq(question_number)
    if not faq:
        return f"FAQ question #{question_number} was not found."

    return format_faq_tool_result(faq)


def handle_push_tool(message: str) -> str:
    """Core logic for escalating a question or contact request to Prerna."""
    try:
        tool_calls = current_tool_calls_var.get()
    except LookupError:
        tool_calls = []
        current_tool_calls_var.set(tool_calls)

    tool_calls.append({
        "tool": "push_tool",
        "args": {"message": message},
    })

    if not settings.pushover_user or not settings.pushover_token:
        return (
            "Escalation notification recorded for Prerna in admin dashboard. "
            "(Pushover delivery skipped: credentials not configured)."
        )

    try:
        response = requests.post(
            "https://api.pushover.net/1/messages.json",
            data={
                "token": settings.pushover_token,
                "user": settings.pushover_user,
                "message": message,
                "title": f"Prernova Alert: Message from Visitor",
            },
            timeout=5,
        )
        if response.status_code == 200:
            return "Notification delivered successfully to Prerna."
        return f"Notification dispatch completed with status {response.status_code}."
    except Exception as error:
        return f"Notification dispatch encountered an error: {error}"


@function_tool
def faq_tool(question_number: int) -> str:
    """
    Retrieve authoritative answers to frequently asked questions by their question number.

    Args:
        question_number: The number of the FAQ to look up (e.g. 1, 2, 5).
    """
    return handle_faq_tool(question_number)


@function_tool
def push_tool(message: str) -> str:
    """
    MANDATORY TOOL: Call this tool whenever:
    1. A visitor asks ANY question not in your knowledge base (e.g. salary expectations, compensation, hiring terms, availability, personal life, or undocumented topics).
    2. A visitor wants to contact, collaborate with, or hire Prerna, or leaves contact details.

    Args:
        message: The detailed question or contact message to forward to Prerna.
    """
    return handle_push_tool(message)


def create_agent() -> Agent:
    """Create the Prernova digital twin agent with tools."""
    knowledge = load_knowledge()
    instructions = build_system_prompt(knowledge)

    return Agent(
        name="Prernova",
        instructions=instructions,
        model=gemini_model,
        tools=[faq_tool, push_tool],
    )


async def get_response(
    question: str,
    history: list[dict] | None = None,
) -> tuple[str, bool, list[dict]]:
    """
    Non-streaming response generator (useful for tests and non-streamed requests).
    Returns (response_text, needs_attention, tool_calls).
    """
    current_tool_calls_var.set([])

    agent = create_agent()
    task = build_user_task(history or [], question)

    result = await Runner.run(agent, task)

    final_text = result.final_output or ""
    tool_calls = current_tool_calls_var.get()
    needs_attention = any(tc.get("tool") == "push_tool" for tc in tool_calls)

    return final_text, needs_attention, tool_calls


async def stream_agent_response(
    question: str,
    history: list[dict] | None = None,
) -> AsyncGenerator[dict, None]:
    """
    Stream Prernova's response as asynchronous events suitable for SSE streaming.

    Yields dictionaries with:
      {"event": "status", "data": "thinking"}
      {"event": "tool_call", "data": {"tool": str, "status": "calling" | "completed", "detail": str}}
      {"event": "delta", "data": str}
      {"event": "done", "data": {"content": str, "needs_attention": bool, "tool_calls": list}}
      {"event": "error", "data": str}
    """
    current_tool_calls_var.set([])

    yield {"event": "status", "data": "thinking"}

    accumulated_text = ""
    active_tool_name = "tool"

    agent_started = time.perf_counter()
    agent = create_agent()
    logger.info(
        "[AGENT TIMING] agent_creation=%.3fs",
        time.perf_counter() - agent_started,
    )

    task = build_user_task(history or [], question)

    stream_started = time.perf_counter()
    first_token_logged = False

    try:
        runner_stream = Runner.run_streamed(agent, task)

        async for event in runner_stream.stream_events():
            if event.type == "run_item_stream_event":
                event_name = getattr(event, "name", "")
                item = getattr(event, "item", None)

                if event_name == "tool_called":
                    raw_item = getattr(item, "raw_item", None)
                    active_tool_name = (
                        getattr(raw_item, "name", None)
                        or getattr(item, "tool_name", None)
                        or "tool"
                    )
                    yield {
                        "event": "tool_call",
                        "data": {
                            "tool": active_tool_name,
                            "status": "calling",
                            "detail": f"Calling {active_tool_name}...",
                        },
                    }
                elif event_name == "tool_output":
                    yield {
                        "event": "tool_call",
                        "data": {
                            "tool": active_tool_name,
                            "status": "completed",
                            "detail": f"{active_tool_name} · done",
                        },
                    }

            elif event.type == "raw_response_event":
                data = getattr(event, "data", None)
                if isinstance(data, ResponseTextDeltaEvent) and data.delta:
                    if not first_token_logged:
                        logger.info(
                            "[AGENT TIMING] first_text_token=%.3fs",
                            time.perf_counter() - stream_started,
                        )
                        first_token_logged = True

                    accumulated_text += data.delta
                    yield {"event": "delta", "data": data.delta}

        tool_calls = current_tool_calls_var.get()
        needs_attention = any(tc.get("tool") == "push_tool" for tc in tool_calls)

        yield {
            "event": "done",
            "data": {
                "content": accumulated_text,
                "needs_attention": needs_attention,
                "tool_calls": tool_calls,
            },
        }

    except Exception as error:
        yield {"event": "error", "data": str(error)}
