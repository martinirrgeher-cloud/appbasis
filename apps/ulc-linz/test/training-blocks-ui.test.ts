import { describe, expect, it } from "vitest";

import {
  ULC_TRAINING_BLOCKS_CSS,
  ULC_TRAINING_BLOCKS_HTML,
  ULC_TRAINING_BLOCKS_SCRIPT,
} from "../worker/training-blocks-ui";

describe("ULC training block planning-aligned UI", () => {
  it("does not offer categories from unrelated historical blocks", () => {
    // T54 signed contract: only this opened block may retain its previous
    // custom category; inactive/deleted values from other blocks stay hidden.
    const script = ULC_TRAINING_BLOCKS_SCRIPT;
    const start = script.indexOf("const existing = [...new Set([");
    const end = script.indexOf("existing.sort(", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const options = script.slice(start, end);
    expect(options).toContain("current,");
    expect(options).not.toContain("...trainingBlocks.map((block) => block.revision.category?.trim()),");
  });


  it("filters by independent, persisted block category and preserves the group filter", () => {
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('id="training-block-category-filter"');
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('id="training-block-audience-filter"');
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('id="training-block-category"');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('category: trainingBlockDraft.category || null');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('block.revision.category !== category');
  });

  it("reuses exercise categories in a dropdown while retaining historical category values", () => {
    expect(ULC_TRAINING_BLOCKS_HTML).toContain(
      '<select id="training-block-category"><option value="">Ohne Kategorie</option></select>',
    );
    expect(ULC_TRAINING_BLOCKS_HTML).not.toContain("training-block-category-suggestions");
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain("renderTrainingBlockCategoryEditor();");
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain("for (const category of categories)");
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain("option.value = category.key;");
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('trainingBlockCategoryLabel(name) + " (bisherige Kategorie)"');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain("trainingBlockCategoryLabel(block.revision.category)");
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      'control === trainingBlockElements.category ? "change" : "input"',
    );
  });

  it("resolves managed category IDs to current labels in block filters and editor", () => {
    const script = ULC_TRAINING_BLOCKS_SCRIPT;
    const start = script.indexOf("function trainingBlockAvailableCategories() {");
    const end = script.indexOf("\nfunction renderTrainingBlockCategoryEditor()", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const getCategories = new Function(
      "exerciseCatalogOptionManagementEnabled", "exerciseCatalogVocabulary",
      "EXERCISE_CATEGORIES", "trainingBlockScopedCatalog",
      script.slice(start, end) + "\nreturn trainingBlockAvailableCategories();",
    );
    const managedKey = "x_a01bf435512646558a68ea01d83ddb88";
    const vocabulary = [
      {kind:"category", key: managedKey, label:"Drills", isActive:true},
      {kind:"category", key:"x_archived", label:"Archiv", isActive:false},
      {kind:"material", key:"x_material", label:"Bänder", isActive:true},
    ];
    expect(getCategories(() => true, vocabulary, [], null)).toEqual([vocabulary[0]]);
    expect(getCategories(() => false, vocabulary, [{key:"warmup",label:"Aufwärmen"}], null))
      .toEqual([{key:"warmup",label:"Aufwärmen"}]);
    expect(script).toContain('option.textContent = trainingBlockCategoryLabel(name);');
    expect(script).toContain('trainingBlockCategoryLabel(name) + " (bisherige Kategorie)"');
    expect(script).toContain("if (trainingBlocksReady) renderTrainingBlocks();");
    expect(script).toContain('trainingBlockElements.category?.value !== "__new__"');

    // Execute the actual filter renderer with minimal DOM stubs. The stable
    // stored key must remain selected; only visible labels are translated.
    const filterStart = script.indexOf("function renderTrainingBlockCategoryFilter() {");
    const filterEnd = script.indexOf("\nfunction resetTrainingBlockFilters()", filterStart);
    expect(filterStart).toBeGreaterThanOrEqual(0);
    expect(filterEnd).toBeGreaterThan(filterStart);
    const select = {
      value: managedKey,
      options: [] as Array<{value:string;textContent:string}>,
      replaceChildren() { this.options = []; },
      append(option: {value:string;textContent:string}) { this.options.push(option); },
    };
    const makeRenderer = new Function(
      "trainingBlockElements", "trainingBlockAvailableCategories",
      "trainingBlocks", "trainingBlockCategoryLabel", "document",
      script.slice(filterStart, filterEnd) + "\nreturn renderTrainingBlockCategoryFilter;",
    );
    const render = makeRenderer(
      {categoryFilter:select}, () => [vocabulary[0]],
      [{revision:{category:managedKey}},{revision:{category:"x_archived"}}],
      (value:string) => value === managedKey ? "Drills" : value === "x_archived" ? "Archiv" : value,
      {createElement:() => ({value:"",textContent:""})},
    ) as () => void;
    render();
    expect(select.value).toBe(managedKey);
    expect(select.options.find(o => o.value === managedKey)?.textContent).toBe("Drills");
    expect(select.options.find(o => o.value === "x_archived")?.textContent).toBe("Archiv");
    expect(select.options.some(o => o.textContent === managedKey)).toBe(false);
  });

  it("creates a custom block category without altering group filters or existing keys", () => {
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('id="training-block-custom-category"');
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('maxlength="80" placeholder="z. B. Drills"');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('create.value = "__new__"');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('＋ Neue Kategorie anlegen');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('setTrainingBlockCustomCategoryOpen(control.value === "__new__")');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('trainingBlockElements.customCategory?.addEventListener("input"');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('trainingBlockElements.category?.value === "__new__"');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('trainingBlockDraft.category || null');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('block.revision.category !== category');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('trainingBlockElements.audienceFilter?.addEventListener("change", renderTrainingBlocks)');
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain('trainingBlockElements.categoryFilter?.addEventListener("change", renderTrainingBlocks)');
  });

  it("attaches only one search input listener per block view", () => {
    const occurrence = 'trainingBlockElements.search?.addEventListener("input", renderTrainingBlocks);';
    expect(ULC_TRAINING_BLOCKS_SCRIPT.split(occurrence)).toHaveLength(2);
  });

  it("offers compact prescription editing for every catalog exercise", () => {
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      'trainingBlockParameterValueByKey(draft, item, "sets")',
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      'trainingBlockParameterValueByKey(draft, item, "repetitions")',
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      '{ key: "sets", label: "Sätze" }',
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      '{ key: "repetitions", label: "Wdh." }',
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      'noteLabel.textContent = "Kommentar"',
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "trainingBlockExerciseCompactSummary",
    );
    expect(ULC_TRAINING_BLOCKS_CSS).toContain(
      ".training-block-exercise__editor",
    );
    expect(ULC_TRAINING_BLOCKS_CSS).toContain(
      ".training-block-parameters--prescription",
    );
  });

  it("keeps editor headings readable and mobile filters within the viewport", () => {
    expect(ULC_TRAINING_BLOCKS_CSS).toContain(
      ".training-block-header > div:first-child { min-width: 0; }",
    );
    expect(ULC_TRAINING_BLOCKS_CSS).toContain(
      "grid-template-columns: repeat(2, minmax(0, 1fr));",
    );
  });

  it("provides reachable compact block and info overlay close controls", () => {
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('aria-label="Trainingsblock schließen"');
    expect(ULC_TRAINING_BLOCKS_HTML).toContain('aria-label="Übungsdetails schließen"');
    expect(ULC_TRAINING_BLOCKS_CSS).toContain("#training-block-close,\n  #training-block-info-close {");
    expect(ULC_TRAINING_BLOCKS_CSS).toContain("padding-bottom: max(10px, env(safe-area-inset-bottom));");
  });

  it("reuses a fresh login overview only on the first opening, and refreshes stale or revisited views", () => {
    const script = ULC_TRAINING_BLOCKS_SCRIPT;
    const start = script.indexOf("function prepareTrainingBlocksView() {");
    const end = script.indexOf("\nasync function refreshTrainingBlockAudienceDependency()", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const prepare = script.slice(start, end);
    const run = new Function(
      "now", "ready", "reuseOnce", "loadedAt",
      `
      let trainingBlocksReady = ready;
      let trainingBlockReuseFreshBootstrapOnce = reuseOnce;
      let trainingBlockOverviewLoadedAt = loadedAt;
      const calls = [];
      const Date = { now: () => now };
      function renderTrainingBlocks() { calls.push("render"); }
      function refreshTrainingBlockControls() { calls.push("controls"); }
      function refreshTrainingBlockCatalogDependency() { calls.push("catalog"); renderTrainingBlocks(); }
      function refreshTrainingBlockAudienceDependency() { calls.push("GET"); }
      ${prepare}
      prepareTrainingBlocksView();
      return { calls, reused: trainingBlockReuseFreshBootstrapOnce };
      `,
    ) as (now: number, ready: boolean, reuseOnce: boolean, loadedAt: number) =>
      { calls: string[]; reused: boolean };

    expect(run(20_000, true, true, 10_000)).toEqual({
      calls: ["controls", "catalog", "render"],
      reused: false,
    });
    expect(run(20_001, true, false, 10_000).calls).toContain("GET");
    expect(run(30_001, true, true, 10_000).calls).toContain("GET");
    expect(run(9_000, true, true, 10_000).calls).toContain("GET");
    expect(run(20_000, false, true, 10_000).calls).toEqual([]);
    expect(script).toContain("trainingBlockOverviewLoadedAt = Date.now();");
    expect(script).toContain("trainingBlockOverviewLoadedAt = 0;");
  });

  it("invalidates organization-scoped block requests across account switches", () => {
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "let trainingBlockSessionGeneration = 0;",
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "trainingBlockSessionGeneration += 1;",
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "trainingBlockAudienceRequestId += 1;",
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "generation !== trainingBlockSessionGeneration",
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "trainingBlocks = [];",
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "trainingBlockAudiences = [];",
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "closeTrainingBlockExerciseInfo();",
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      "trainingBlockElements.infoBody?.replaceChildren();",
    );
  });

  it("keeps standard prescription overrides when building a block payload", () => {
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      '...item.parameters.map((parameter) => parameter.key),\n              "sets",\n              "repetitions"',
    );
    expect(ULC_TRAINING_BLOCKS_SCRIPT).toContain(
      'const standardKey = key === "sets" || key === "repetitions";',
    );
  });
});

describe("Training block category option rendering", () => {
  it("uses the same managed option renderer for the category editor and filter", () => {
    const script = ULC_TRAINING_BLOCKS_SCRIPT;
    const editorStart = script.indexOf("function renderTrainingBlockCategoryEditor()");
    const filterStart = script.indexOf("function renderTrainingBlockCategoryFilter()");
    const helperStart = script.indexOf("function appendTrainingBlockCategoryOptions(");
    const helperEnd = script.indexOf("function closeTrainingBlockFilterDialog()", helperStart);
    expect(editorStart).toBeGreaterThan(-1);
    expect(filterStart).toBeGreaterThan(editorStart);
    expect(helperStart).toBeGreaterThan(filterStart);
    expect(helperEnd).toBeGreaterThan(helperStart);
    const editor = script.slice(editorStart, filterStart);
    const filter = script.slice(filterStart, helperStart);
    const helper = script.slice(helperStart, helperEnd);
    expect(editor).toContain("appendTrainingBlockCategoryOptions(select, categories);");
    expect(filter).toContain("appendTrainingBlockCategoryOptions(select, categories);");
    expect(helper).toContain("option.value = category.key;");
    expect(helper).toContain("option.textContent = category.label;");
    expect(helper).toContain("select.append(option);");
    expect(editor).not.toContain("option.value = category.key;");
    expect(filter).not.toContain("option.value = category.key;");
  });
});
