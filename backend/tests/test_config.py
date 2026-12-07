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


def test_cookie_secure_env_and_production_defaults(monkeypatch):
    monkeypatch.setenv("OWNER_NAME", "Prerna Kumari Sharma")
    monkeypatch.setenv("GROQ_API_KEY", "test-groq-key")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", "sb_secret_test")

    for var in ("COOKIE_SECURE", "ENVIRONMENT", "ENV", "APP_ENV", "FASTAPI_ENV", "FLY_APP_NAME", "FASTAPI_CLOUD"):
        monkeypatch.delenv(var, raising=False)

    # Local dev default when unset
    assert Settings.from_env().cookie_secure is False

    # Production environment indicator enables secure cookies automatically
    monkeypatch.setenv("ENVIRONMENT", "production")
    assert Settings.from_env().cookie_secure is True

    # Explicit COOKIE_SECURE overrides environment inference
    monkeypatch.setenv("COOKIE_SECURE", "0")
    assert Settings.from_env().cookie_secure is False

    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.setenv("COOKIE_SECURE", "1")
    assert Settings.from_env().cookie_secure is True
