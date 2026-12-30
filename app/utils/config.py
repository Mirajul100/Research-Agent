from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path
from functools import lru_cache

BASE_DIR = Path(__file__).resolve().parents[2]

class Settings(BaseSettings):
    app_name: str = "ResearchOne"
    app_version: str = "0.1.0"
    gemini_model: str = "gemini-3.5-flash-lite"
    mistral_model: str = "mistral-small-latest"
    groq_model: str = "openai/gpt-oss-120b"
    openai_model: str = "z-ai/glm-5.3:free"
    gemini_api_key: str = ""
    mistral_api_key: str = ""
    groq_api_key: str = ""
    openai_api_key: str = ""
    tavily_api_key: str = ""
    temperature: float = 0

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


@lru_cache()
def get_settings() -> Settings:
    return Settings()