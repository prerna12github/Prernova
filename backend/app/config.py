import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


# Project root: avatar/
PROJECT_ROOT = Path(__file__).resolve().parents[2]

# Load environment variables from the root .env file.
load_dotenv(PROJECT_ROOT / ".env", override=False)


GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"


@dataclass(frozen=True)
class Settings:
    owner_name: str
    gemini_api_key: str
    model: str
    supabase_url: str
    supabase_key: str
    admin_password: str
    session_secret: str
    pushover_user: str
    pushover_token: str

    @classmethod
    def from_env(cls):
        required = [
            "OWNER_NAME",
            "GEMINI_API_KEY",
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

        return cls(
            owner_name=os.getenv("OWNER_NAME"),
            gemini_api_key=os.getenv("GEMINI_API_KEY"),
            model=os.getenv("MODEL", "gemini-3.1-flash-lite"),
            supabase_url=os.getenv("SUPABASE_URL"),
            supabase_key=os.getenv("SUPABASE_KEY"),
            admin_password=os.getenv("ADMIN_PASSWORD", ""),
            session_secret=os.getenv("SESSION_SECRET", ""),
            pushover_user=os.getenv("PUSHOVER_USER", ""),
            pushover_token=os.getenv("PUSHOVER_TOKEN", ""),
        )


settings = Settings.from_env()
