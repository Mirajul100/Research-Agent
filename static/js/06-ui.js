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

