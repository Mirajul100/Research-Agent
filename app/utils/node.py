from .states import GenerateAnalyticsState
from .objects import Analytics , View
from .model import llm
from .prompts import analysts_instruction
from langchain.messages import SystemMessage , HumanMessage

def create_analysts(state: GenerateAnalyticsState):
    """"Creates a list of Analytics objects based on the provided state."""
    topic = state['topic']
    max_analytics = state['max_analytics']
    human_feedback = state.get('human_feedback', None)
    
    # Create structured output model for the LLM
    structured_llm = llm.with_structured_output(schema=View)
    
    # System message to guide the LLM's behavior
    system_message = analysts_instruction.format(topic=topic, human_feedback=human_feedback, max_analytics=max_analytics)
    
    # Analyze the topic and human feedback to generate relevant analytics
    analysts = structured_llm.invoke([
        SystemMessage(content=system_message)]+[HumanMessage(content="Please generate the analytics based on the above instructions.")])
    
    return {'analysts': analysts.analysts}