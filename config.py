"""Settings, read from .env (see .env.example)."""
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent


@dataclass(frozen=True)
class Settings:
    app_name: str
    db_file: Path
    seed_file: Path
    access_team_domain: str
    access_aud: str
    dev_user_email: str


def load_settings() -> Settings:
    load_dotenv(ROOT / ".env")
    env = os.environ.get
    return Settings(
        app_name=env("APP_NAME") or "Money Tracker",
        db_file=ROOT / (env("DB_FILE") or "data.db"),
        seed_file=ROOT / (env("SEED_FILE") or "seed.local.toml"),
        access_team_domain=env("ACCESS_TEAM_DOMAIN") or "",
        access_aud=env("ACCESS_AUD") or "",
        dev_user_email=env("DEV_USER_EMAIL") or "",
    )
