from functools import lru_cache
import json
from dataclasses import dataclass
from pathlib import Path
import re


PROJECT_ROOT = Path(__file__).resolve().parents[2]
KNOWLEDGE_DIR = PROJECT_ROOT / "knowledge"


@dataclass
class KnowledgeBase:
    profile: str
    style: str
    faqs: list[dict]


@lru_cache(maxsize=1)
def load_knowledge() -> KnowledgeBase:
    """
    Load Prerna's profile, Prernova's personality instructions,
    and frequently asked questions.
    """
    profile_path = KNOWLEDGE_DIR / "knowledge.md"
    style_path = KNOWLEDGE_DIR / "style.md"
    faq_path = KNOWLEDGE_DIR / "faq.jsonl"

    # Check that all required files exist.
    for path in [profile_path, style_path, faq_path]:
        if not path.is_file():
            raise FileNotFoundError(
                f"Required knowledge file not found: {path}"
            )

    # Load profile and personality instructions.
    profile = profile_path.read_text(encoding="utf-8")
    style = style_path.read_text(encoding="utf-8")

    # Load FAQs: one JSON object per line.
    faqs = []

    with faq_path.open("r", encoding="utf-8") as file:
        for line_number, line in enumerate(file, start=1):
            if not line.strip():
                continue

            try:
                faq = json.loads(line)
            except json.JSONDecodeError as error:
                raise ValueError(
                    f"Invalid JSON in faq.jsonl at line {line_number}: {error}"
                ) from error

            required_fields = {"faq", "question", "answer", "query"}

            if not required_fields.issubset(faq):
                raise ValueError(
                    f"Missing FAQ fields at line {line_number}"
                )

            faqs.append(faq)

    if not profile.strip():
        raise ValueError("knowledge.md is empty")

    if not style.strip():
        raise ValueError("style.md is empty")

    return KnowledgeBase(
        profile=profile,
        style=style,
        faqs=faqs,
    )


@lru_cache(maxsize=1)
def get_faqs_lookup() -> dict[int, dict]:
    """Return a mapping of FAQ number to FAQ dictionary."""
    kb = load_knowledge()
    return {faq["faq"]: faq for faq in kb.faqs}


def get_faq(faq_number: int) -> dict | None:
    """Retrieve an FAQ dictionary by question number."""
    return get_faqs_lookup().get(faq_number)


def parse_instant_question_number(message: str) -> int | None:
    """
    Parse a bare Qn query (e.g. 'Q1', 'q2', 'Q12') and return the question number,
    or None if the message is not an instant question shortcut.
    """
    match = re.match(r"^q(\d{1,2})$", message.strip(), re.IGNORECASE)
    if not match:
        return None
    return int(match.group(1))


def has_instant_answer(message: str) -> bool:
    """Check if the message matches an existing FAQ shortcut."""
    faq_num = parse_instant_question_number(message)
    if faq_num is None:
        return False
    return faq_num in get_faqs_lookup()


def get_instant_answer(message: str) -> str | None:
    """
    If the message is an instant question shortcut, return the formatted reply
    restating the question before the answer, with no LLM call.
    """
    faq_num = parse_instant_question_number(message)
    if faq_num is None:
        return None
    faq = get_faq(faq_num)
    if not faq:
        return None
    return f"**Q{faq['faq']}: {faq['question']}**\n\n{faq['answer']}"


def format_faq_tool_result(faq: dict) -> str:
    """Format FAQ retrieval result for agent tool output."""
    return (
        f"### Question {faq['faq']}:\n{faq['question']}\n\n"
        f"### Answer:\n{faq['answer']}"
    )
