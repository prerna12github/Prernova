from app.config import settings, Settings, GEMINI_BASE_URL


def test_config_loaded():
    assert settings.owner_name == "Prerna Kumari Sharma"
    assert settings.model == "gemini-3.1-flash-lite"
    assert settings.gemini_api_key != ""
    assert settings.supabase_url.startswith("https://")
    assert settings.supabase_key.startswith("sb_secret_")
    assert isinstance(settings.cookie_secure, bool)
    assert settings.session_secret != ""
    assert GEMINI_BASE_URL == "https://generativelanguage.googleapis.com/v1beta/openai/"
