"""FastAPI entry point for the LangGraph research agent.

Run from the project root with:
    uvicorn main:app --reload
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from pathlib import Path
from time import monotonic
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from pydantic import BaseModel, Field

from app.research_agent import builder


ROOT = Path(__file__).resolve().parent.parent
app = FastAPI(title="ResearchOne")
logger = logging.getLogger(__name__)
templates = Jinja2Templates(directory=str(ROOT / "templates"))

# human_feedback 
# must have a checkpointer to resume the same session on a later request.
research_graph = builder.compile(checkpointer=InMemorySaver())

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Last-Event-ID"],
)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


class ResearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=12_000)
    max_analytics: int = Field(default=2, ge=1, le=10)
    session_id: str = Field(min_length=1, max_length=128)


class FeedbackRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=128)
    feedback: str = Field(min_length=1, max_length=12_000)


def _sse(event: str, payload: dict) -> str:
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return f"event: {event}\ndata: {data}\n\n"


def _read_interrupt(update: dict) -> dict | None:
    """Find LangGraph interrupt data in top-level or node-scoped updates."""
    candidates = [update, *(value for value in update.values() if isinstance(value, dict))]
    for candidate in candidates:
        interrupts = candidate.get("__interrupt__")
        if not interrupts:
            continue
        first = interrupts[0] if isinstance(interrupts, (tuple, list)) else interrupts
        value = getattr(first, "value", first)
        return value if isinstance(value, dict) else {"question": str(value)}
    return None


def _report_sources(report: str):
    source_heading = re.search(r"(?im)^##\s+Sources\s*$", report)
    if not source_heading:
        return
    source_text = report[source_heading.end():]
    for source_id, source_text_line in re.findall(r"(?m)^\[(\d+)\]\s*(.+?)\s*$", source_text):
        label = source_text_line.strip().strip("<>")
        parsed = urlparse(label)
        valid_url = label if parsed.scheme in {"http", "https"} and parsed.netloc else ""
        yield {
            "id": int(source_id),
            "title": parsed.netloc or label[:160],
            "url": valid_url,
            "domain": parsed.netloc or "Provided document",
            "snippet": "Source cited by the research report.",
        }


async def _graph_events(graph_input: dict | Command, session_id: str):
    started = monotonic()
    config = {"configurable": {"thread_id": session_id}}
    steps = ["Creating analysts", "Waiting for your feedback", "Researching sources", "Writing report"]
    final_report = ""
    paused = False
    yield _sse("plan", {"steps": steps})

    try:
        async for update in research_graph.astream(
            graph_input,
            config=config,
            stream_mode="updates",
        ):
            interrupt_data = _read_interrupt(update)
            if interrupt_data is not None:
                yield _sse("status", {
                    "step_index": 1,
                    "phase": "human_feedback",
                    "message": "Review the proposed analysts, then approve or request changes.",
                    "queries": [],
                })
                yield _sse("human_feedback", interrupt_data)
                paused = True
                break

            for node_name, node_output in update.items():
                if not isinstance(node_output, dict):
                    continue
                if node_name == "create_analysts":
                    index, phase, message = 0, "planning", "Analysts are ready for review."
                elif node_name in {"human_feedback", "start_interviews"}:
                    index, phase, message = 2, "searching", "Research interviews and source searches are running."
                elif node_name in {"write_report", "write_introduction", "write_conclusion", "finalize_report"}:
                    index, phase, message = 3, "synthesizing", "Writing the final report."
                    if node_name == "finalize_report":
                        final_report = node_output.get("final_report", "") or final_report
                else:
                    continue
                yield _sse("status", {
                    "step_index": index,
                    "phase": phase,
                    "message": message,
                    "queries": [],
                })

        if paused:
            return

        if not final_report:
            snapshot = await research_graph.aget_state(config)
            final_report = snapshot.values.get("final_report", "")
        if not final_report:
            raise RuntimeError("LangGraph completed without a final_report value")

        for source in _report_sources(final_report):
            yield _sse("source", source)
        yield _sse("token", {"text": final_report})
        yield _sse("done", {
            "duration_seconds": round(monotonic() - started, 2),
            "session_id": session_id,
        })
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Research graph failed for session %s", session_id)
        yield _sse("error", {
            "message": "The research workflow failed. Check the backend console and provider configuration.",
        })


def _stream_response(events) -> StreamingResponse:
    return StreamingResponse(
        events,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/", include_in_schema=False)
async def home(request: Request):
    return templates.TemplateResponse(request=request, name="index.html", context={})


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "agent": "langgraph"}


@app.post("/api/research/stream")
async def stream_research(payload: ResearchRequest, request: Request) -> StreamingResponse:
    graph_input = {
        "topic": payload.query.strip(),
        "max_analytics": payload.max_analytics,
        "human_feedback": None,
        "section": [],
        "introduction": "",
        "content": "",
        "conclusion": "",
        "final_report": "",
    }

    async def events():
        async for event in _graph_events(graph_input, payload.session_id):
            if await request.is_disconnected():
                break
            yield event

    return _stream_response(events())


@app.post("/api/research/resume")
async def resume_research(payload: FeedbackRequest, request: Request) -> StreamingResponse:
    async def events():
        async for event in _graph_events(Command(resume=payload.feedback.strip()), payload.session_id):
            if await request.is_disconnected():
                break
            yield event

    return _stream_response(events())


@app.exception_handler(404)
async def not_found(request: Request, exc: HTTPException):
    if "text/html" in request.headers.get("accept", "") and (ROOT / "static" / "404.html").exists():
        return FileResponse(ROOT / "static" / "404.html", status_code=404)
    return JSONResponse({"detail": "Not found"}, status_code=404)
