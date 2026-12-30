const HISTORY_KEY = "researchone.history.v1";
const THEME_KEY = "researchone.theme.v1";
const MAX_ANALYTICS_KEY = "researchone.max_analytics.v1";
const MAX_HISTORY = 60;
const REQUEST_LIMIT_MS = 15 * 60 * 1000;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
function lucideIcon(name) {
  const icon = document.createElementNS(SVG_NAMESPACE, "svg");
  icon.classList.add("lucide-icon");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  const use = document.createElementNS(SVG_NAMESPACE, "use");
  use.setAttribute("href", `#lucide-${name}`);
  icon.append(use);
  return icon;
}

const elements = {
  shell: $("#app-shell"),
  sidebar: $("#sidebar"),
  inspector: $("#inspector"),
  landing: $("#landing"),
  researchView: $("#research-view"),
  query: $("#research-query"),
  maxAnalytics: $("#max-analytics"),
  workflowList: $("#workflow-list"),
  workflowMessage: $("#workflow-message"),
  report: $("#report-document"),
  reportEmpty: $("#report-empty"),
  reportLoading: $("#report-loading"),
  reviewPanel: $("#review-panel"),
  feedbackText: $("#feedback-text"),
  streamDock: $("#stream-dock"),
  activityFeed: $("#activity-feed"),
  sourceList: $("#source-list"),
  contentsList: $("#contents-list"),
  historyList: $("#history-list"),
};

function readMaxAnalytics() {
  try {
    const value = Number(localStorage.getItem(MAX_ANALYTICS_KEY));
    return Number.isInteger(value) && value >= 1 && value <= 3 ? value : 1;
  } catch {
    return 1;
  }
}

elements.maxAnalytics.value = String(readMaxAnalytics());

const state = {
  sessions: loadHistory(),
  current: null,
  controller: null,
  timeoutId: null,
  timedOut: false,
  awaitingFeedback: false,
  resuming: false,
  pendingNewResearch: false,
  drawerTrigger: null,
  workflow: [],
  activePanel: "activity",
};

function loadHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(value)
      ? value
        .filter((item) => item && typeof item.id === "string" && typeof item.query === "string")
        .map((item) => item.status === "running" ? { ...item, status: "stopped" } : item)
      : [];
  } catch {
    return [];
  }
}

function persistHistory() {
  state.sessions.sort((a, b) => b.updatedAt - a.updatedAt);
  state.sessions = state.sessions.slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(state.sessions));
  } catch {
    notify("Browser storage is full. Download this report to keep a copy.", "error");
  }
  renderHistory();
}

function saveCurrent() {
  if (!state.current) return;
  state.current.updatedAt = Date.now();
  const index = state.sessions.findIndex((session) => session.id === state.current.id);
  if (index >= 0) state.sessions[index] = state.current;
  else state.sessions.unshift(state.current);
  persistHistory();
}

function formatDate(timestamp) {
  if (!timestamp) return "";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(timestamp);
}

function transitionWorkspace(update) {
  if (document.startViewTransition && !prefersReducedMotion()) {
    document.startViewTransition(update);
  } else {
    update();
  }
}

function dateGroup(timestamp) {
  const date = new Date(timestamp);
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.floor((startToday - startDate) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  return "Earlier";
}

function renderHistory() {
  const term = $("#history-search").value.trim().toLocaleLowerCase();
  const visible = state.sessions.filter((session) => session.query.toLocaleLowerCase().includes(term));
  const groups = new Map();
  for (const session of visible) {
    const key = dateGroup(session.createdAt || session.updatedAt || Date.now());
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(session);
  }
  elements.historyList.replaceChildren();
  for (const groupName of ["Today", "Yesterday", "Previous 7 days", "Earlier"]) {
    const sessions = groups.get(groupName);
    if (!sessions?.length) continue;
    const group = document.createElement("section");
    group.className = "history-group";
    const label = document.createElement("h2");
    label.className = "history-group-label";
    label.textContent = groupName;
    group.append(label);
    for (const session of sessions) {
      const row = document.createElement("div");
      row.className = `history-item${state.current?.id === session.id ? " is-current" : ""}`;
      const open = document.createElement("button");
      open.className = "history-open";
      open.type = "button";
      open.dataset.openSession = session.id;
      open.setAttribute("aria-current", state.current?.id === session.id ? "page" : "false");
      const title = document.createElement("span");
      title.className = "history-query";
      title.textContent = session.query;
      const meta = document.createElement("span");
      meta.className = `history-date status-${session.status || "saved"}`;
      meta.textContent = session.status === "waiting" ? "Waiting for your feedback" : session.status === "running" ? "Researching" : session.status === "failed" ? "Failed" : formatDate(session.createdAt);
      open.append(title, meta);
      const remove = document.createElement("button");
      remove.className = "history-delete";
      remove.type = "button";
      remove.dataset.deleteSession = session.id;
      remove.append(lucideIcon("trash"));
      remove.setAttribute("aria-label", `Delete ${session.query}`);
      row.append(open, remove);
      group.append(row);
    }
    elements.historyList.append(group);
  }
  $("#history-count").textContent = String(visible.length);
  $("#history-empty").hidden = visible.length > 0;
}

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

function safeRenderMarkdown(markdown) {
  if (!window.marked || !window.DOMPurify) {
    elements.report.textContent = markdown;
    return;
  }
  const rendered = window.marked.parse(markdown, { gfm: true, breaks: false });
  elements.report.innerHTML = window.DOMPurify.sanitize(rendered, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "iframe", "form", "input", "button"],
    FORBID_ATTR: ["style", "onerror", "onclick"],
  });
  $$("a", elements.report).forEach((link) => {
    const url = new URL(link.href, window.location.origin);
    if (["http:", "https:"].includes(url.protocol)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      if (/^https?:\/\/\S+$/i.test(link.textContent.trim())) link.classList.add("report-source-link");
    }
  });
  decorateCitations();
  groupSourceLinks();
  decorateHeadings();
}

function groupSourceLinks() {
  for (const paragraph of $$(".report-document p")) {
    const nodes = [...paragraph.childNodes];
    const isSourceLink = (node) => node instanceof HTMLAnchorElement && node.classList.contains("report-source-link");
    if (!nodes.some(isSourceLink)) continue;
    if (!nodes.every((node) => (
      (node.nodeType === Node.TEXT_NODE && !node.textContent.trim())
      || isSourceLink(node)
      || (node instanceof HTMLButtonElement && node.classList.contains("citation-button"))
    ))) continue;

    const list = document.createElement("ul");
    list.className = "report-source-list";
    const rows = [];
    let row = null;
    let pending = [];
    for (const node of nodes) {
      if (isSourceLink(node)) {
        if (row) rows.push(row);
        row = document.createElement("li");
        row.className = "report-source-row";
        row.append(...pending, node);
        pending = [];
      } else {
        pending.push(node);
      }
    }
    if (row) {
      row.append(...pending);
      rows.push(row);
    }
    const sourceNumber = (item) => Number(item.querySelector(".citation-button")?.textContent.match(/\d+/)?.[0] || Infinity);
    rows.sort((a, b) => sourceNumber(a) - sourceNumber(b));
    list.append(...rows);
    paragraph.replaceWith(list);
  }
}

function decorateCitations() {
  const walker = document.createTreeWalker(elements.report, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || parent.closest("a,code,pre,button,script,style")) return NodeFilter.FILTER_REJECT;
      return /\[\d+\]/.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    node.nodeValue.split(/(\[\d+\])/g).forEach((piece) => {
      const match = piece.match(/^\[(\d+)\]$/);
      if (!match) {
        fragment.append(document.createTextNode(piece));
        return;
      }
      const button = document.createElement("button");
      button.className = "citation-button";
      button.type = "button";
      button.dataset.sourceId = match[1];
      button.textContent = piece;
      button.setAttribute("aria-label", `Open source ${match[1]}`);
      fragment.append(button);
    });
    node.replaceWith(fragment);
  }
}

function decorateHeadings() {
  const counts = new Map();
  const headings = $$('h1,h2,h3', elements.report);
  for (const heading of headings) {
    const base = heading.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
    const count = counts.get(base) || 0;
    counts.set(base, count + 1);
    heading.id = count ? `${base}-${count + 1}` : base;
  }
  renderOutline();
}

function renderReport(markdown) {
  const revealReport = Boolean(markdown) && elements.report.childElementCount === 0;
  safeRenderMarkdown(markdown);
  if (revealReport && !prefersReducedMotion()) {
    elements.report.classList.add("is-revealing");
    elements.report.addEventListener("animationend", () => elements.report.classList.remove("is-revealing"), { once: true });
  }
  elements.reportEmpty.hidden = Boolean(markdown);
  $("#report-actions").hidden = !markdown;
  elements.report.setAttribute("aria-busy", String(Boolean(state.controller)));
}

function renderSources(sources) {
  elements.sourceList.replaceChildren();
  $("#source-count").textContent = String(sources.length);
  if (!sources.length) {
    const empty = document.createElement("div");
    empty.className = "empty-panel";
    const icon = document.createElement("span");
    icon.className = "empty-panel-icon";
    icon.append(lucideIcon("link"));
    const text = document.createElement("p");
    text.textContent = "Sources will appear when the report is ready.";
    empty.append(icon, text);
    elements.sourceList.append(empty);
    return;
  }
  const orderedSources = [...sources].sort((a, b) => Number(a.id) - Number(b.id));
  for (const source of orderedSources) {
    const card = document.createElement("article");
    card.className = "source-card";
    card.id = `source-${source.id}`;
    const head = document.createElement("div");
    head.className = "source-card-head";
    const index = document.createElement("span");
    index.className = "source-index";
    index.textContent = `[${source.id}]`;
    const title = document.createElement("h3");
    title.className = "source-title";
    title.textContent = source.title || "Research reference";
    head.append(index, title);
    const domain = document.createElement("p");
    domain.className = "source-domain";
    domain.textContent = source.domain || "";
    const snippet = document.createElement("p");
    snippet.className = "source-snippet";
    snippet.textContent = source.snippet || "";
    card.append(head, domain, snippet);
    if (source.url) {
      try {
        const url = new URL(source.url);
        if (["http:", "https:"].includes(url.protocol)) {
          const link = document.createElement("a");
          link.className = "source-link";
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          const label = source.domain || url.hostname;
          link.textContent = `Open source: ${label}`;
          link.setAttribute("aria-label", `Open source: ${source.title || label}`);
          const videoHosts = ["youtube.com", "youtu.be", "vimeo.com"];
          const isVideo = videoHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
          link.append(lucideIcon(isVideo ? "video" : "external-link"));
          card.append(link);
        }
      } catch {
        // Invalid or non-web source links remain plain text.
      }
    }
    elements.sourceList.append(card);
  }
}

function renderOutline() {
  elements.contentsList.replaceChildren();
  const headings = $$('h2,h3', elements.report);
  if (!headings.length) {
    const text = document.createElement("p");
    text.className = "panel-subheading";
    text.textContent = "Report headings will appear here.";
    elements.contentsList.append(text);
    return;
  }
  for (const heading of headings) {
    const link = document.createElement("a");
    link.href = `#${heading.id}`;
    link.className = `contents-link${heading.tagName === "H3" ? " is-nested" : ""}`;
    link.textContent = heading.textContent.trim();
    link.addEventListener("click", (event) => {
      event.preventDefault();
      heading.scrollIntoView({ behavior: prefersReducedMotion() ? "instant" : "smooth", block: "start" });
      closeDrawers();
    });
    elements.contentsList.append(link);
  }
}

function selectInspectorPanel(name) {
  state.activePanel = name;
  $$(".inspector-tab").forEach((tab) => {
    const active = tab.dataset.panel === name;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  $$(".inspector-panel").forEach((panel) => { panel.hidden = panel.id !== `${name}-panel`; });
}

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

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    notify(successMessage, "success");
  } catch {
    notify("Clipboard access was blocked by this browser.", "error");
  }
}

function downloadMarkdown() {
  if (!state.current?.markdown) return;
  const blob = new Blob([state.current.markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const filename = state.current.query.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "research-report";
  link.href = url;
  link.download = `${filename}.md`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function notify(message, kind = "") {
  const region = $("#toast-region");
  const toast = document.createElement("div");
  toast.className = `toast${kind ? ` is-${kind}` : ""}`;
  toast.setAttribute("role", kind === "error" ? "alert" : "status");
  if (kind === "success") {
    const mark = document.createElement("span");
    mark.className = "toast-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.append(lucideIcon("check"));
    toast.append(mark, document.createTextNode(message));
  } else {
    toast.textContent = message;
  }
  region.append(toast);
  window.setTimeout(() => {
    toast.classList.add("is-leaving");
    window.setTimeout(() => toast.remove(), 150);
  }, 3600);
}

function openCitation(sourceId) {
  selectInspectorPanel("sources");
  elements.shell.classList.add("inspector-open");
  $("#toggle-inspector").setAttribute("aria-expanded", "true");
  $$(".source-card").forEach((card) => card.classList.remove("is-highlighted"));
  const card = $(`#source-${CSS.escape(sourceId)}`);
  if (!card) {
    notify(`Source [${sourceId}] is not in the source list.`, "error");
    return;
  }
  card.classList.add("is-highlighted");
  card.scrollIntoView({ behavior: prefersReducedMotion() ? "instant" : "smooth", block: "nearest" });
}

function toggleSidebar() {
  if (window.matchMedia("(max-width: 760px)").matches) {
    const opened = !elements.shell.classList.contains("sidebar-open");
    if (opened) {
      closeInspectorDrawer();
      state.drawerTrigger = $("#open-sidebar");
      elements.shell.classList.add("sidebar-open");
      $("#new-research").focus();
    } else {
      elements.shell.classList.remove("sidebar-open");
      syncDrawerInert();
      state.drawerTrigger?.focus();
      state.drawerTrigger = null;
    }
    $("#open-sidebar").setAttribute("aria-expanded", String(opened));
    syncDrawerInert();
  } else {
    const collapsed = !elements.shell.classList.contains("sidebar-collapsed");
    transitionWorkspace(() => elements.shell.classList.toggle("sidebar-collapsed", collapsed));
    $("#collapse-sidebar").setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
    $("#collapse-sidebar").replaceChildren(lucideIcon(collapsed ? "panel-left-open" : "panel-left-close"));
    $("#new-research").setAttribute("aria-label", collapsed ? "Start new research" : "New research");
  }
}

function closeDrawers() {
  const trigger = state.drawerTrigger;
  elements.shell.classList.remove("sidebar-open", "inspector-open");
  $("#open-sidebar").setAttribute("aria-expanded", "false");
  $("#toggle-inspector").setAttribute("aria-expanded", String(!elements.shell.classList.contains("inspector-collapsed")));
  syncDrawerInert();
  state.drawerTrigger = null;
  if (trigger?.isConnected && window.matchMedia("(max-width: 1040px)").matches) trigger.focus();
}

function closeInspectorDrawer() {
  elements.shell.classList.remove("inspector-open");
  $("#toggle-inspector").setAttribute("aria-expanded", "false");
  syncDrawerInert();
}

function syncDrawerInert() {
  const mobileSidebar = window.matchMedia("(max-width: 760px)").matches;
  const overlayInspector = window.matchMedia("(max-width: 1040px)").matches;
  elements.sidebar.inert = mobileSidebar && !elements.shell.classList.contains("sidebar-open");
  elements.inspector.inert = overlayInspector && !elements.shell.classList.contains("inspector-open");
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function applyTheme(theme) {
  const selected = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = selected;
  $("meta[name='theme-color']").content = selected === "dark" ? "#0d0f12" : "#f5f6f7";
  $("#theme-label").textContent = selected === "dark" ? "Light appearance" : "Dark appearance";
  $("#theme-toggle").setAttribute("aria-label", `Switch to ${selected === "dark" ? "light" : "dark"} appearance`);
  $("#theme-symbol").replaceChildren(lucideIcon(selected === "dark" ? "sun" : "moon"));
  try { localStorage.setItem(THEME_KEY, selected); } catch { /* Keep the selected appearance for this page view. */ }
}

$("#research-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = elements.query.value.trim();
  if (!query) {
    elements.query.focus();
    notify("Enter a research question to continue.", "error");
    return;
  }
  const maxAnalytics = Number(elements.maxAnalytics.value);
  if (!Number.isInteger(maxAnalytics) || maxAnalytics < 1 || maxAnalytics > 3) {
    elements.maxAnalytics.focus();
    notify("Choose between 1 and 3 analysts.", "error");
    return;
  }
  try { localStorage.setItem(MAX_ANALYTICS_KEY, String(maxAnalytics)); } catch { /* Use the selected count for this run. */ }
  beginSession(query, maxAnalytics);
});

elements.query.addEventListener("input", () => {
  elements.query.style.height = "auto";
  elements.query.style.height = `${Math.min(elements.query.scrollHeight, 200)}px`;
});

elements.query.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    $("#research-form").requestSubmit();
  }
});

$("#suggestion-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-query]");
  if (!button) return;
  elements.query.value = button.dataset.query;
  elements.query.dispatchEvent(new Event("input", { bubbles: true }));
  elements.query.focus();
});

$("#new-research").addEventListener("click", showLanding);
$("#new-run-from-report").addEventListener("click", showLanding);
$("#clear-query").addEventListener("click", () => {
  elements.query.value = "";
  elements.query.dispatchEvent(new Event("input", { bubbles: true }));
  elements.query.focus();
});
$("#history-search").addEventListener("input", renderHistory);

elements.historyList.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-delete-session]");
  if (remove) {
    const id = remove.dataset.deleteSession;
    if (state.controller && state.current?.id === id) {
      notify("Stop this research run before deleting it.", "error");
      return;
    }
    state.sessions = state.sessions.filter((session) => session.id !== id);
    if (state.current?.id === id) showLanding();
    persistHistory();
    return;
  }
  const open = event.target.closest("[data-open-session]");
  if (!open) return;
  if (state.controller) {
    notify("Stop the active research run before opening another report.", "error");
    return;
  }
  const session = state.sessions.find((item) => item.id === open.dataset.openSession);
  if (session) activateSession(session);
});

$("#feedback-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!state.current || state.controller) return;
  const action = event.submitter?.dataset.feedback;
  const feedback = elements.feedbackText.value.trim();
  if (action === "revise" && !feedback) {
    notify("Add the changes you want, or continue research.", "error");
    elements.feedbackText.focus();
    return;
  }
  resumeSession(action === "approve" ? "approved" : feedback);
});

$("#stop-research").addEventListener("click", () => state.controller?.abort());
$("#toggle-inspector").addEventListener("click", () => {
  if (window.matchMedia("(max-width: 1040px)").matches) {
    const opened = !elements.shell.classList.contains("inspector-open");
    if (opened) {
      elements.shell.classList.remove("sidebar-open");
      $("#open-sidebar").setAttribute("aria-expanded", "false");
      state.drawerTrigger = $("#toggle-inspector");
      elements.shell.classList.add("inspector-open");
      $("#activity-tab").focus();
    } else {
      closeDrawers();
    }
    $("#toggle-inspector").setAttribute("aria-expanded", String(opened));
    syncDrawerInert();
  } else {
    const collapsed = !elements.shell.classList.contains("inspector-collapsed");
    transitionWorkspace(() => elements.shell.classList.toggle("inspector-collapsed", collapsed));
    $("#toggle-inspector").setAttribute("aria-expanded", String(!collapsed));
  }
});
$("#collapse-sidebar").addEventListener("click", toggleSidebar);
$("#open-sidebar").addEventListener("click", toggleSidebar);
$("#close-sidebar").addEventListener("click", closeDrawers);
$("#close-inspector").addEventListener("click", closeDrawers);
$("#drawer-scrim").addEventListener("click", closeDrawers);
$("#inspector-scrim").addEventListener("click", closeDrawers);
$("#theme-toggle").addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

$(".inspector-tabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-panel]");
  if (button) selectInspectorPanel(button.dataset.panel);
});

$(".inspector-tabs").addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const tabs = $$(".inspector-tab");
  const activeIndex = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
  const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (activeIndex + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
  event.preventDefault();
  tabs[nextIndex].focus();
  selectInspectorPanel(tabs[nextIndex].dataset.panel);
});

elements.report.addEventListener("click", (event) => {
  const citation = event.target.closest("[data-source-id]");
  if (citation) {
    openCitation(citation.dataset.sourceId);
  }
});

$("#copy-report").addEventListener("click", () => copyText(state.current?.markdown || "", "Markdown report copied."));
$("#download-report").addEventListener("click", downloadMarkdown);
$("#print-report").addEventListener("click", () => window.print());
$("#copy-activity").addEventListener("click", () => {
  const lines = (state.current?.activity || []).map((item) => `${new Date(item.receivedAt).toLocaleTimeString()}  ${item.message}`);
  if (!lines.length) return notify("There are no activity events to copy.");
  copyText(lines.join("\n"), "Activity log copied.");
});
$("#clear-activity").addEventListener("click", () => {
  if (!state.current) return;
  state.current.activity = [];
  renderActivity([]);
  saveCurrent();
});
$("#dismiss-error").addEventListener("click", () => { $("#run-error").hidden = true; });
$("#toggle-workflow").addEventListener("click", () => {
  const expanded = $("#toggle-workflow").getAttribute("aria-expanded") === "true";
  $("#toggle-workflow").setAttribute("aria-expanded", String(!expanded));
  $("#workflow-body").hidden = expanded;
  $("#toggle-workflow").textContent = expanded ? "Expand" : "Collapse";
});

let historySwipe = null;
let swallowHistoryClick = false;
elements.historyList.addEventListener("pointerdown", (event) => {
  const row = event.target.closest(".history-item");
  if (!row || event.button > 0) return;
  historySwipe = { row, pointerId: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
});
elements.historyList.addEventListener("pointermove", (event) => {
  if (!historySwipe || historySwipe.pointerId !== event.pointerId) return;
  const dx = event.clientX - historySwipe.x;
  const dy = event.clientY - historySwipe.y;
  if (!historySwipe.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) + 4) {
    historySwipe.horizontal = true;
    historySwipe.row.setPointerCapture(event.pointerId);
  }
  if (!historySwipe.horizontal) return;
  event.preventDefault();
  historySwipe.row.querySelector(".history-open").style.transform = `translateX(${Math.max(-56, Math.min(0, dx))}px)`;
});
const finishHistorySwipe = (event) => {
  if (!historySwipe || historySwipe.pointerId !== event.pointerId) return;
  const { row, x, horizontal } = historySwipe;
  const dx = event.clientX - x;
  if (horizontal) {
    const swiped = dx < -38;
    row.classList.toggle("is-swiped", swiped);
    row.querySelector(".history-open").style.transform = swiped ? "translateX(-56px)" : "";
    swallowHistoryClick = true;
    window.setTimeout(() => { swallowHistoryClick = false; }, 0);
  }
  historySwipe = null;
};
elements.historyList.addEventListener("pointerup", finishHistorySwipe);
elements.historyList.addEventListener("pointercancel", finishHistorySwipe);
elements.historyList.addEventListener("click", (event) => {
  if (!swallowHistoryClick) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  swallowHistoryClick = false;
}, true);

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const typing = target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    showLanding();
    return;
  }
  if (!typing && event.key === "/") {
    event.preventDefault();
    $("#history-search").focus();
  }
  if (event.key === "Escape") {
    closeDrawers();
  }
});

const savedTheme = (() => {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
})();
applyTheme(savedTheme === "light" ? "light" : "dark");
renderHistory();
selectInspectorPanel("activity");
syncDrawerInert();
window.addEventListener("resize", syncDrawerInert, { passive: true });
void apiHealth();
