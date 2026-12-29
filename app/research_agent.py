from langgraph.graph import StateGraph, START , END
from app.utils.states import ResearchState
from app.utils.node import write_introduction , write_conclusion ,write_report , finalize_report
from app.utils.node import create_analysts , human_feedback
from app.utils.edge import start_all_interviews
from app.interview import interview_graph 

builder = StateGraph(ResearchState)

# nodes
builder.add_node("create_analysts", create_analysts)
builder.add_node("human_feedback", human_feedback)
builder.add_node("start_interviews", interview_graph.compile())
builder.add_node("write_report", write_report)
builder.add_node("write_introduction", write_introduction)
builder.add_node("write_conclusion", write_conclusion)
builder.add_node("finalize_report", finalize_report)

# edges
builder.add_edge(START, "create_analysts")
builder.add_edge("create_analysts", "human_feedback")
builder.add_conditional_edges("human_feedback", start_all_interviews , ['create_analysts', 'start_interviews'])
builder.add_edge("start_interviews", "write_report")
builder.add_edge("start_interviews", "write_introduction")
builder.add_edge("start_interviews", "write_conclusion")
builder.add_edge("write_report", "finalize_report")
builder.add_edge("write_introduction", "finalize_report")
builder.add_edge("write_conclusion", "finalize_report")
builder.add_edge("finalize_report", END)

research_graph = builder.compile()
