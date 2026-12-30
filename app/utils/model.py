from .config import get_settings
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_mistralai import ChatMistralAI
from langchain_groq import ChatGroq
from langchain_openai import ChatOpenAI
settings = get_settings()

# Initialize the ChatGoogleGenerativeAI model with settings from the configuration
llm = ChatGoogleGenerativeAI(
    model=settings.gemini_model,
    google_api_key=settings.gemini_api_key,
    temperature=settings.temperature,
    max_retries=2
)

llm1 = ChatMistralAI(
    model=settings.mistral_model,
    mistral_api_key=settings.mistral_api_key,
    temperature=settings.temperature,
    max_retries=2
)

llm2 = ChatGroq(
    model=settings.groq_model,
    groq_api_key=settings.groq_api_key,
    temperature=settings.temperature,
    max_retries=2
)

llm3 = ChatOpenAI(
    base_url="https://openrouter.ai/api/v1",
    model=settings.openai_model,
    openai_api_key=settings.openai_api_key,
    temperature=settings.temperature,
    max_retries=2
)