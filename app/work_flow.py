from langgraph.graph import StateGraph, START , END
from app.utils.node import create_analysts
from app.utils.states import GenerateAnalyticsState

# Create a state graph for the research workflow
graph = StateGraph(GenerateAnalyticsState)

# Add nodes to the graph
graph.add_node("create_analysts", create_analysts)

# add edges to define the flow of the workflow
graph.add_edge(START, "create_analysts")
graph.add_edge("create_analysts", END)

# Compile the graph to finalize its structure and prepare it for execution
graph = graph.compile()
