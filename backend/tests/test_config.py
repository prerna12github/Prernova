from app.config import settings, Settings, GROQ_BASE_URL


def test_config_loaded():
    assert settings.owner_name == "Prerna Kumari Sharma"
    assert settings.model == "openai/gpt-oss-20b"
    assert settings.groq_api_key != ""
    assert settings.supabase_url.startswith("https://")
    assert settings.supabase_key.startswith("sb_secret_")
    assert isinstance(settings.cookie_secure, bool)
    assert settings.session_secret != ""
    assert GROQ_BASE_URL == "https://api.groq.com/openai/v1"


def test_settings_from_env_defaults(monkeypatch):
    monkeypatch.setenv("OWNER_NAME", "Prerna Kumari Sharma")
    monkeypatch.setenv("GROQ_API_KEY", "test-groq-key")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", "sb_secret_test")
    monkeypatch.delenv("MODEL", raising=False)

    loaded = Settings.from_env()
    assert loaded.groq_api_key == "test-groq-key"
    assert loaded.model == "openai/gpt-oss-20b"
