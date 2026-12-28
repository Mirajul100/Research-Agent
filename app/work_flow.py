from langgraph.graph import StateGraph, START , END
from app.utils.node import create_analysts , human_feedback
from app.utils.states import GenerateAnalyticsState
from app.utils.edge import should_continue

# Create a state graph for the research workflow
graph = StateGraph(GenerateAnalyticsState)

# Add nodes to the graph
graph.add_node("create_analysts", create_analysts)
graph.add_node("human_feedback", human_feedback)

# add edges to define the flow of the workflow
graph.add_edge(START, "create_analysts")
graph.add_edge("create_analysts", "human_feedback")
graph.add_conditional_edges("human_feedback", should_continue)

# Compile the graph to finalize its structure and prepare it for execution
graph = graph.compile()
