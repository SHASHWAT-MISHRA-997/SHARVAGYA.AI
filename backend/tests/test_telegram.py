from app.core.config import settings
from app.services import telegram


def test_priority_threshold():
    assert telegram.meets("critical", "high")
    assert telegram.meets("high", "high")
    assert not telegram.meets("medium", "high")
    assert telegram.meets("low", "low")
    assert not telegram.meets("unknown", "medium")


def test_webhook_secret_is_checked_in_constant_time(monkeypatch):
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "123:abc")
    secret = telegram.webhook_secret()
    assert len(secret) == 64
    assert "123:abc" not in secret
    assert telegram.secret_matches(secret)
    assert not telegram.secret_matches(secret[:-1] + "x")
    assert not telegram.secret_matches(None)
    assert not telegram.secret_matches("")


def test_format_alert_is_plain_text_and_drops_unsafe_links():
    text = telegram.format_alert("<b>Flood</b> warning", "Water   rising\n fast", "critical", "javascript:alert(1)", "India")
    assert text.startswith("🔴 CRITICAL alert")
    assert "<b>Flood</b> warning" in text  # sent without parse_mode, so shown literally
    assert "Water rising fast" in text
    assert "javascript:" not in text
    assert "📍 India" in text
    assert "/stop" in text
    ok = telegram.format_alert("t", "m", "high", "https://reliefweb.int/report/x")
    assert "Source: https://reliefweb.int/report/x" in ok


def test_format_alert_truncates_long_messages():
    text = telegram.format_alert("t", "word " * 500, "medium", None)
    assert len(text) < 1200
    assert "…" in text


def test_link_code_is_url_safe_and_unique():
    codes = {telegram.new_link_code() for _ in range(200)}
    assert len(codes) == 200
    assert all(len(c) == 32 and all(ch.isalnum() or ch in "-_" for ch in c) for c in codes)
