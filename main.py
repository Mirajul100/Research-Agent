"""Frontend entrypoint that connects the web UI to the API application."""

from __future__ import annotations

from pathlib import Path
from fastapi import HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from app.app import app

ROOT = Path(__file__).resolve().parent
templates = Jinja2Templates(directory=str(ROOT / "templates"))

app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")
app.mount("/icon", StaticFiles(directory=ROOT / "icon"), name="icon")

@app.get("/", include_in_schema=False)
async def home(request: Request):
    return templates.TemplateResponse(request=request, name="index.html", context={})


@app.exception_handler(404)
async def not_found(request: Request, exc: HTTPException):
    if "text/html" in request.headers.get("accept", "") and (ROOT / "static" / "404.html").exists():
        return FileResponse(ROOT / "static" / "404.html", status_code=404)
    return JSONResponse({"detail": "Not found"}, status_code=404)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
