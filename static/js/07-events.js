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
    elements.shell.classList.toggle("inspector-collapsed", collapsed);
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
