# ResearchOne

ResearchOne is a FastAPI web app for creating cited research reports. A LangGraph workflow proposes analyst perspectives for review, researches the approved perspectives with web searches, and assembles the results into a report in the browser.

## Features

- Research workspace with browser-saved report history and searchable sessions
- One to three AI-generated analysts, with a human review and revision step
- Parallel web searches during analyst interviews
- Workflow status streamed to the browser over Server-Sent Events (SSE)
- Markdown report with numbered citations and a source panel
- Copy report content, download a Markdown file, and print through the browser
- Dark and light themes
- Responsive layout

## Screenshots

![ResearchOne workflow overview](images/research-workflow.png)

![ResearchOne research graph](images/main-research-flow.png)

## Project Structure

```text
.
├── app/
│   ├── app.py                  # FastAPI API and SSE research endpoints
│   ├── interview.py            # Analyst interview and web-search subgraph
│   ├── research_agent.py       # Main report workflow graph
│   ├── work_flow.py            # Analyst creation and review graph
│   └── utils/                  # Settings, state, prompts, nodes, and search tool
├── icon/                       # App icon and favicon
├── images/                     # README screenshots
├── static/
│   ├── css/                    # Stylesheets
│   └── js/                     # Browser application scripts
├── templates/
│   └── index.html              # Frontend template
├── main.py                     # Web entrypoint and static/template mounts
├── requirements.txt
├── langgraph.json              # LangGraph graph definitions
└── example.env                 # Environment variable template
```

The frontend scripts and stylesheets are loaded from `templates/index.html`. Keep the JavaScript scripts deferred and in their current order because later files use declarations from earlier files.

## How It Works

1. Submit a research question and choose one to three analysts.
2. LangGraph generates analyst perspectives and pauses for review.
3. Approve the analysts or provide feedback so the workflow can revise them.
4. Each approved analyst runs an interview with parallel Tavily web searches.
5. The workflow writes report content, an introduction, and a conclusion, then combines them.
6. The browser receives workflow events and the completed report over SSE.

Report history is saved in browser `localStorage`. LangGraph uses an in-memory checkpoint saver, so an unfinished run paused for feedback cannot be resumed after the server restarts. The current workflow uses the Gemini model; other provider clients are configured in the code but are not selected by the research graph.

## Requirements

- Python 3.10 or newer
- Gemini API key (`GEMINI_API_KEY`)
- Tavily API key (`TAVILY_API_KEY`)

## Installation

Create and activate a virtual environment, then install the dependencies:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Create the local environment file from the template:

```powershell
Copy-Item example.env .env
```

Add your `GEMINI_API_KEY` and `TAVILY_API_KEY` values to `.env`. The keys are required to run research. Keep `.env` private; it is excluded from version control.

Optional model settings read by the app are `GEMINI_MODEL`, `MISTRAL_MODEL`, `GROQ_MODEL`, and `OPENAI_MODEL`. Provider keys are `MISTRAL_API_KEY`, `GROQ_API_KEY`, and `OPENAI_API_KEY`. LangSmith tracing can be configured with `LANGSMITH_*` variables. The default Gemini model is `gemini-3.1-flash-lite`.

## Run the App

From the project root, run:

```powershell
python main.py
```

Or start Uvicorn directly:

```powershell
python -m uvicorn main:app --reload
```

Open <http://127.0.0.1:8000>. The API documentation is at <http://127.0.0.1:8000/docs>.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | Serves the web app |
| `GET` | `/api/health` | Returns API health status |
| `POST` | `/api/research/stream` | Starts a run and streams SSE events; pauses for analyst review |
| `POST` | `/api/research/resume` | Resumes a paused run with approval or feedback and streams events |

Start a run with `query`, `session_id`, and optional `max_analytics` (1–3, default 2):

```json
{
  "query": "Compare current approaches to grid-scale energy storage",
  "session_id": "a-unique-session-id",
  "max_analytics": 2
}
```

Resume the same session by posting `session_id` and `feedback` to `/api/research/resume`. Send `approved` as the feedback to accept the proposed analysts, or provide text describing changes. Both research endpoints return `text/event-stream` responses. The frontend handles plan, status, analyst-review, source, report, completion, and error events.

## LangGraph Definitions

`langgraph.json` exposes these graphs to LangGraph tooling:

```text
create_analysis -> app/work_flow.py:graph
interview       -> app/interview.py:graph2
research        -> app/research_agent.py:research_graph
```

## License

See [LICENSE](LICENSE).
