from typing_extensions import TypedDict , NotRequired , Annotated
from typing import List, Optional
from langgraph.graph import MessagesState
import operator

# State representation for generating analytics
class GenerateAnalyticsState(TypedDict):
    topic: str # Research topic for which analytics are being generated
    max_analytics: int # Maximum number of analytics to generate
    human_feedback: NotRequired[Optional[str]] # Feedback from the human user
    analysts: Optional[List[dict[str, str]]] # Analyst data kept checkpoint-safe

# State representation for conducting interviews
class InterviewState(MessagesState):
    max_num_interviews: int # Maximum number of interviews to conduct
    context: Annotated[list , operator.add] # Contextual information or previous messages appended to the current state
    analysts: dict[str, str] # Analyst data kept checkpoint-safe
    interview: str # The interview question generated based on the analytics
    section: list # List of sections for the interview
    
class ResearchState(TypedDict):
    topic: str # Research topic for which analytics are being generated
    max_analytics: int # Maximum number of analytics to generate
    human_feedback: NotRequired[Optional[str]] # Feedback from the human user
    analysts: Optional[List[dict[str, str]]] # Analyst data kept checkpoint-safe
    section: Annotated[list , operator.add] # List of sections for the interview
    introduction : str # Introduction section for the research
    content : str # Content section for the research
    conclusion : str # Conclusion section for the research
    final_report : str # Final report generated based on the research
