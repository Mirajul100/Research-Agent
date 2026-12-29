from langgraph.graph import StateGraph, START , END
from app.utils.states import InterviewState
from app.utils.node import generate_question , search_web1 , search_web2 , save_interview , generate_answer , write_section
from app.utils.edge import route_message

graph = StateGraph(InterviewState)

# node
graph.add_node("generate_question", generate_question)
graph.add_node("save_interview", save_interview)
graph.add_node("generate_answer", generate_answer)
graph.add_node("write_section", write_section)
graph.add_node("search_web1", search_web1)
graph.add_node("search_web2", search_web2)

# edges
graph.add_edge(START, "generate_question")
graph.add_edge("generate_question", "search_web1")
graph.add_edge("generate_question", "search_web2")
graph.add_edge("search_web1", "generate_answer")
graph.add_edge("search_web2", "generate_answer")
graph.add_conditional_edges("generate_answer", route_message)
graph.add_edge("save_interview", "write_section")
graph.add_edge("write_section", END)

graph2 = graph.compile()