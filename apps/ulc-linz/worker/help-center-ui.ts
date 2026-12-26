import { ULC_HELP_TOPICS } from "./help-catalog";
import { ULC_START_HELP_HTML } from "./start-help-ui";

interface HelpContext {
  anchor: string;
  topic: string;
  tabs?: { selector: string; attribute: string; topics: Record<string, string> };
}

const page = (section: string, topic: string): HelpContext => ({
  anchor: '[data-app-section="' + section + '"] h1',
  topic,
});

// The current selected tab, not the last tab visited or the user's role,
// determines the help topic. All selectors belong to existing UI markup.
export const ULC_HELP_CONTEXTS: HelpContext[] = [
  page("home", "start"),
  {
    ...page("masterdata", "masterdata"),
    tabs: {
      selector: '[data-masterdata-tab][aria-selected="true"]:not([hidden])',
      attribute: "data-masterdata-tab",
      topics: {
        athletes: "masterdata.athletes", trainers: "masterdata.coaches",
        groups: "masterdata.groups", options: "masterdata.options",
        "video-disciplines": "masterdata.disciplines",
        "video-schemas": "masterdata.intervals",
        "video-distance-schemas": "masterdata.distances",
        "role-profiles": "masterdata.roles",
      },
    },
  },
  page("users", "users"),
  page("registration", "registration"),
  page("kindertraining", "attendance"),
  ...["kids", "u12", "u14"].map((kind): HelpContext => page(kind, kind)),
  {
    ...page("training-plans", "planning"),
    tabs: {
      selector: '[data-training-plan-mode][aria-selected="true"]',
      attribute: "data-training-plan-mode",
      topics: { group: "planning.group", athlete: "planning.athlete" },
    },
  },
  page("training-documentation", "documentation"),
  page("exercise-catalog", "exercises"),
  page("training-blocks", "blocks"),
  page("useful", "tools"),
  page("video-statistics", "timing.stats"),
  page("countdown", "countdown"),
  {
    anchor: "#exercise-catalog-editor-title", topic: "exercises",
    tabs: {
      selector: '[data-exercise-catalog-tab][aria-selected="true"]',
      attribute: "data-exercise-catalog-tab",
      topics: {
        basis: "exercises.base", instructions: "exercises.instructions",
        groups: "exercises.groups", parameters: "exercises.parameters",
        similar: "exercises.similar", usage: "exercises.usage",
        media: "exercises.videos",
      },
    },
  },
  {
    anchor: "#training-block-info-title", topic: "exercises.detail.base",
    tabs: {
      selector: '[data-training-block-info-tab][aria-selected="true"]',
      attribute: "data-training-block-info-tab",
      topics: {
        basis: "exercises.detail.base", hinweise: "exercises.detail.notes", zuordnung: "exercises.detail.assignment",
        parameter: "exercises.detail.parameters", videos: "exercises.detail.videos",
      },
    },
  },
  ...["kids", "u12", "u14"].flatMap((kind): HelpContext[] => [
    { anchor: "#" + kind + "-assignment-heading", topic: kind + ".contents" },
    {
      anchor: "#" + kind + "-statistics-title", topic: kind + ".stats.sessions",
      tabs: {
        selector: '[data-' + kind + '-stats-tab][aria-pressed="true"]',
        attribute: "data-" + kind + "-stats-tab",
        topics: {
          trainings: kind + ".stats.sessions", athletes: kind + ".stats.athletes",
          categories: kind + ".stats.categories", trainers: kind + ".stats.coaches",
        },
      },
    },
  ]),
  { anchor: 'dialog.compact-overlay[aria-label="Gruppenmatrix"] > header > strong', topic: "registration.matrix" },
  { anchor: "#kindertraining-registration-matrix .kindertraining-registration-matrix__heading > strong", topic: "registration.matrix" },
  { anchor: "#registration-proxy-title", topic: "registration" },
  { anchor: "#attendance-calendar-title", topic: "calendar" },
  { anchor: "#group-calendar-panel h3", topic: "calendar.deadline" },
  { anchor: "#settings-title", topic: "countdown.settings" },
  { anchor: "#athlete-overlay-title", topic: "masterdata.athletes" },
  { anchor: "#athlete-contact-form-title", topic: "people.contacts" },
  { anchor: "#athlete-group-form h2", topic: "people.assignment" },
  { anchor: "#trainer-group-form h2", topic: "people.assignment" },
  { anchor: '[data-masterdata-panel="options"] > h2', topic: "exercises.options" },
  { anchor: "#useful .utility-card:has(#vl-connect) h2", topic: "videolab.connection" },
  { anchor: "#trainer-overlay-title", topic: "masterdata.coaches" },
  { anchor: "#group-overlay-title", topic: "masterdata.groups" },
  { anchor: "#role-profile-title", topic: "masterdata.roles" },
  { anchor: "#masterdata-import-title", topic: "exchange" },
  { anchor: "#exercise-catalog-import-title", topic: "exchange" },
  { anchor: "#user-admin-create-title", topic: "account" },
  { anchor: "#user-admin-reset-title", topic: "account" },
  { anchor: "#user-admin-invite-title", topic: "account" },
  { anchor: "#user-admin-access-title", topic: "users" },
  { anchor: "#training-plan-editor-title", topic: "planning.editor" },
  { anchor: "#training-plan-distribute-title", topic: "planning.copy" },
  { anchor: "#training-plan-picker-title", topic: "planning.template" },
  { anchor: "#training-plan-save-template-title", topic: "planning.template" },
  { anchor: "#training-documentation-title", topic: "documentation" },
  { anchor: "#training-block-editor-title", topic: "blocks.base" },
  { anchor: ".training-block-exercises-card h3", topic: "blocks.parameters" },
  { anchor: "#training-block-history-card h3", topic: "blocks.versions" },
  { anchor: "#app-performance-heading", topic: "diagnostics" },
  { anchor: "#ap15-dashboard .section-heading h2", topic: "admin.review" },
];

export const ULC_HELP_CENTER_HTML = `
<dialog id="ulc-help-center" aria-labelledby="ulc-help-center-title">
  <header class="ulc-help-center__header">
    <h2 id="ulc-help-center-title">Hilfe</h2>
    <button class="ulc-help-center__close" type="button" aria-label="Hilfe schließen" title="Schließen">✕</button>
  </header>
  <div class="ulc-help-center__body">
    <div id="ulc-help-index">
      <label for="ulc-help-search">Hilfethemen suchen</label>
      <input id="ulc-help-search" type="search" placeholder="z. B. Trainingsplanung" autocomplete="off" />
      <p class="ulc-help-center__note">Welche Funktionen du nutzen kannst, hängt von deinen bestehenden Berechtigungen ab.</p>
      <p id="ulc-help-count" role="status"></p>
      <div id="ulc-help-results"></div>
      <details class="ulc-help-center__quick"><summary>Fünf Kurzanleitungen</summary>
        ${ULC_START_HELP_HTML}
      </details>
    </div>
    <div id="ulc-help-detail" hidden>
      <button id="ulc-help-back" type="button" class="ulc-help-center__topic">‹ Alle Hilfethemen</button>
      <article id="ulc-help-article"></article>
    </div>
  </div>
</dialog>`;

export const ULC_HELP_CENTER_CSS = `
#ulc-help-center {
  box-sizing: border-box; position: fixed; inset: 0; margin: auto;
  width: min(calc(100% - 24px), 650px); max-width: none; max-height: min(90vh, 90dvh);
  padding: 0; border: 1px solid var(--border); border-radius: var(--radius, 14px);
  background: var(--card); color: var(--text); overflow: hidden;
}
#ulc-help-center[open] { display: flex; flex-direction: column; }
#ulc-help-center::backdrop { background: rgba(0,0,0,.50); }
.ulc-help-center__header { display: flex; align-items: center; justify-content: space-between;
  flex: 0 0 auto; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--border); }
.ulc-help-center__header h2 { margin: 0; font-size: 1.24rem; }
.ulc-help-center__body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain;
  padding: 14px 16px 20px; font-size: 1rem; line-height: 1.55; }
#ulc-help-center [hidden] { display: none !important; }
#ulc-help-search { box-sizing: border-box; width: 100%; min-height: 44px; margin: 5px 0 0; font: inherit; }
.ulc-help-center__note, #ulc-help-count { font-size: .85rem; color: var(--secondary); margin: 9px 0; }
#ulc-help-results { display: grid; gap: 5px; }
.ulc-help-center__topic { display: block; width: 100%; min-height: 44px; text-align: left;
  border: 1px solid var(--border); background: var(--card); color: var(--text);
  border-radius: 8px; padding: 8px 12px; font: inherit; cursor: pointer; overflow-wrap: anywhere; }
.ulc-help-center__topic strong, .ulc-help-center__topic small { display: block; }
.ulc-help-center__topic small { color: var(--secondary); font-size: .82rem; font-weight: normal; }
.ulc-help-center__topic:hover { background: var(--muted); }
.ulc-help-center__quick { margin-top: 16px; }
.ulc-help-center__quick > summary { cursor: pointer; padding: 8px 0; font-weight: 650; }
#ulc-help-article h3 { font-size: 1.22rem; margin: 12px 0 8px; overflow-wrap: anywhere; }
#ulc-help-article h4 { font-size: 1rem; margin: 16px 0 5px; }
#ulc-help-article ol, #ulc-help-article ul { padding-left: 1.4rem; margin: 6px 0; }
#ulc-help-article li { margin-bottom: 8px; }
#ulc-help-article p { margin: 8px 0; overflow-wrap: anywhere; }
#ulc-help-article .ulc-help-center__topic { margin-top: 5px; }
.ulc-help-trigger, .ulc-help-center__close {
  box-sizing: border-box; display: inline-flex; flex: 0 0 44px; width: 44px; height: 44px;
  min-width: 44px; min-height: 44px; padding: 0; align-items: center; justify-content: center;
  font: 700 1rem/1 system-ui,sans-serif; vertical-align: middle; cursor: pointer;
  border: 1px solid var(--border); background: var(--card); color: var(--accent);
  border-radius: 50%;
}
.ulc-help-trigger { margin-inline-start: 7px; }
.ulc-help-trigger:focus-visible, .ulc-help-center__close:focus-visible,
.ulc-help-center__topic:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ulc-help-anchor { display: inline; vertical-align: middle; overflow-wrap: anywhere; }
@media (max-width: 400px) {
  #ulc-help-center { width: calc(100% - 12px); max-height: 94dvh; }
  .ulc-help-center__body { padding: 12px; }
  .ulc-help-center__header { padding: 8px 12px; }
}
`;

// Intentionally isolated from application controllers. No API calls, storage,
// navigation, permission checks or mutations of application data.
export const ULC_HELP_CENTER_SCRIPT = String.raw`
(function () {
  "use strict";
  const topics = ${JSON.stringify(ULC_HELP_TOPICS)};
  const contexts = ${JSON.stringify(ULC_HELP_CONTEXTS)};
  const byId = new Map(topics.map(topic => [topic.id, topic]));
  const app = document.getElementById("app-view");
  const dialog = document.getElementById("ulc-help-center");
  const menu = document.getElementById("ulc-help-menu");
  if (!app || !dialog || !menu || typeof dialog.showModal !== "function") return;
  const body = dialog.querySelector(".ulc-help-center__body");
  const index = document.getElementById("ulc-help-index");
  const detail = document.getElementById("ulc-help-detail");
  const search = document.getElementById("ulc-help-search");
  const results = document.getElementById("ulc-help-results");
  const article = document.getElementById("ulc-help-article");
  const count = document.getElementById("ulc-help-count");
  const close = dialog.querySelector(".ulc-help-center__close");
  const back = document.getElementById("ulc-help-back");
  let opener = null;
  let indexScroll = 0;
  function node(tag, value) {
    const element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    return element;
  }
  // Existing catalog markup is limited to bold emphasis; never interpret HTML.
  function formatted(element, value) {
    String(value).split("**").forEach((part, i) => {
      element.append(i % 2 ? node("strong", part) : document.createTextNode(part));
    });
    return element;
  }
  function topicTitle(topic) {
    const parent = byId.get(topic.id.split(".")[0]);
    return topic.id.endsWith(".contents") && parent ? parent.title.split(" – ")[0] + " – " + topic.title : topic.title;
  }
  function topicButton(topic, showPurpose) {
    const button = node("button");
    button.type = "button";
    button.className = "ulc-help-center__topic";
    button.append(node("strong", topicTitle(topic)));
    if (showPurpose) button.append(node("small", topic.purpose));
    button.addEventListener("click", () => {
      if (!index.hidden) indexScroll = body.scrollTop;
      showTopic(topic.id);
    });
    return button;
  }
  function normalized(value) {
    return String(value).toLocaleLowerCase("de-AT").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
  }
  function renderIndex() {
    const terms = normalized(search.value).trim().split(/\s+/).filter(Boolean);
    const matches = topics.filter(topic => {
      const corpus = normalized([topicTitle(topic), topic.purpose, ...topic.steps, ...(topic.notes || []), topic.example || ""].join(" "));
      return terms.every(term => corpus.includes(term));
    });
    results.replaceChildren(...matches.map(topic => topicButton(topic, true)));
    count.textContent = matches.length ? matches.length + " Hilfethemen" : "Keine passenden Hilfethemen gefunden.";
  }
  function showIndex(focusSearch) {
    index.hidden = false;
    detail.hidden = true;
    renderIndex();
    body.scrollTop = indexScroll;
    if (focusSearch) search.focus({ preventScroll: true });
  }
  function showTopic(id) {
    const topic = byId.get(id);
    if (!topic) { showIndex(true); return; }
    index.hidden = true;
    detail.hidden = false;
    const heading = node("h3", topicTitle(topic));
    heading.tabIndex = -1;
    article.replaceChildren(heading, formatted(node("p"), topic.purpose), node("h4", "So geht’s"));
    const steps = node("ol");
    topic.steps.forEach(step => steps.append(formatted(node("li"), step)));
    article.append(steps);
    if (topic.notes && topic.notes.length) {
      const notes = node("ul");
      topic.notes.forEach(note => notes.append(formatted(node("li"), note)));
      article.append(node("h4", "Hinweise"), notes);
    }
    if (topic.example) article.append(node("h4", "Beispiel"), formatted(node("p"), topic.example));
    const related = (topic.related || []).map(id => byId.get(id)).filter(Boolean);
    if (related.length) article.append(node("h4", "Verwandte Hilfen"), ...related.map(topic => topicButton(topic, false)));
    body.scrollTop = 0;
    if (dialog.open) heading.focus({ preventScroll: true });
  }
  function openHelp(trigger, topic) {
    if (app.hidden || dialog.open || trigger.closest("[hidden]")) return;
    opener = trigger;
    search.value = "";
    indexScroll = 0;
    if (topic) showTopic(topic); else showIndex(false);
    dialog.showModal();
    if (topic) article.querySelector("h3")?.focus({ preventScroll: true });
    else search.focus({ preventScroll: true });
  }
  function hideHelp() { if (dialog.open) dialog.close(); }
  menu.addEventListener("click", event => { event.stopPropagation(); openHelp(menu); });
  close.addEventListener("click", hideHelp);
  back.addEventListener("click", () => showIndex(true));
  search.addEventListener("input", renderIndex);
  // Prevent existing document click/escape handlers from closing the underlying
  // menu, editor or dialog while help is the active modal.
  dialog.addEventListener("click", event => event.stopPropagation());
  dialog.addEventListener("cancel", event => { event.preventDefault(); hideHelp(); });
  document.addEventListener("keydown", event => {
    if (!dialog.open || event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    hideHelp();
  }, true);
  dialog.addEventListener("close", () => {
    // A close event can be queued after a rapid re-open.
    if (dialog.open) return;
    const restore = opener;
    opener = null;
    search.value = "";
    article.replaceChildren();
    results.replaceChildren();
    dialog.querySelectorAll("details[open]").forEach(entry => { entry.open = false; });
    if (!app.hidden && restore && restore.isConnected && !restore.closest("[hidden]")) restore.focus({ preventScroll: true });
  });
  const installed = new WeakMap();
  function install(root, matchingContexts) {
    matchingContexts.forEach(context => {
      root.querySelectorAll(context.anchor).forEach(anchor => {
        if (installed.has(anchor) || anchor.closest("#ulc-help-center")) return;
        const button = node("button", "?");
        button.className = "ulc-help-trigger";
        button.type = "button";
        button.title = "Hilfe zum aktuellen Bereich";
        button.setAttribute("aria-label", button.title);
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-controls", "ulc-help-center");
        anchor.classList.add("ulc-help-anchor");
        anchor.insertAdjacentElement("afterend", button);
        installed.set(anchor, button);
        button.addEventListener("click", event => {
          event.stopPropagation();
          let topic = context.topic;
          if (context.tabs) {
            const scope = anchor.closest("[data-app-section]") || app;
            const active = scope.querySelector(context.tabs.selector);
            if (active) topic = context.tabs.topics[active.getAttribute(context.tabs.attribute)] || topic;
          }
          openHelp(button, topic);
        });
      });
    });
  }
  install(app, contexts);
  // Registration matrix is rebuilt from the existing controller. Observe only
  // its list host; static modules do not need a global subtree observer.
  const registration = document.getElementById("registration-list");
  if (registration) {
    const matrix = contexts.filter(context => context.anchor.startsWith("dialog.compact-overlay"));
    new MutationObserver(() => install(registration, matrix)).observe(registration, { childList: true, subtree: true });
  }
  new MutationObserver(() => { if (app.hidden) hideHelp(); }).observe(app, { attributes: true, attributeFilter: ["hidden"] });
})();
`;
