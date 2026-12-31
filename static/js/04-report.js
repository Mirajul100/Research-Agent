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

