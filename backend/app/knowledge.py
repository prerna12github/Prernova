import json
from dataclasses import dataclass
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]
KNOWLEDGE_DIR = PROJECT_ROOT / "knowledge"


@dataclass
class KnowledgeBase:
    profile: str
    style: str
    faqs: list[dict]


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
