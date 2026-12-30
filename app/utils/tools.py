from langchain_tavily import TavilySearch
from app.utils.config import get_settings

def _make_tavily_search() -> TavilySearch:
    api_key = get_settings().tavily_api_key.strip()
    if not api_key:
        raise RuntimeError("TAVILY_API_KEY is missing from the project-root .env file.")
    return TavilySearch(max_results=3, tavily_api_key=api_key)