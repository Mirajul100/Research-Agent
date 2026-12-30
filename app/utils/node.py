from .states import GenerateAnalyticsState , InterviewState , ResearchState
from .objects import Analytics , View , SearchQuery
from .model import llm
from .tools import _make_tavily_search
from .prompts import analysts_instruction , question_instruction , search_instruction
from .prompts import answer_instructions , section_writer_instructions , report_writer_instructions
from langchain.messages import SystemMessage , HumanMessage
from langgraph.types import interrupt
from langchain_core.messages import get_buffer_string

def _message_text(content) -> str:
    """Convert text or provider content blocks into plain text for graph state."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        text_parts = []
        for block in content:
            if isinstance(block, str):
                text_parts.append(block)
            elif isinstance(block, dict) and isinstance(block.get("text"), str):
                text_parts.append(block["text"])
            elif isinstance(getattr(block, "text", None), str):
                text_parts.append(block.text)
        return "".join(text_parts)
    return "" if content is None else str(content)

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
    
    return {"analysts": [analyst.model_dump() for analyst in analysts.analysts]}

def human_feedback(state: GenerateAnalyticsState):
    """Prompts the user for feedback on the generated analysts and updates the state accordingly."""
    
    feedback = interrupt({
        "question": "Are these analysts okay?",
        "analysts": [
            a.model_dump() if hasattr(a, "model_dump") else a
            for a in state.get("analysts", [])
        ]
    })

    if isinstance(feedback, dict):
        if "approved" in feedback:
            feedback = "approved" if feedback["approved"] else feedback.get("feedback", "")
        else:
            feedback = feedback.get("feedback", feedback.get("response", ""))

    if feedback is True:
        feedback = "approved"

    if not isinstance(feedback, str):
        return {
            "human_feedback": None,
        }

    feedback = feedback.strip()

    if feedback.lower() in {"", "yes", "perfect", "continue", "approved"}:
        return {
            "human_feedback": None,
        }

    return {
        "human_feedback": feedback,
    }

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
    ] + messages + [
        HumanMessage(content="Continue the interview by asking one focused follow-up question.")
    ])
    
    return {"messages":[question]}

def search_web1(state: InterviewState):
    """Searches the web for relevant information based on the provided state."""
    
    # Structured output model for the LLM to generate a list of sections
    structured_llm = llm.with_structured_output(schema=SearchQuery)
    # Initialize TavilySearch with a maximum of 3 results
    tavily_search = _make_tavily_search()
    
    # System message to guide the LLM's behavior for web search
    search_instruction_system_message = search_instruction.format()
    
    # Analyze the conversation history to generate a concise search query
    search_query = structured_llm.invoke([
        SystemMessage(content=search_instruction_system_message)
    ] + state['messages'] + [
        HumanMessage(content="Using the conversation above, return a concise web search query for the analyst's latest question.")
    ])
    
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
    tavily_search = _make_tavily_search()
    
    # System message to guide the LLM's behavior for web search
    search_instruction_system_message = search_instruction.format()
    
    # Analyze the conversation history to generate a concise search query
    search_query = structured_llm.invoke([
        SystemMessage(content=search_instruction_system_message)
    ] + state['messages'] + [
        HumanMessage(content="Using the conversation above, return a concise web search query for the analyst's latest question.")
    ])
    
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
    ] + messages + [
        HumanMessage(content="Answer the analyst's latest question using the provided context.")
    ]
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
    
    return {"section": [_message_text(section.content)]}

def write_report(state: ResearchState):
    """Writes the final report based on the provided state."""
    
    # state
    topic = state['topic']
    section = state['section']
    
    # format str section
    formatted_str_section = "\n\n".join(f"{section}" for section in section)
    
    # system message to guide the LLM's behavior for report writing
    system_message = report_writer_instructions.format(topic=topic, context=formatted_str_section)
    write_report = llm.invoke([
        SystemMessage(content=system_message)
    ]+[
        HumanMessage(content=f"Based on the following sections, write a final report about {topic} and {formatted_str_section}:")
    ])
    
    return {'content': _message_text(write_report.content)}

def write_introduction(state: ResearchState):
    """Writes the introduction section of the report based on the provided state."""
    
    # state
    topic = state['topic']
    section = state['section']
    
    # format str section
    formatted_str_section = "\n\n".join(f"{section}" for section in section)
    
    # system message to guide the LLM's behavior for introduction writing
    system_message = report_writer_instructions.format(topic=topic, context=formatted_str_section)
    write_introduction = llm.invoke([
        SystemMessage(content=system_message)
    ]+[
        HumanMessage(content=f"Based on the following sections, write an introduction about {topic} and {formatted_str_section}:")
    ])
    
    return {'introduction': _message_text(write_introduction.content)}

def write_conclusion(state: ResearchState):
    """Writes the conclusion section of the report based on the provided state."""
    
    # state
    topic = state['topic']
    section = state['section']
    
    # format str section
    formatted_str_section = "\n\n".join(f"{section}" for section in section)
    
    # system message to guide the LLM's behavior for conclusion writing
    system_message = report_writer_instructions.format(topic=topic, context=formatted_str_section)
    write_conclusion = llm.invoke([
        SystemMessage(content=system_message)
    ]+[
        HumanMessage(content=f"Based on the following sections, write a conclusion about {topic} and {formatted_str_section}:")
    ])
    
    return {'conclusion': _message_text(write_conclusion.content)}

def finalize_report(state: ResearchState):
    """ The is the "reduce" step where we gather all the sections, combine them, and reflect on them to write the intro/conclusion """
    # Save full final report
    content = _message_text(state["content"])
    if content.startswith("## Insights"):
        content = content.removeprefix("## Insights").strip()
    if "## Sources" in content:
        try:
            content, sources = content.split("\n## Sources\n")
        except:
            sources = None
    else:
        sources = None

    final_report = state["introduction"] + "\n\n---\n\n" + content + "\n\n---\n\n" + state["conclusion"]
    if sources is not None:
        final_report += "\n\n## Sources\n" + sources
    return {"final_report": final_report}