from typing_extensions import TypedDict , NotRequired
from typing import List, Optional
from .objects import Analytics

# State representation for generating analytics
class GenerateAnalyticsState(TypedDict):
    topic: str # Research topic for which analytics are being generated
    max_analytics: int # Maximum number of analytics to generate
    human_feedback: NotRequired[Optional[str]] # Feedback from the human user
    analysts: Optional[List[Analytics]] # List of analytics generated for the given topic