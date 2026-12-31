function newSession(query, maxAnalytics) {
  return {
    id: crypto.randomUUID(),
    query,
    maxAnalytics,
    markdown: "",
    sources: [],
    activity: [],
    status: "running",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function activateSession(session) {
  state.current = session;
  transitionWorkspace(() => {
    elements.landing.hidden = true;
    elements.researchView.hidden = false;
    $("#research-title").textContent = session.query;
    $("#topbar-title").textContent = session.query;
  });
  $("#research-date").textContent = formatDate(session.createdAt);
  setWorkflow(session.workflowLabels || ["Planning research", "Waiting for your feedback", "Researching sources", "Writing report"]);
  if (session.status === "completed") {
    state.workflow.forEach((step) => { step.status = "complete"; });
  } else if (session.status === "waiting") {
    state.workflow[0].status = "complete";
    state.workflow[1].status = "waiting";
    state.awaitingFeedback = true;
  } else if (session.status === "failed" || session.status === "stopped") {
    state.workflow[0].status = "failed";
    state.awaitingFeedback = false;
  } else {
    state.awaitingFeedback = false;
  }
  renderWorkflow();
  if (session.markdown) {
    renderReport(session.markdown);
    $("#report-actions").hidden = false;
    elements.reportEmpty.hidden = true;
  } else {
    elements.report.replaceChildren();
    $("#report-actions").hidden = true;
    elements.reportEmpty.hidden = false;
  }
  renderSources(session.sources || []);
  renderActivity(session.activity || []);
  renderOutline();
  $("#run-error").hidden = session.status !== "failed";
  elements.reviewPanel.hidden = session.status !== "waiting";
  if (session.status === "waiting") renderAnalystReview(session);
  $("#workflow-card").dataset.state = session.status === "completed" ? "complete" : session.status === "waiting" ? "waiting" : session.status === "failed" ? "failed" : "running";
  $("#workflow-state").textContent = session.status === "completed" ? "Complete" : session.status === "waiting" ? "Needs review" : session.status === "failed" ? "Failed" : "Researching";
  $("#workflow-message").textContent = session.activity?.at(-1)?.message || (session.status === "completed" ? "Research report complete." : "Research activity will appear here.");
  renderHistory();
  closeDrawers();
}

function showLanding() {
  if (state.controller) {
    state.pendingNewResearch = true;
    state.controller.abort();
    return;
  }
  state.current = null;
  state.awaitingFeedback = false;
  state.resuming = false;
  transitionWorkspace(() => {
    elements.researchView.hidden = true;
    elements.landing.hidden = false;
    $("#topbar-title").textContent = "New research";
    $("#research-query").value = "";
  });
  renderHistory();
  closeDrawers();
  $("#research-query").focus({ preventScroll: true });
}

function setWorkflow(labels) {
  if (state.resuming && state.workflow.length) return;
  if (state.current) state.current.workflowLabels = [...labels];
  state.workflow = labels.map((label) => ({ label, status: "pending" }));
  renderWorkflow();
}

function renderWorkflow() {
  const existingItems = [...elements.workflowList.children];
  state.workflow.forEach((step, index) => {
    const item = existingItems[index] || document.createElement("li");
    item.className = `workflow-step is-${step.status}`;
    let indicator = item.querySelector(".step-indicator");
    if (!indicator) {
      indicator = document.createElement("span");
      indicator.className = "step-indicator";
      indicator.setAttribute("aria-hidden", "true");
    }
    const nextMark = step.status === "complete" ? "✓" : step.status === "failed" ? "!" : step.status === "waiting" ? "…" : step.status === "pending" ? String(index + 1) : "";
    if (indicator.textContent !== nextMark) {
      const oldMark = indicator.textContent;
      const swapMark = () => {
        indicator.textContent = nextMark;
        if (indicator.animate && !prefersReducedMotion()) {
          indicator.animate([
            { opacity: 0, filter: "blur(2px)", transform: "scale(.86)" },
            { opacity: 1, filter: "blur(0)", transform: "scale(1)" },
          ], { duration: 140, easing: "cubic-bezier(.22,1,.36,1)" });
        }
      };
      if (oldMark && indicator.animate && !prefersReducedMotion()) {
        indicator.animate([
          { opacity: 1, filter: "blur(0)", transform: "scale(1)" },
          { opacity: 0, filter: "blur(2px)", transform: "scale(.86)" },
        ], { duration: 65, easing: "ease-out" }).onfinish = swapMark;
      } else {
        swapMark();
      }
    }
    let label = item.querySelector(".workflow-label");
    if (!label) {
      label = document.createElement("span");
      label.className = "workflow-label";
    }
    label.textContent = step.label;
    if (!indicator.parentElement) item.append(indicator);
    if (!label.parentElement) item.append(label);
    if (item.parentElement !== elements.workflowList) elements.workflowList.append(item);
  });
  existingItems.slice(state.workflow.length).forEach((item) => item.remove());
}

function setWorkflowStatus(index, phase, message) {
  const boundedIndex = Math.max(0, Math.min(Number(index) || 0, state.workflow.length - 1));
  state.workflow.forEach((step, stepIndex) => {
    step.status = stepIndex < boundedIndex ? "complete" : stepIndex === boundedIndex ? "running" : "pending";
  });
  if (phase === "human_feedback") state.workflow[boundedIndex].status = "waiting";
  if (phase === "complete") state.workflow.forEach((step) => { step.status = "complete"; });
  renderWorkflow();
  elements.workflowMessage.textContent = message || phase || "Research update received.";
  $("#workflow-card").dataset.state = phase === "human_feedback" ? "waiting" : phase === "complete" ? "complete" : "running";
  $("#workflow-state").textContent = phase === "human_feedback" ? "Needs review" : phase === "complete" ? "Complete" : "Researching";
}

function addActivity(kind, message, session = state.current) {
  if (!session || !message) return;
  session.activity ||= [];
  session.activity.push({ kind, message: String(message), receivedAt: Date.now() });
  if (session.activity.length > 200) session.activity.shift();
  if (session.id === state.current?.id) renderActivity(session.activity);
}

function renderActivity(items) {
  elements.activityFeed.replaceChildren();
  $("#activity-count").textContent = String(items.length);
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty-panel";
    const icon = document.createElement("span");
    icon.className = "empty-panel-icon";
    icon.append(lucideIcon("clock"));
    const text = document.createElement("p");
    text.textContent = "Activity will appear when research starts.";
    empty.append(icon, text);
    elements.activityFeed.append(empty);
    return;
  }
  for (const item of items) {
    const entry = document.createElement("article");
    entry.className = "activity-entry";
    entry.dataset.kind = item.kind;
    const symbol = document.createElement("span");
    symbol.className = "activity-symbol";
    symbol.setAttribute("aria-hidden", "true");
    const content = document.createElement("div");
    content.className = "activity-content";
    const message = document.createElement("p");
    message.className = "activity-message";
    message.textContent = item.message;
    const time = document.createElement("time");
    time.className = "activity-time";
    time.dateTime = new Date(item.receivedAt).toISOString();
    time.textContent = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(item.receivedAt);
    content.append(message, time);
    entry.append(symbol, content);
    elements.activityFeed.append(entry);
  }
  elements.activityFeed.scrollTop = elements.activityFeed.scrollHeight;
}

function renderAnalystReview(session) {
  $("#review-question").textContent = session.reviewQuestion || "Research is paused. Add a focus change or continue with the current setup.";
  $("#feedback-text").value = session.pendingFeedback || "";
  elements.reviewPanel.hidden = false;
}

