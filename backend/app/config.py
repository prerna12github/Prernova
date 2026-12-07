import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


# Project root: avatar/
PROJECT_ROOT = Path(__file__).resolve().parents[2]

# Load environment variables from the root .env file.
load_dotenv(PROJECT_ROOT / ".env", override=False)


GROQ_BASE_URL = "https://api.groq.com/openai/v1"


@dataclass(frozen=True)
class Settings:
    owner_name: str
    groq_api_key: str
    model: str
    supabase_url: str
    supabase_key: str
    admin_password: str
    session_secret: str
    cookie_secure: bool
    pushover_user: str
    pushover_token: str

    @classmethod
    def from_env(cls):
        required = [
            "OWNER_NAME",
            "GROQ_API_KEY",
            "SUPABASE_URL",
            "SUPABASE_KEY",
        ]

        missing = [
            name for name in required
            if not os.getenv(name)
        ]

        if missing:
            raise ValueError(
                f"Missing required environment variables: {', '.join(missing)}"
            )

        admin_password = os.getenv("ADMIN_PASSWORD") or "prernova_admin_dev"
        session_secret = os.getenv("SESSION_SECRET")
        if not session_secret:
            session_secret = f"avatar::{admin_password}"

        cookie_secure_env = os.getenv("COOKIE_SECURE")
        if cookie_secure_env is not None and cookie_secure_env.strip() != "":
            cookie_secure = cookie_secure_env.strip().lower() in ("1", "true", "yes")
        else:
            env_name = (
                os.getenv("ENVIRONMENT")
                or os.getenv("ENV")
                or os.getenv("APP_ENV")
                or os.getenv("FASTAPI_ENV")
                or ""
            ).strip().lower()
            is_production = (
                env_name in ("production", "prod")
                or bool(os.getenv("FLY_APP_NAME"))
                or bool(os.getenv("FASTAPI_CLOUD"))
            )
            cookie_secure = is_production

        return cls(
            owner_name=os.getenv("OWNER_NAME", "Prerna Kumari Sharma"),
            groq_api_key=os.getenv("GROQ_API_KEY", ""),
            model=os.getenv("MODEL", "openai/gpt-oss-20b"),
            supabase_url=os.getenv("SUPABASE_URL", ""),
            supabase_key=os.getenv("SUPABASE_KEY", ""),
            admin_password=admin_password,
            session_secret=session_secret,
            cookie_secure=cookie_secure,
            pushover_user=os.getenv("PUSHOVER_USER", ""),
            pushover_token=os.getenv("PUSHOVER_TOKEN", ""),
        )


settings = Settings.from_env()
