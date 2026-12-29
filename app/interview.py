from langgraph.graph import StateGraph, START , END
from app.utils.states import InterviewState
from app.utils.node import generate_question , search_web1 , search_web2 , save_interview , generate_answer , write_section
from app.utils.edge import route_message

interview_graph = StateGraph(InterviewState)

# node
interview_graph.add_node("generate_question", generate_question)
interview_graph.add_node("save_interview", save_interview)
interview_graph.add_node("generate_answer", generate_answer)
interview_graph.add_node("write_section", write_section)
interview_graph.add_node("search_web1", search_web1)
interview_graph.add_node("search_web2", search_web2)

# edges
interview_graph.add_edge(START, "generate_question")
interview_graph.add_edge("generate_question", "search_web1")
interview_graph.add_edge("generate_question", "search_web2")
interview_graph.add_edge("search_web1", "generate_answer")
interview_graph.add_edge("search_web2", "generate_answer")
interview_graph.add_conditional_edges("generate_answer", route_message)
interview_graph.add_edge("save_interview", "write_section")
interview_graph.add_edge("write_section", END)

graph2 = interview_graph.compile()