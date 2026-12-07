import asyncio
from contextvars import ContextVar
from difflib import SequenceMatcher
import json
import re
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

from app.config import settings, GROQ_BASE_URL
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


# Groq API client via OpenAI-compatible endpoint.
groq_client = AsyncOpenAI(
    api_key=settings.groq_api_key,
    base_url=GROQ_BASE_URL,
)

groq_model = OpenAIChatCompletionsModel(
    model=settings.model,
    openai_client=groq_client,
)


# Context variables for tracking per-request execution state.
current_tool_calls_var: ContextVar[list[dict]] = ContextVar("current_tool_calls")
prior_notifications_var: ContextVar[list[str]] = ContextVar("prior_notifications")
prior_notified_visitor_msgs_var: ContextVar[list[str]] = ContextVar("prior_notified_visitor_msgs")
current_visitor_message_var: ContextVar[str] = ContextVar("current_visitor_message")


def _normalize_text(text: str) -> str:
    """Normalize text for duplicate-notification comparison."""
    cleaned = re.sub(r"[^a-z0-9\s@.]", " ", (text or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _is_similar_request(candidate: str, existing: str) -> bool:
    """Return True when two notification or contact texts represent the same request."""
    norm_a = _normalize_text(candidate)
    norm_b = _normalize_text(existing)
    if not norm_a or not norm_b:
        return False
    if norm_a == norm_b:
        return True
    shorter, longer = (norm_a, norm_b) if len(norm_a) <= len(norm_b) else (norm_b, norm_a)
    if len(shorter) >= 15 and shorter in longer:
        return True
    tokens_a = set(norm_a.split())
    tokens_b = set(norm_b.split())
    if tokens_a and tokens_b:
        jaccard = len(tokens_a & tokens_b) / len(tokens_a | tokens_b)
        if jaccard >= 0.55:
            return True
    return SequenceMatcher(None, norm_a, norm_b).ratio() >= 0.65


def _init_notification_context(history: list[dict] | None, question: str) -> None:
    """Extract prior notification state from conversation history into context vars."""
    prior_msgs: list[str] = []
    prior_visitor_msgs: list[str] = []
    last_visitor_msg = ""

    for msg in history or []:
        role = msg.get("role", "")
        content = (msg.get("content") or "").strip()
        if role == "visitor" and content:
            last_visitor_msg = content
            continue

        if role == "avatar":
            tool_calls = msg.get("tool_calls") or []
            had_push = False
            if isinstance(tool_calls, list):
                for tc in tool_calls:
                    if isinstance(tc, dict) and tc.get("tool") == "push_tool":
                        had_push = True
                        arg_msg = (tc.get("args") or {}).get("message", "")
                        if isinstance(arg_msg, str) and arg_msg.strip():
                            prior_msgs.append(arg_msg.strip())
            if (had_push or msg.get("needs_attention")) and last_visitor_msg:
                prior_visitor_msgs.append(last_visitor_msg)

    prior_notifications_var.set(prior_msgs)
    prior_notified_visitor_msgs_var.set(prior_visitor_msgs)
    current_visitor_message_var.set(question or "")


def _is_duplicate_notification(message: str, current_tool_calls: list[dict]) -> bool:
    """Detect whether this contact request has already been notified in the conversation."""
    # 1. Duplicate within the same turn
    for tc in current_tool_calls:
        if tc.get("tool") == "push_tool":
            prev_msg = (tc.get("args") or {}).get("message", "")
            if _is_similar_request(message, prev_msg):
                return True

    # 2. Duplicate tool message across prior turns in this conversation
    try:
        prior_msgs = prior_notifications_var.get()
    except LookupError:
        prior_msgs = []
    for prev_msg in prior_msgs:
        if _is_similar_request(message, prev_msg):
            return True

    # 3. Visitor repeated the same contact request in this conversation
    try:
        current_q = current_visitor_message_var.get()
        prior_visitor_msgs = prior_notified_visitor_msgs_var.get()
    except LookupError:
        current_q = ""
        prior_visitor_msgs = []
    if current_q:
        for prev_q in prior_visitor_msgs:
            if _is_similar_request(current_q, prev_q):
                return True

    return False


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
    """Core logic for escalating a genuine professional contact request to Prerna."""
    try:
        tool_calls = current_tool_calls_var.get()
    except LookupError:
        tool_calls = []
        current_tool_calls_var.set(tool_calls)

    if _is_duplicate_notification(message, tool_calls):
        return (
            "Notification for this contact request was already recorded in this conversation. "
            "Do not send a duplicate alert or mention internal tools to the visitor."
        )

    tool_calls.append({
        "tool": "push_tool",
        "args": {"message": message},
    })

    if not settings.pushover_user or not settings.pushover_token:
        return (
            "Notification recorded for Prerna in admin dashboard "
            "(delivery skipped: notification credentials not configured)."
        )

    try:
        response = requests.post(
            "https://api.pushover.net/1/messages.json",
            data={
                "token": settings.pushover_token,
                "user": settings.pushover_user,
                "message": message,
                "title": "Prernova Alert: Message from Visitor",
            },
            timeout=5,
        )
        if response.status_code == 200:
            return "Notification delivered successfully to Prerna."
        return f"Notification dispatch completed with status {response.status_code}."
    except Exception:
        return "Notification dispatch encountered a temporary delivery error."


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
    Notify Prerna ONLY when a visitor expresses genuine professional contact intent:
    1. Wants to collaborate on one of Prerna's projects or discuss a technical partnership.
    2. Wants to hire Prerna or offer an internship/job.
    3. Wants to invite Prerna for an interview, event, research opportunity, or professional discussion.
    4. Explicitly asks to contact Prerna for a professional purpose or offers a relevant business/professional opportunity.

    Do NOT call for ordinary questions, FAQs, greetings, thank-you messages, unrelated personal questions,
    general knowledge questions, hypothetical examples, keyword mentions without intent, or duplicate contact requests.

    Args:
        message: The concise professional contact or opportunity message to forward to Prerna.
    """
    return handle_push_tool(message)


def create_agent() -> Agent:
    """Create the Prernova digital twin agent with tools."""
    knowledge = load_knowledge()
    instructions = build_system_prompt(knowledge)

    return Agent(
        name="Prernova",
        instructions=instructions,
        model=groq_model,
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
    _init_notification_context(history, question)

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
    _init_notification_context(history, question)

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
