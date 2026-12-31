# ResearchOne

ResearchOne is a FastAPI web application for producing cited research reports with a human-reviewed LangGraph workflow. It combines AI-generated analyst perspectives, Tavily web searches, interview-style research, and report synthesis in one browser workspace.

## Features

- Interactive research workspace with saved session history
- Human feedback before the research interviews begin
- Parallel analyst interviews and two web searches per interview
- Server-Sent Events for live workflow progress
- Markdown reports with source citations
- Copy, download, print, and PDF export actions
- Dark and light appearance modes
- Local browser history and configurable analyst count

## Screenshots

### Complete Research Workflow

![Complete LangGraph research workflow](images/research-workflow.png)

### Main Research Graph

![Main LangGraph research graph](images/main-research-flow.png)

## Project Structure

```text
Research-Agent/
├── app/
│   ├── app.py                  # FastAPI API and LangGraph routes
│   ├── interview.py            # Interview subgraph
│   ├── research_agent.py       # Main research graph
│   └── utils/
│       ├── config.py           # Environment configuration
│       ├── edge.py             # Graph routing functions
│       ├── model.py            # AI model clients
│       ├── node.py             # Workflow nodes
│       ├── objects.py          # Structured output schemas
│       ├── prompts.py          # Prompt templates
│       └── tools.py            # Tavily search setup
├── static/
│   ├── scripts.js              # Frontend behavior and SSE handling
│   ├── style.css               # Application styles
│   └── fonts.css               # Font definitions
├── templates/
│   └── index.html              # Frontend page
├── docs/
│   └── images/                 # README screenshots
├── main.py                     # Frontend entrypoint and web server
├── requirements.txt
├── langgraph.json
└── example.env
```

## How It Works

1. The user submits a research question and chooses 1-3 analysts.
2. LangGraph creates analyst personas from the topic.
3. The application pauses and asks the user to approve or revise the setup.
4. Each approved analyst runs a separate interview subgraph.
5. The subgraph generates questions, searches the web, and writes an answer.
6. Research sections are combined into introduction, body, and conclusion sections.
7. The final report is streamed to the browser through Server-Sent Events.

## Requirements

- Python 3.10 or newer
- A Google Gemini API key
- A Tavily API key
- Optional Mistral, Groq, and OpenAI-compatible provider credentials

## Installation

Create a virtual environment and install dependencies:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Create a local environment file:

```powershell
Copy-Item example.env .env
```

Add at least the active Gemini and Tavily credentials:

```env
GEMINI_API_KEY=your_gemini_api_key
TAVILY_API_KEY=your_tavily_api_key
MISTRAL_API_KEY=
GROQ_API_KEY=
OPENAI_API_KEY=
LANGSMITH_TRACING=false
LANGSMITH_API_KEY=
LANGSMITH_PROJECT=Research Agent
LANGSMITH_ENDPOINT=https://api.smith.langchain.com
```

The configured code currently uses Gemini for analyst creation, interviews, and report generation.

## Run the Application

Start the FastAPI server with the project entrypoint:

```powershell
python main.py
```

Or use Uvicorn directly:

```powershell
uvicorn main:app --reload
```

Open <http://127.0.0.1:8000>.

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Serves the ResearchOne frontend |
| `GET` | `/api/health` | Reports API availability |
| `POST` | `/api/research/stream` | Starts a research run using SSE |
| `POST` | `/api/research/resume` | Resumes a run after human feedback |

## LangGraph Commands

The repository also exposes LangGraph Studio configuration:

```text
create_analysis: app/work_flow.py
interview: app/interview.py
research: app/research_agent.py
```

## Development

Check Python syntax:

```powershell
python -m compileall -q main.py app
```

Start an editable development server:

```powershell
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## License

See [LICENSE](LICENSE).
