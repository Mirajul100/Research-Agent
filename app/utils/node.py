from .states import GenerateAnalyticsState , InterviewState
from .objects import Analytics , View , SearchQuery
from .model import llm
from .prompts import analysts_instruction , question_instruction , search_instruction
from .prompts import answer_instructions , section_writer_instructions
from langchain.messages import SystemMessage , HumanMessage
from langgraph.types import interrupt
from langchain_tavily import TavilySearch 
from langchain_core.messages import get_buffer_string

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
        SystemMessage(content=system_message)
        ]+[
        HumanMessage(content="Please generate the analytics based on the above instructions.")
        ])
    
    return {'analysts': analysts.analysts}

def human_feedback(state: GenerateAnalyticsState):
    """Prompts the user for feedback on the generated analysts and updates the state accordingly."""
    
    feedback = interrupt({
        "question": "Are these analysts okay?",
        "analysts": [
            a.model_dump() if hasattr(a, "model_dump") else a
            for a in state.get("analysts", [])
        ]
    })

    if not isinstance(feedback, str):
        return {"human_analyst_feedback": None}

    feedback = feedback.strip()

    if feedback.lower() in {"", "yes", "perfect", "continue", "approved"}:
        return {"human_analyst_feedback": None}

    return {"human_analyst_feedback": feedback}

def generate_question(state: InterviewState):
    """Generates an interview question based on the provided state."""
    
    analysts = state['analysts']
    
    # If the analysts are provided as a dictionary, convert them to an Analytics object
    if isinstance(analysts, dict):
        analysts = Analytics.model_validate(analysts)
        
    messages = state['messages']
    
    system_message = question_instruction.format(goals=analysts.persona)
    question = llm.invoke([
        SystemMessage(content=system_message),
    ]+messages)
    
    return {"messages":[question]}

def search_web1(state: InterviewState):
    """Searches the web for relevant information based on the provided state."""
    
    # Structured output model for the LLM to generate a list of sections
    structured_llm = llm.with_structured_output(schema=SearchQuery)
    # Initialize TavilySearch with a maximum of 3 results
    tavily_search = TavilySearch(max_results=3)
    
    # System message to guide the LLM's behavior for web search
    search_instruction_system_message = search_instruction.format()
    
    # Analyze the conversation history to generate a concise search query
    search_query = structured_llm.invoke([
        SystemMessage(content=search_instruction_system_message)
    ]+state['messages'])
    
    # Search the web
    data = tavily_search.invoke({"query": search_query.search_query})
    search_doc = data.get("results" , data)
    
    # Format the search results
    formatted_search_docs = "\n\n---\n\n".join(
        [
            f"<Document href='{doc['url']}'>\n{doc['content']}\n</Document>"
            for doc in search_doc
        ]
    )
    
    return {"context":[formatted_search_docs]}

def search_web2(state: InterviewState):
    """Searches the web for relevant information based on the provided state."""
    
    # Structured output model for the LLM to generate a list of sections
    structured_llm = llm.with_structured_output(schema=SearchQuery)
    # Initialize TavilySearch with a maximum of 3 results
    tavily_search = TavilySearch(max_results=3)
    
    # System message to guide the LLM's behavior for web search
    search_instruction_system_message = search_instruction.format()
    
    # Analyze the conversation history to generate a concise search query
    search_query = structured_llm.invoke([
        SystemMessage(content=search_instruction_system_message)
    ]+state['messages'])
    
    # Search the web
    data = tavily_search.invoke({"query": search_query.search_query})
    search_doc = data.get("results" , data)
    
    # Format the search results
    formatted_search_docs = "\n\n---\n\n".join(
        [
            f"<Document href='{doc['url']}'>\n{doc['content']}\n</Document>"
            for doc in search_doc
        ]
    )
    
    return {"context":[formatted_search_docs]}
    
def generate_answer(state: InterviewState):
    """Generates an answer to the interview question based on the provided state."""
    
    # State
    messages = state['messages']
    context = state['context']
    analysts = state['analysts']
    
    if isinstance(analysts, dict):
        analysts = Analytics.model_validate(analysts)
        
    # answers questions based on the context and the analyst's persona
    system_message = answer_instructions.format(goals=analysts.persona, context=context)
    answer = llm.invoke([
        SystemMessage(content=system_message)
    ]+messages
    )
    
    # name the messages coming from the expert
    answer.name = "expert"
    
    # append the answer to the messages
    return {"messages": [answer]}

def save_interview(state: InterviewState):
    """Saves the interview state to a file."""
    
    messages = state['messages']
    # Convert the messages to a string representation
    interview = get_buffer_string(messages)
    
    return {"interview": interview}

def write_section(state: InterviewState):
    """Writes a section of the interview based on the provided state."""
    
    # state
    context = state['context']
    analysts = state['analysts']
    interview = state['interview']
    
    # If the analysts are provided as a dictionary, convert them to an Analytics object
    if isinstance(analysts, dict):
        analysts = Analytics.model_validate(analysts)
        
    system_message = section_writer_instructions.format(focus=analysts.description)
    section = llm.invoke([
        SystemMessage(content=system_message)
    ]+[
        HumanMessage(content=f"Based on the following context and interview, write a section about {context} and {interview}:")
    ])
    
    return {"section": [section.content]}

