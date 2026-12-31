async function apiHealth() {
  const indicator = $("#connection-status");
  try {
    const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Health request returned ${response.status}`);
    const data = await response.json();
    indicator.dataset.state = "online";
    indicator.lastElementChild.textContent = data.agent === "langgraph" ? "LangGraph connected" : "Connected";
  } catch {
    indicator.dataset.state = "offline";
    indicator.lastElementChild.textContent = "Backend unavailable";
  }
}

function dispatchSSE(block, onEvent) {
  let name = "message";
  const data = [];
  for (const raw of block.split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (!line || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "event") name = value;
    if (field === "data") data.push(value);
  }
  if (!data.length) return;
  try {
    onEvent(name, JSON.parse(data.join("\n")));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("The backend sent an invalid event response.");
    throw error;
  }
}

async function consumeSSE(response, signal, onEvent) {
  if (!response.ok) {
    let detail = `Request failed (${response.status}).`;
    try {
      const body = await response.json();
      detail = body.detail || body.message || detail;
    } catch { /* Keep the HTTP status message. */ }
    throw new Error(detail);
  }
  if (!response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
    throw new Error("The backend response was not a research event stream.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        dispatchSSE(buffer.slice(0, boundary), onEvent);
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf("\n\n");
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) dispatchSSE(buffer, onEvent);
  } finally {
    if (signal.aborted) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function beginSession(query, maxAnalytics) {
  if (state.controller) return;
  const session = newSession(query.trim(), maxAnalytics);
  state.current = session;
  state.sessions.unshift(session);
  activateSession(session);
  notify("Research started", "success");
  elements.report.replaceChildren();
  elements.reportEmpty.hidden = true;
  elements.reportLoading.hidden = false;
  $("#run-error").hidden = true;
  elements.reviewPanel.hidden = true;
  addActivity("status", "Research request sent to the backend.", session);
  startRequest("/api/research/stream", {
    query: session.query,
    max_analytics: session.maxAnalytics,
    session_id: session.id,
  }, session, false);
}

function startRequest(path, payload, session, isResume) {
  if (state.controller) return;
  const controller = new AbortController();
  state.controller = controller;
  state.resuming = isResume;
  state.timedOut = false;
  session.status = "running";
  if (isResume) {
    state.awaitingFeedback = false;
    session.pendingFeedback = payload.feedback;
    elements.reviewPanel.hidden = true;
  }
  $("#workflow-card").dataset.state = "running";
  $("#workflow-state").textContent = "Researching";
  $("#stream-status-text").textContent = isResume ? "Continuing this research run" : "Research is running";
  elements.streamDock.hidden = false;
  elements.report.setAttribute("aria-busy", "true");
  elements.reportLoading.hidden = Boolean(session.markdown);
  saveCurrent();

  state.timeoutId = window.setTimeout(() => {
    state.timedOut = true;
    controller.abort();
  }, REQUEST_LIMIT_MS);

  void (async () => {
    let terminalEventReceived = false;
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      await consumeSSE(response, controller.signal, (eventName, data) => {
        if (["done", "human_feedback", "error"].includes(eventName)) terminalEventReceived = true;
        handleEvent(eventName, data, session);
      });
      if (!controller.signal.aborted && !terminalEventReceived) {
        throw new Error("The research connection closed before a completion or feedback event arrived.");
      }
    } catch (error) {
      if (controller.signal.aborted && !state.timedOut) {
        session.status = state.awaitingFeedback ? "waiting" : "stopped";
        addActivity("status", "Research request stopped by the user.", session);
      } else if (state.timedOut) {
        session.status = "failed";
        showRunError("This research request reached the 15 minute connection limit. Start a new run if the backend is still working.");
        addActivity("error", "Research request timed out after 15 minutes.", session);
      } else if (isResume && state.awaitingFeedback === false) {
        state.awaitingFeedback = true;
        session.status = "waiting";
        session.pendingFeedback = payload.feedback;
        renderAnalystReview(session);
        notify(error.message || "Could not resume the research run.", "error");
      } else {
        session.status = "failed";
        showRunError(error.message || "The research backend could not be reached.");
        addActivity("error", error.message || "The research backend could not be reached.", session);
      }
    } finally {
      window.clearTimeout(state.timeoutId);
      state.timeoutId = null;
      state.controller = null;
      elements.streamDock.hidden = true;
      elements.report.setAttribute("aria-busy", "false");
      elements.reportLoading.hidden = true;
      if (session.status === "stopped" && !session.markdown) {
        elements.reportEmpty.hidden = false;
        elements.reportEmpty.querySelector("p").textContent = "Research stopped. Start a new run when you are ready.";
      }
      if (session.status === "running") session.status = state.awaitingFeedback ? "waiting" : "completed";
      elements.reviewPanel.hidden = !state.awaitingFeedback;
      $("#workflow-card").dataset.state = session.status === "waiting" ? "waiting" : session.status === "failed" ? "failed" : session.status === "stopped" ? "failed" : "complete";
      $("#workflow-state").textContent = session.status === "waiting" ? "Needs review" : session.status === "failed" ? "Failed" : session.status === "stopped" ? "Stopped" : "Complete";
      state.resuming = false;
      saveCurrent();
      renderHistory();
      if (state.pendingNewResearch) {
        state.pendingNewResearch = false;
        showLanding();
      }
    }
  })();
}

function handleEvent(eventName, data, session) {
  if (eventName === "plan") {
    if (!state.resuming && Array.isArray(data.steps) && data.steps.length) setWorkflow(data.steps);
    addActivity("status", "Research workflow started.", session);
    return;
  }
  if (eventName === "status") {
    setWorkflowStatus(data.step_index, data.phase, data.message);
    elements.workflowMessage.textContent = data.message || data.phase || "Research update received.";
    $("#stream-status-text").textContent = data.message || "Research is running";
    addActivity("status", data.message || data.phase || "Research status updated.", session);
    if (state.resuming) state.resuming = false;
    return;
  }
  if (eventName === "human_feedback") {
    session.reviewQuestion = "Research is paused. Add a focus change or continue with the current setup.";
    session.pendingFeedback = "";
    session.status = "waiting";
    state.awaitingFeedback = true;
    renderAnalystReview(session);
    addActivity("status", session.reviewQuestion, session);
    saveCurrent();
    return;
  }
  if (eventName === "source") {
    session.sources ||= [];
    const existing = session.sources.findIndex((source) => String(source.id) === String(data.id));
    if (existing >= 0) session.sources[existing] = data;
    else session.sources.push(data);
    renderSources(session.sources);
    addActivity("source", `Source found: ${data.title || data.domain || `Reference ${data.id}`}`, session);
    return;
  }
  if (eventName === "token") {
    const text = typeof data.text === "string" ? data.text : "";
    if (!text.trim()) {
      session.status = "failed";
      showRunError("The backend returned an empty report.");
      addActivity("error", "The backend returned an empty report.", session);
      return;
    }
    session.markdown = text;
    session.status = "completed";
    renderReport(text);
    addActivity("status", "Final report received.", session);
    return;
  }
  if (eventName === "done") {
    if (!session.markdown.trim()) {
      session.status = "failed";
      showRunError("The backend ended the run without returning a report.");
      addActivity("error", "The backend ended the run without returning a report.", session);
      return;
    }
    state.awaitingFeedback = false;
    session.status = "completed";
    setWorkflowStatus(0, "complete", `Research complete${Number(data.duration_seconds) > 0 ? ` in ${data.duration_seconds.toFixed(1)} seconds` : ""}.`);
    $("#workflow-message").textContent = `Research complete${Number(data.duration_seconds) > 0 ? ` in ${data.duration_seconds.toFixed(1)} seconds` : ""}.`;
    addActivity("status", "Research run completed.", session);
    renderReport(session.markdown);
    return;
  }
  if (eventName === "error") {
    state.awaitingFeedback = false;
    session.status = "failed";
    showRunError(data.message || "The research workflow failed.");
    addActivity("error", data.message || "The research workflow failed.", session);
  }
}

function showRunError(message) {
  $("#run-error-message").textContent = message;
  $("#run-error").hidden = false;
  $("#workflow-card").dataset.state = "failed";
  $("#workflow-state").textContent = "Failed";
  $("#workflow-message").textContent = message;
  const runningStep = state.workflow.find((step) => step.status === "running" || step.status === "waiting");
  if (runningStep) runningStep.status = "failed";
  renderWorkflow();
}

function resumeSession(feedback) {
  if (!state.current || state.controller) return;
  startRequest("/api/research/resume", {
    session_id: state.current.id,
    feedback,
  }, state.current, true);
}

