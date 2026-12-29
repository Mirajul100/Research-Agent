from .node import human_feedback
from langgraph.graph import END
from .states import GenerateAnalyticsState , InterviewState , ResearchState
from typing import Literal
from langchain.messages import AIMessage , HumanMessage
from langgraph.types import Send

def should_continue(state: GenerateAnalyticsState) -> Literal["create_analysts", END]:
    """Determines whether to continue the workflow based on human feedback."""
    human_feedback_result = state.get('human_analyst_feedback', None)
    
    if human_feedback_result is not None:
        return "create_analysts"
    return END

def route_message(state: InterviewState , name: str='expert') -> Literal["generate_question", "save_interview"]:
    """Routes the workflow based on the current state."""
    
    messages = state["messages"]
    max_num_interviews = state.get("max_num_interviews", 2)
    
    # Count the number of AI messages from the specified expert
    num_responses = len([m for m in messages if isinstance(m, AIMessage) and m.name == name])
    
    if num_responses >= max_num_interviews:
        return "save_interview"
    return "generate_question"

def start_all_interviews(state: ResearchState):
    """Starts all interviews based on the provided state."""
    
    human_feedback = state.get("human_feedback", None)
    
    if human_feedback:
        return "create_analysts"
    else:
        topic = state['topic']
        interview = [
            Send(
                "run_interview",{
                    "analysts": analysts,
                    "messages": [HumanMessage(content=f"So you said you were writing an article about: {topic}.")],
                }
            )for analysts in state['analysts']
        ]
        return interview