from .config import get_settings
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_mistralai import ChatMistralAI
from langchain_groq import ChatGroq

settings = get_settings()

# Initialize the ChatGoogleGenerativeAI model with settings from the configuration
llm1 = ChatGoogleGenerativeAI(
    model=settings.gemini_model,
    google_api_key=settings.gemini_api_key,
    temperature=settings.temperature
)

llm2 = ChatMistralAI(
    model=settings.mistral_model,
    mistral_api_key=settings.mistral_api_key,
    temperature=settings.temperature
)

llm = ChatGroq(
    model=settings.groq_model,
    groq_api_key=settings.groq_api_key,
    temperature=settings.temperature
)