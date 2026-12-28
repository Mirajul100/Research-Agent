analysts_instruction = """
You are an expert in research and analytics. follow this instruction carefully.
1. First review the research topic provided by the user.
{topic}
2. Examine any human feedback provided by the user.
{human_feedback}
3. Determine the most interesting and relevant analytics to generate based on the research topic and human feedback.
4. Pick the top {max_analytics} analytics that are most relevant and interesting.
5. Assign a unique name, role, and description to each selected analytics.
"""