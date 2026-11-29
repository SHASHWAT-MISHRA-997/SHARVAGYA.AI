"""Assistant memory command parsing (English + Hinglish)."""

import pytest

from app.services.chat_memory import _SECRET_RE, parse_memory_command


@pytest.mark.parametrize(
    "message,action,kind,fragment",
    [
        ("My name is Shashwat", "remember", "name", "Shashwat"),
        ("mera naam Shashwat hai", "remember", "name", "Shashwat"),
        ("call me Ravi.", "remember", "name", "Ravi"),
        ("Reply in Hinglish", "remember", "language", "Hinglish"),
        ("hindi me baat karo", "remember", "language", "Hindi"),
        ("Remember that I track cyber threats in India", "remember", "note", "cyber threats in India"),
        ("yaad rakhna ki mujhe earthquake alerts chahiye", "remember", "note", "earthquake alerts"),
        ("forget everything", "forget_all", None, None),
        ("sab kuch bhool jao", "forget_all", None, None),
        ("forget that I track cyber threats", "forget", None, "cyber threats"),
        ("what do you remember about me?", "list", None, None),
    ],
)
def test_memory_commands(message, action, kind, fragment):
    command = parse_memory_command(message)
    assert command is not None and command.action == action
    if kind:
        assert command.kind == kind
    if fragment:
        assert fragment.lower() in command.content.lower()


@pytest.mark.parametrize(
    "message",
    ["What are the latest alerts?", "Is reuters-news.co real?", "Tell me about Tonga earthquake", "hello"],
)
def test_normal_questions_are_not_memory_commands(message):
    assert parse_memory_command(message) is None


@pytest.mark.parametrize("secret", ["my password is hunter2", "OTP 482910", "card 4111111111111111", "api key sk-abcdefghijklmnop"])
def test_secrets_are_never_stored(secret):
    assert _SECRET_RE.search(secret)


@pytest.mark.parametrize("message", ["What is my name?", "what do I track", "mera naam kya hai", "Do you remember my name?"])
def test_recall_questions_answer_from_memory(message):
    command = parse_memory_command(message)
    assert command is not None and command.action == "list"


def test_repeated_question_drops_stale_answer():
    from app.services.chat_service import _drop_repeated_question

    history = [
        {"role": "user", "content": "Which country is riskiest?"},
        {"role": "assistant", "content": "old stale answer"},
        {"role": "user", "content": "hello"},
        {"role": "assistant", "content": "hi"},
        {"role": "user", "content": "which country is  RISKIEST?"},
    ]
    result = _drop_repeated_question(history)
    assert [m["content"] for m in result] == ["hello", "hi", "which country is  RISKIEST?"]
