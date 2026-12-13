import { describe, expect, it } from "vitest";

import {
  ULC_FILTERED_EXPORT_MAX_ITEM_IDS,
  readUlcFilteredExportItemIds,
  selectUlcFilteredExportCatalog,
} from "../worker/exercise-catalog-filtered-export";
import type { UlcExerciseCatalogOverview } from "../worker/exercise-catalog-service";

const path = "https://ulc.example.test/api/modules/exercise-catalog/export.xlsx";

function post(body: string, contentType = "application/json"): Request {
  return new Request(path, { method: "POST", headers: {
    "content-type": contentType,
  }, body });
}

describe("B40 read-only, scoped exercise catalog export", () => {
  it("accepts explicit nonduplicate IDs including a zero-result filter", async () => {
    await expect(readUlcFilteredExportItemIds(post(JSON.stringify({
      itemIds: ["exercise-2", "exercise-1"],
    })))).resolves.toEqual(["exercise-2", "exercise-1"]);
    await expect(readUlcFilteredExportItemIds(post('{"itemIds":[]}')))
      .resolves.toEqual([]);
  });

  it("rejects malformed, unauthorized-scope and ambiguous client input", async () => {
    const invalid = [
      "null", "[]", "{}", '{"itemIds":null}', '{"itemIds":"exercise-1"}',
      '{"itemIds":[1]}', '{"itemIds":[""]}',
      '{"itemIds":[" exercise-1"]}', '{"itemIds":["exercise-1","exercise-1"]}',
      '{"itemIds":["exercise-1"],"organizationId":"other-org"}',
      '{"itemIds":["exercise-1"],"actorPrincipalId":"forged"}',
      "not-json",
    ];
    for (const body of invalid) {
      await expect(readUlcFilteredExportItemIds(post(body))).resolves.toBeNull();
    }
    await expect(readUlcFilteredExportItemIds(post('{"itemIds":[]}',"text/plain")))
      .resolves.toBeNull();
    await expect(readUlcFilteredExportItemIds(new Request(path,{
      method:"POST",headers:{"content-type":"application/json"},
    }))).resolves.toBeNull();
  });

  it("rejects oversized JSON bodies and excessive selections", async () => {
    const many = Array.from({length: ULC_FILTERED_EXPORT_MAX_ITEM_IDS + 1},
      (_, i) => "exercise-" + i);
    await expect(readUlcFilteredExportItemIds(post(
      JSON.stringify({itemIds: many}),
    ))).resolves.toBeNull();

    await expect(readUlcFilteredExportItemIds(post(
      JSON.stringify({itemIds:["x".repeat(256 * 1024)]}),
    ))).resolves.toBeNull();

    await expect(readUlcFilteredExportItemIds(new Request(path,{
      method:"POST",headers:{
        "content-type":"application/json",
        "content-length":"999999999",
      },body:'{"itemIds":[]}',
    }))).resolves.toBeNull();
  });

  it("selects only authorized current catalog rows and retains workbook vocabulary", () => {
    const catalog = {
      items:[{id:"exercise-1"},{id:"exercise-2"},{id:"exercise-3"}],
      trainingGroups:[{id:"group-1"}],
      vocabulary:[{key:"category-1"}],
    } as unknown as UlcExerciseCatalogOverview;
    const selected = selectUlcFilteredExportCatalog(catalog,
      ["exercise-3","exercise-1"]);
    expect(selected?.items.map(item => item.id))
      .toEqual(["exercise-1","exercise-3"]);
    expect(selected?.trainingGroups).toBe(catalog.trainingGroups);
    expect(selected?.vocabulary).toBe(catalog.vocabulary);
    expect(selectUlcFilteredExportCatalog(catalog, [])?.items).toEqual([]);
    expect(selectUlcFilteredExportCatalog(catalog, ["exercise-4"])).toBeNull();
    expect(selectUlcFilteredExportCatalog(catalog,
      ["exercise-1","exercise-other-tenant"])).toBeNull();
    expect(catalog.items).toHaveLength(3);
  });
});
