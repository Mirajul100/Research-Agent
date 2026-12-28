from .config import get_settings
from langchain_google_genai import ChatGoogleGenerativeAI

settings = get_settings()

# Initialize the ChatGoogleGenerativeAI model with settings from the configuration
llm = ChatGoogleGenerativeAI(
    model=settings.gemini_model,
    google_api_key=settings.gemini_api_key,
    temperature=settings.temperature
)