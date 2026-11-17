from app.knowledge import (
    load_knowledge,
    get_faq,
    has_instant_answer,
    get_instant_answer,
    parse_instant_question_number,
    format_faq_tool_result,
)


def test_load_knowledge():
    kb = load_knowledge()
    assert "Prerna Kumari Sharma" in kb.profile
    assert "Prernova" in kb.style
    assert len(kb.faqs) == 12


def test_get_faq():
    faq3 = get_faq(3)
    assert faq3 is not None
    assert faq3["faq"] == 3
    assert "WBJECA" in faq3["question"]
    assert "62" in faq3["answer"]


def test_instant_answer_parsing():
    assert parse_instant_question_number("Q1") == 1
    assert parse_instant_question_number("q3") == 3
    assert parse_instant_question_number("Q12") == 12
    assert parse_instant_question_number("Q999") is None
    assert parse_instant_question_number("hello") is None


def test_instant_answer_lookup():
    assert has_instant_answer("Q3") is True
    assert has_instant_answer("q3") is True
    assert has_instant_answer("Q99") is False

    ans = get_instant_answer("Q3")
    assert ans is not None
    assert "**Q3:" in ans
    assert "62" in ans


def test_format_faq_tool_result():
    faq = get_faq(1)
    formatted = format_faq_tool_result(faq)
    assert "### Question 1:" in formatted
    assert "Prerna Kumari Sharma" in formatted
