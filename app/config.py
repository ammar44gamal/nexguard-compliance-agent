"""Application settings and environment variables."""

from dataclasses import dataclass, field
from pathlib import Path
import os

from dotenv import load_dotenv
from google import genai

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Settings:
    """Runtime configuration loaded from environment variables."""

    LLM_PROVIDER: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "gemini"))
    GEMINI_API_KEY: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", ""))
    GEMINI_MODEL: str = field(default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-3.8-flash"))
    GROQ_API_KEY: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    OLLAMA_BASE_URL: str = field(
        default_factory=lambda: os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    )
    OLLAMA_MODEL: str = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "qwen3"))
    QUESTIONS_PATH: Path = field(default_factory=lambda: BASE_DIR / "data" / "questions.json")
    RULES_PATH: Path = field(default_factory=lambda: BASE_DIR / "data" / "rules.json")
    CHROMA_PERSIST_DIR: str = field(
        default_factory=lambda: os.getenv("CHROMA_PERSIST_DIR", str(BASE_DIR / "data" / "chroma_db"))
    )
    STANDARDS_DIR: Path = field(default_factory=lambda: BASE_DIR / "data" / "standards")
    CROSSWALKS_DIR: Path = field(default_factory=lambda: BASE_DIR / "data" / "crosswalks")


settings = Settings()


def get_gemini_client() -> genai.Client:
    """Return a configured google-genai Client."""
    if not settings.GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY is not set in environment variables.")
    return genai.Client(api_key=settings.GEMINI_API_KEY)
