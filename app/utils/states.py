from typing_extensions import TypedDict , NotRequired , Annotated
from typing import List, Optional
from .objects import Analytics
from langgraph.graph import MessagesState
import operator

# State representation for generating analytics
class GenerateAnalyticsState(TypedDict):
    topic: str # Research topic for which analytics are being generated
    max_analytics: int # Maximum number of analytics to generate
    human_feedback: NotRequired[Optional[str]] # Feedback from the human user
    human_analyst_feedback: NotRequired[Optional[str]] # Normalized feedback used by graph routing
    analysts: Optional[List[Analytics]] # List of analytics generated for the given topic

# State representation for conducting interviews
class InterviewState(MessagesState):
    max_num_interviews: int # Maximum number of interviews to conduct
    context: Annotated[list , operator.add] # Contextual information or previous messages appended to the current state
    analysts: Analytics # The analytics object containing the generated analytics
    interview: str # The interview question generated based on the analytics
    section: list # List of sections for the interview
    
class ResearchState(TypedDict):
    topic: str # Research topic for which analytics are being generated
    max_analytics: int # Maximum number of analytics to generate
    human_feedback: NotRequired[Optional[str]] # Feedback from the human user
    human_analyst_feedback: NotRequired[Optional[str]] # Normalized feedback used by graph routing
    analysts: Optional[List[Analytics]] # List of analytics generated for the given topic
    section: Annotated[list , operator.add] # List of sections for the interview
    introduction : str # Introduction section for the research
    content : str # Content section for the research
    conclusion : str # Conclusion section for the research
    final_report : str # Final report generated based on the research