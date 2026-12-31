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

