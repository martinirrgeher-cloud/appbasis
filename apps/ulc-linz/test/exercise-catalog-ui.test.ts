import { spawnSync } from "node:child_process";
import { runInNewContext } from "node:vm";
import { ULC_EXERCISE_CATALOG_CSS, ULC_EXERCISE_CATALOG_HTML, ULC_EXERCISE_CATALOG_SCRIPT } from "../worker/exercise-catalog-ui";
import { ULC_EXERCISE_CATALOG_EXCHANGE_VERSION } from "../worker/exercise-catalog-exchange";

import { describe, expect, it } from "vitest";

import {
  ULC_LINZ_APP_CSS,
  ULC_LINZ_APP_HTML,
  ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";

describe("ULC E6C exercise catalog UI", () => {
  it("uses shared catalog overview validation for login and post-import refresh", () => {
    const script = ULC_EXERCISE_CATALOG_SCRIPT;
    expect(script.split("function applyExerciseCatalogOverviewPayload(payload)")).toHaveLength(2);
    expect(script.split("applyExerciseCatalogOverviewPayload(payload);")).toHaveLength(3);
    const overview = script.split("function applyExerciseCatalogOverviewPayload(payload) {")[1]
      ?.split("async function bootstrapExerciseCatalog()")[0];
    expect(overview).toContain('throw new Error("INVALID_EXERCISE_CATALOG_CONTRACT")');
    expect(overview).toContain('throw new Error("INVALID_EXERCISE_VOCABULARY")');
    expect(script).toContain("vocabulary.every(isExerciseCatalogOption)");
    expect(script).toContain("exerciseCatalogVocabulary=management?vocabulary.slice():[];");
  });

  it("AP19.2 keeps catalog readiness at login but builds rows on first entry", async () => {
    const script = ULC_EXERCISE_CATALOG_SCRIPT;
    const source = (start: string, end: string) => {
      const first=script.indexOf(start), last=script.indexOf(end,first+start.length);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(last).toBeGreaterThan(first);
      return script.slice(first,last);
    };
    const calls: string[] = [];
    let resolveRequest!: (payload: unknown)=>void;
    const api = runInNewContext([
      'let exerciseCatalogSessionGeneration=0, exerciseCatalogReady=false, exerciseCatalogCanEdit=false, exerciseCatalogItems=[], exerciseCatalogGroups=[], exerciseCatalogSelectedId=null, exerciseCatalogBusy=false;',
      'function applyExerciseCatalogOverviewPayload(payload){exerciseCatalogReady=true;exerciseCatalogCanEdit=true;exerciseCatalogItems=payload.items;calls.push("dependency-ready");}',
      source('async function bootstrapExerciseCatalog()', 'function initializeExerciseCatalogFilters()'),
      source('function prepareExerciseCatalogView()', 'function exerciseCatalogFilteredItems()'),
      '({bootstrap:bootstrapExerciseCatalog,open:prepareExerciseCatalogView,logout(){exerciseCatalogSessionGeneration++;exerciseCatalogReady=false;exerciseCatalogItems=[];},ready(){return exerciseCatalogReady;}})',
    ].join("\n"),{
      elements: {}, calls, closeExerciseCatalogEditor(){}, closeExerciseCatalogImportPreview(){},
      setExerciseCatalogFilterOpen(){}, showMessage(){}, refreshAppAvailability(){},
      initializeExerciseCatalogFilters:()=>calls.push("filters"), renderExerciseCatalogList:()=>calls.push("rows"),
      requestJson:(path:string)=>{expect(path).toBe("/api/modules/exercise-catalog");return new Promise(resolve=>{resolveRequest=resolve;});},
    });
    const pending=api.bootstrap();
    api.open();
    expect(calls).toEqual([]);
    resolveRequest({items:[{id:"exercise-1"}]});
    await pending;
    expect(api.ready()).toBe(true);
    expect(calls).toEqual(["dependency-ready","filters"]);
    api.open();
    expect(calls).toEqual(["dependency-ready","filters","rows"]);
    calls.length=0;
    const stale=api.bootstrap();
    api.logout();
    resolveRequest({items:[{id:"exercise-2"}]});
    await stale;
    api.open();
    expect(api.ready()).toBe(false);
    expect(calls).toEqual([]);
  });

  it("AP19.2 builds list rows off-DOM and commits once, preserving group labels and empty counts", () => {
    const script = ULC_EXERCISE_CATALOG_SCRIPT;
    const start=script.indexOf("function renderExerciseCatalogList()"), end=script.indexOf("async function openExerciseCatalogItem",start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    type Node = { className:string; textContent:string; dataset:Record<string,string>; children:Node[]; append(...nodes:Node[]):void; setAttribute():void };
    function node():Node {
      return {className:"",textContent:"",dataset:{},children:[],append(...nodes){this.children.push(...nodes);},setAttribute(){}};
    }
    let replacements:Node[][]=[];
    let items = [{id:"exercise-1",name:"Sprint",categoryKey:"sprint",isActive:true,isFavorite:false,groupIds:["g1","g2","unknown"],equipment:[],parameters:[],similarExerciseIds:[],videoUrls:[]}];
    const count={textContent:""};
    const render=runInNewContext([
      'const exerciseCatalogItems=allItems, exerciseCatalogGroups=[{id:"g1",name:"Lang",shortName:"Kurz"},{id:"g2",name:"Gruppe",shortName:null}], exerciseCatalogCanEdit=true, EXERCISE_DIFFICULTIES=[];',
      script.slice(start,end), 'renderExerciseCatalogList',
    ].join("\n"),{
      allItems:items, elements:{exerciseCatalogCount:count,exerciseCatalogList:{replaceChildren(...nodes:Node[]){replacements.push(nodes);}}},
      document:{createElement:node,createDocumentFragment:node},
      updateExerciseCatalogFilterBadge(){}, exerciseCatalogFilteredItems:()=>items,
      categoryLabel:(key:string)=>key,
    });
    render();
    expect(replacements).toHaveLength(1);
    expect(replacements[0]?.[0]?.children[0]?.children[0]?.children[2]?.textContent).toBe("Kurz, Gruppe");
    expect(count.textContent).toBe("1 / 1");
    items=[];
    render();
    expect(replacements).toHaveLength(2);
    expect(replacements[1]?.[0]?.textContent).toBe("Keine Übungen entsprechen den aktuellen Filtern.");
    expect(count.textContent).toBe("0 / 1");
  });

  it("AP19 loads supplemental detail data only on tab entry and discards stale reads", async () => {
    const script = ULC_EXERCISE_CATALOG_SCRIPT;
    const source = (start: string, end: string) => {
      const first = script.indexOf(start);
      const last = script.indexOf(end, first + start.length);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(last).toBeGreaterThan(first);
      return script.slice(first, last);
    };
    const populate = source("function populateExerciseCatalogEditor(", "function closeExerciseCatalogEditor(");
    expect(populate).toContain("invalidateExerciseCatalogDetailReads();");
    expect(populate).toContain('setExerciseCatalogEditorTab("basis");');
    expect(populate).not.toContain("loadExerciseCatalogUsage(");
    expect(populate).not.toContain("loadExerciseCatalogPrivateMedia(");
    expect(source("function closeExerciseCatalogEditor(", "function resetExerciseCatalogSessionState("))
      .toContain("invalidateExerciseCatalogDetailReads();");

    type Pending = { path: string; resolve(value: unknown): void; reject(error: Error): void };
    const requests: Pending[] = [];
    const renderedMedia: unknown[] = [];
    const elements = {
      exerciseCatalogEditor: { hidden: true },
      exerciseCatalogUsageSummary: { textContent: "" },
      exerciseCatalogUsageList: { replaceChildren() {} },
      exerciseCatalogMediaHint: { textContent: "" },
      exerciseCatalogMediaList: { replaceChildren() { renderedMedia.length = 0; } },
      exerciseCatalogMediaUpload: { hidden: true },
    };
    const api = runInNewContext(
      [
        'let exerciseCatalogEditorTab="basis", exerciseCatalogUsageRead=0, exerciseCatalogMediaRead=0;',
        'let exerciseCatalogSessionGeneration=0, exerciseCatalogSelectedId=null, exerciseCatalogEditorReviewMode=false;',
        'let exerciseCatalogCanEdit=true; const exerciseCatalogFeatures={usageHistory:true};',
        source("function setExerciseCatalogEditorTab(", "function bindExerciseCatalogSwipe("),
        source("function resetExerciseCatalogUsagePanel(", "async function recordExerciseCatalogUsage("),
        source("function resetExerciseCatalogMediaPanel(", "function renderExerciseCatalogPrivateMedia("),
        '({tab:setExerciseCatalogEditorTab, open(id, review=false){invalidateExerciseCatalogDetailReads();exerciseCatalogSelectedId=id;exerciseCatalogEditorReviewMode=review;elements.exerciseCatalogEditor.hidden=false;setExerciseCatalogEditorTab("basis");}, close(){invalidateExerciseCatalogDetailReads();exerciseCatalogSelectedId=null;elements.exerciseCatalogEditor.hidden=true;}, logout(){exerciseCatalogSessionGeneration++;this.close();}, readOnly(){exerciseCatalogCanEdit=false;}})',
      ].join("\n"),
      {
        elements,
        document: { querySelectorAll: () => [], querySelector: () => null },
        requestJson: (path: string) => new Promise<unknown>((resolve, reject) => requests.push({ path, resolve, reject })),
        renderExerciseCatalogPrivateMedia: (_id: string, media: unknown[]) => renderedMedia.push(...media),
      },
    ) as { tab(tab: string): void; open(id: string | null, review?: boolean): void; close(): void; logout(): void; readOnly(): void };
    const settled = () => new Promise<void>((resolve) => setImmediate(resolve));
    const usage = "/api/modules/exercise-catalog/e1/usage";
    const media = "/api/modules/exercise-catalog/e1/private-media";
    api.open("e1");
    api.tab("instructions");
    api.tab("parameters");
    expect(requests).toHaveLength(0); // detail-only: two GETs eliminated
    api.tab("usage");
    api.tab("usage");
    expect(requests.map((request) => request.path)).toEqual([usage]);
    requests[0]!.resolve({ summary: { usageCount: 2 }, events: [] });
    await settled();
    expect(elements.exerciseCatalogUsageSummary.textContent).toContain("2 Verwendung(en)");
    api.tab("media");
    expect(requests.map((request) => request.path)).toEqual([usage, media]);
    expect(elements.exerciseCatalogMediaUpload.hidden).toBe(true);
    api.tab("basis");
    api.tab("media"); // refresh, not a stale cache
    expect(requests).toHaveLength(3);
    requests[2]!.resolve({ available: true, media: ["latest"] });
    await settled();
    requests[1]!.reject(new Error("old error"));
    await settled();
    expect(renderedMedia).toEqual(["latest"]);
    expect(elements.exerciseCatalogMediaUpload.hidden).toBe(false);
    expect(elements.exerciseCatalogMediaHint.textContent).toContain("berechtigte Benutzer");

    api.tab("usage");
    api.close();
    api.open("e1"); // same ID, distinct editor lifetime
    api.tab("usage");
    requests[4]!.resolve({ summary: { usageCount: 5 }, events: [] });
    await settled();
    requests[3]!.resolve({ summary: { usageCount: 99 }, events: [] });
    await settled();
    expect(elements.exerciseCatalogUsageSummary.textContent).toContain("5 Verwendung(en)");
    api.tab("media");
    api.logout();
    api.open("e1");
    requests[5]!.resolve({ available: true, media: ["previous session"] });
    await settled();
    expect(renderedMedia).toEqual([]);
    expect(elements.exerciseCatalogMediaUpload.hidden).toBe(true);
    api.open(null); // new / clone
    api.tab("usage");
    api.tab("media");
    api.open("e1", true); // import review
    api.tab("usage");
    api.tab("media");
    expect(requests).toHaveLength(6);

    api.open("e1");
    api.readOnly();
    api.tab("media");
    requests[6]!.resolve({ available: true, media: ["read only"] });
    await settled();
    expect(renderedMedia).toEqual(["read only"]);
    expect(elements.exerciseCatalogMediaUpload.hidden).toBe(true);
    api.tab("basis");
    api.tab("media");
    requests[7]!.reject(new Error("not available"));
    await settled();
    expect(renderedMedia).toEqual([]);
    expect(elements.exerciseCatalogMediaUpload.hidden).toBe(true);
    expect(elements.exerciseCatalogMediaHint.textContent).toContain("konnten nicht geladen werden");
  });

  it("B40 submits only currently visible filtered exercise IDs for export", () => {
    const script = ULC_EXERCISE_CATALOG_SCRIPT;
    expect(script).toContain(
      "const itemIds = exerciseCatalogFilteredItems().map((item) => item.id);",
    );
    expect(script).toContain('method: filtered ? "POST" : "GET"');
    expect(script).toContain("JSON.stringify({ itemIds })");
    expect(script).toContain("Gefilterter Übungskatalog wurde exportiert.");
    expect(script).toContain("function exerciseCatalogFilteredItems()");
    expect(script).toContain('const status = elements.exerciseCatalogStatusFilter?.value || "active";');
    // Keep an unfiltered GET for the import template, without sending item IDs.
    expect(script).toContain('"/api/modules/exercise-catalog/template.xlsx"');
    expect(script).toContain("async function downloadExerciseCatalogWorkbook(path, filename, successMessage, itemIds = null)");
  });

  it("shares import summary cards and blob lifecycle while preserving formats", () => {
    const script = ULC_EXERCISE_CATALOG_SCRIPT;
    expect(script.split("function renderExerciseCatalogImportSummaryCards(entries)")).toHaveLength(2);
    expect(script.split("renderExerciseCatalogImportSummaryCards([")).toHaveLength(3);
    expect(script).toContain('["Warnungen", preview.summary.warnings]');
    expect(script).toContain('["Fehler", result.summary.failed]');
    expect(script.split("function downloadExerciseCatalogBlob(blob, filename)")).toHaveLength(2);
    expect(script.split("downloadExerciseCatalogBlob(")).toHaveLength(4);
    expect(script).toContain("URL.revokeObjectURL(href)");
    expect(script).toContain("const blob = await response.blob();");
  });

  it("preserves an explicitly blank stored parameter unit on ordinary edit", () => {
    // T54 signed behavior: an empty saved unit must not silently revert
    // to the catalog default during an unrelated exercise edit.
    expect(ULC_EXERCISE_CATALOG_SCRIPT).toContain("unit: previous.unit,");
    expect(ULC_EXERCISE_CATALOG_SCRIPT).not.toContain("unit: previous.unit || meta.unit,");
  });


  it("keeps catalog actions compact and accessible on phones", () => {
    expect(ULC_LINZ_APP_CSS).toContain(
      ".exercise-catalog-hero-actions .button {",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      "grid-template-columns: minmax(0, 1fr);",
    );
    expect(ULC_LINZ_APP_CSS).toContain(
      "min-height: var(--touch);",
    );
  });

  it("keeps all editor tabs swipeable and footer actions reachable on phones", () => {
    expect(ULC_EXERCISE_CATALOG_CSS).toContain(".exercise-catalog-editor-tabs {\n    display: flex;\n    overflow-x: auto;");
    expect(ULC_EXERCISE_CATALOG_CSS).toContain("scroll-snap-align: start;");
    expect(ULC_EXERCISE_CATALOG_CSS).toContain(".exercise-catalog-form-actions > .button { min-width: 0; flex: 1 1 112px; }");
    expect(ULC_EXERCISE_CATALOG_HTML).toContain('id="exercise-catalog-save" type="submit"');
    expect(ULC_EXERCISE_CATALOG_HTML).toContain('id="exercise-catalog-close"');
  });

  it("ships a compact catalog page with overlay filters and a separated tabbed editor", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-nav-view="exercise-catalog" data-nav-priority="5" hidden disabled',
    );
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-app-section="exercise-catalog"',
    );
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-search"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-filter-toggle"');
    expect(ULC_LINZ_APP_HTML).toContain(
      'id="exercise-catalog-filter-sheet" role="dialog" aria-modal="true"',
    );
    expect(ULC_LINZ_APP_HTML).toContain(
      'id="exercise-catalog-editor" hidden',
    );
    expect(ULC_LINZ_APP_HTML).toContain(
      'class="exercise-catalog-editor-dialog" role="dialog" aria-modal="true"',
    );
    for (const tab of ["basis", "instructions", "groups", "parameters"]) {
      expect(ULC_LINZ_APP_HTML).toContain(
        'data-exercise-catalog-tab="' + tab + '"',
      );
      expect(ULC_LINZ_APP_HTML).toContain(
        'data-exercise-catalog-panel="' + tab + '"',
      );
    }
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-parameters"');
    expect(ULC_LINZ_APP_CSS).toContain(".exercise-catalog-filter-sheet");
    expect(ULC_LINZ_APP_CSS).toContain(".exercise-catalog-editor-backdrop");
    expect(ULC_LINZ_APP_CSS).toContain("position: sticky;");
    expect(ULC_LINZ_APP_SCRIPT).toContain("setExerciseCatalogFilterOpen");
    expect(ULC_LINZ_APP_SCRIPT).toContain("setExerciseCatalogEditorTab");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'window.confirm("Ungespeicherte Änderungen verwerfen?")',
    );
  });

  it("offers read-only XLSX export and import-template actions", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-template"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-export"');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/exercise-catalog/template.xlsx"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/exercise-catalog/export.xlsx"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("downloadExerciseCatalogWorkbook");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("organizationId:");
  });

  it("offers E6F2 XLSX preview and row review in the existing editor", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-import-open"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-import-file"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-import-preview" hidden');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-import-review" hidden');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/exercise-catalog/import-preview"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "EXERCISE_CATALOG_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("value.applyAvailable !== false");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "populateExerciseCatalogEditor(row.draft, {",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("exerciseCatalogEditorReviewMode");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("organizationId:");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("actorPrincipalId");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("innerHTML");
  });

  it("adds E6F3 controlled apply, stale-preview protection and CSV result protocol", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-import-apply"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-import-log"');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/exercise-catalog/import-apply"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"x-appbasis-import-preview-token": exerciseCatalogImportPreviewToken',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("window.confirm(");
    expect(ULC_LINZ_APP_SCRIPT).toContain("STALE_IMPORT_PREVIEW");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"appbasis.exercise-catalog.import-result/v1"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"ulc-uebungskatalog-importprotokoll-"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("new Blob(");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("organizationId:");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("actorPrincipalId");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("innerHTML");
  });

  it("uses only the protected server-owned catalog API without client scope", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'requestJson("/api/modules/exercise-catalog")',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/exercise-catalog/" + encodeURIComponent(id)',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/update"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/deactivate"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/favorite"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("payload?.access?.edit");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("organizationId:");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("actorPrincipalId");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("innerHTML");
  });

  it("keeps archive, favorites and canonical planning parameters in the mobile client", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'status === "archived" && item.isActive !== false',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'item.isFavorite ? "DELETE" : "PUT"',
    );
    for (const key of [
      "sets",
      "repetitions",
      "distance_m",
      "weight_kg",
      "duration_s",
      "target_time_s",
      "intensity_percent",
      "rest_s",
      "series_rest_s",
      "approach_distance_m",
      "flying_distance_m",
      "contacts",
      "resistance_kg",
      "height_cm",
      "tempo_text",
      "surface_text",
      "start_position_text",
      "note_text",
    ]) {
      expect(ULC_LINZ_APP_SCRIPT).toContain('key: "' + key + '"');
    }
  });

  it("creates a new exercise draft from an existing exercise without cloning personal or runtime history", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-clone"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("function cloneExerciseCatalogItem()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("function exerciseCatalogCloneName(name)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("exerciseCatalogCloneSourceId");
    expect(ULC_LINZ_APP_SCRIPT).toContain("{ cloneSourceId: sourceId }");
    expect(ULC_LINZ_APP_SCRIPT).toContain("isFavorite: false");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "exerciseCatalogSelectedId || exerciseCatalogCloneSourceId",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"Übung aus Vorlage anlegen"',
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("organizationId:");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("actorPrincipalId");
  });

  it("restores archived exercises directly from the list and editor with permission checks", () => {
    expect(ULC_EXERCISE_CATALOG_HTML).toContain('id="exercise-catalog-reactivate"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('restore.dataset.exerciseCatalogRestore = item.id;');
    expect(ULC_LINZ_APP_SCRIPT).toContain('if (!item.isActive && exerciseCatalogCanEdit)');
    expect(ULC_LINZ_APP_SCRIPT).toContain('void reactivateExerciseCatalogItem(restore.dataset.exerciseCatalogRestore || "")');
    expect(ULC_LINZ_APP_SCRIPT).toContain('exerciseCatalogSelectedSnapshot = !review && !cloneMode && item.id ? item : null;');
    expect(ULC_LINZ_APP_SCRIPT).toContain('const selectedDetail = exerciseCatalogSelectedId === id');
    expect(ULC_LINZ_APP_SCRIPT).toContain('exerciseCatalogEditorReviewMode ||');
    expect(ULC_LINZ_APP_SCRIPT).toContain('!exerciseCatalogCanEdit ||');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/api/modules/exercise-catalog/" + encodeURIComponent(id) + "/reactivate"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('if (generation !== exerciseCatalogSessionGeneration) return;');
    expect(ULC_LINZ_APP_SCRIPT).toContain('Übung wurde wieder aktiviert.');
    expect(ULC_LINZ_APP_CSS).toContain('.exercise-catalog-restore {');
  });

  it("acknowledges committed mutations without a second refresh request", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "reconcileExerciseCatalogItem(payload.item);",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "closeExerciseCatalogEditor(true);",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "archiveExerciseCatalogItemLocally(deactivatedId);",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "Übung wurde gespeichert. Die Ansicht konnte nicht automatisch aktualisiert werden.",
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("reloadExerciseCatalog");
  });

  it("exposes the E6H parity controls without moving authorization scope into the client", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      'accept=".xlsx,.xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/xml,text/xml,application/vnd.ms-excel"',
    );
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-difficulty-filter"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-difficulty"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-video-urls"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-similar"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-usage-add"');
    expect(ULC_LINZ_APP_HTML).toContain('id="exercise-catalog-media-upload"');
    for (const tab of ["similar", "usage", "media"]) {
      expect(ULC_LINZ_APP_HTML).toContain(
        'data-exercise-catalog-tab="' + tab + '"',
      );
      expect(ULC_LINZ_APP_HTML).toContain(
        'data-exercise-catalog-panel="' + tab + '"',
      );
    }
    for (const capability of [
      "difficulty",
      "similarExercises",
      "duplicateWarnings",
      "usageHistory",
      "multipleExternalVideos",
      "privateVideoUpload",
    ]) {
      expect(ULC_LINZ_APP_SCRIPT).toContain(capability + ": false");
    }
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/exercise-catalog/duplicates"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/usage"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('"/private-media"');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "Das private Video darf höchstens 100 MB groß sein.",
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("organizationId:");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("actorPrincipalId");
  });

  it("parses the delivered browser script as an ES module", () => {
    const result = spawnSync(
      process.execPath,
      ["--check", "--input-type=module"],
      {
        input: ULC_LINZ_APP_SCRIPT,
        encoding: "utf8",
      },
    );

    expect(result.status, result.stderr).toBe(0);
  });
  it("invalidates catalog data and background detail loads across account switches", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "let exerciseCatalogSessionGeneration = 0;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "exerciseCatalogSessionGeneration += 1;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "generation !== exerciseCatalogSessionGeneration",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("exerciseCatalogItems = [];");
    expect(ULC_LINZ_APP_SCRIPT).toContain("exerciseCatalogGroups = [];");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "resetExerciseCatalogSessionState",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const generation = exerciseCatalogSessionGeneration;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (generation !== exerciseCatalogSessionGeneration) return;",
    );
  });


  it("B38 accepts the current backend v3 import preview but rejects v2 and malformed rows", () => {
    const script = ULC_EXERCISE_CATALOG_SCRIPT;
    const start = script.indexOf("function isExerciseCatalogImportIssue(");
    const end = script.indexOf("function isExerciseCatalogImportResult(", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);

    const sandbox: {
      validators?: { preview(value: unknown): boolean; apply(value: unknown): boolean };
    } = {};
    runInNewContext(
      script.slice(start, end) +
        "\nthis.validators={preview:isExerciseCatalogImportPreview,apply:isExerciseCatalogImportApplyEnvelope};",
      sandbox,
    );
    expect(sandbox.validators).toBeDefined();
    const validators = sandbox.validators!;

    expect(ULC_EXERCISE_CATALOG_EXCHANGE_VERSION).toBe("appbasis.exercise-catalog.exchange/v3");
    const row = {
      rowNumber: 2,
      recordKey: "excel-zeile-2",
      sourceId: null,
      matchedExerciseId: null,
      action: "create",
      reason: "new",
      draft: {
        id: "",
        name: "Testübung",
        categoryKey: "test",
        equipment: [],
        videoUrls: [],
        groupIds: [],
        similarExerciseIds: [],
        parameters: [],
        isActive: true,
      },
      issues: [],
    };
    const preview = {
      contractVersion: ULC_EXERCISE_CATALOG_EXCHANGE_VERSION,
      applyAvailable: false,
      summary: {rows: 1, create: 1, update: 0, skip: 0, errors: 0, warnings: 0},
      issues: [],
      rows: [row],
    };
    expect(validators.preview(preview)).toBe(true);
    expect(validators.preview({...preview, contractVersion: "appbasis.exercise-catalog.exchange/v2"})).toBe(false);
    expect(validators.preview({...preview, rows: [{...row, draft: {...row.draft, equipment: "invalid"}}]})).toBe(false);
    expect(validators.preview({...preview, applyAvailable: true})).toBe(false);
    expect(validators.apply({available: true, previewToken: "e6f3-v1." + "a".repeat(64)})).toBe(true);
    expect(validators.apply({available: true, previewToken: "invalid"})).toBe(false);
  });

});
