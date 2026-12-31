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

