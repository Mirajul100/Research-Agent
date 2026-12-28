from .node import human_feedback
from langgraph.graph import END
from .states import GenerateAnalyticsState
from typing import Literal

def should_continue(state: GenerateAnalyticsState) -> Literal["create_analysts", END]:
    """Determines whether to continue the workflow based on human feedback."""
    human_feedback_result = state.get('human_analyst_feedback', None)
    
    if human_feedback_result is not None:
        return "create_analysts"
    return END