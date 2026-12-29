from .config import get_settings
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_mistralai import ChatMistralAI

settings = get_settings()

# Initialize the ChatGoogleGenerativeAI model with settings from the configuration
llm1 = ChatGoogleGenerativeAI(
    model=settings.gemini_model,
    google_api_key=settings.gemini_api_key,
    temperature=settings.temperature
)

llm = ChatMistralAI(
    model=settings.mistral_model,
    mistral_api_key=settings.mistral_api_key,
    temperature=settings.temperature
)