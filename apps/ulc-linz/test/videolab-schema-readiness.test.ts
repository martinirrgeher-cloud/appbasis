import { describe, expect, it } from "vitest";
import {
  isUlcCurrentSchemaAccepted,
  isUlcT54SchemaAccepted,
  ULC_VIDEOLAB_SCHEMA_PROBE_SQL,
  ULC_VIDEOLAB_STATISTICS_PROBE_SQL,
} from "../worker/videolab-schema-readiness";

describe("VL-DB-01 exact additive runtime schema readiness", () => {
  it("preserves historical 69 and verified 70 admissions", () => {
    expect(isUlcCurrentSchemaAccepted(69, false, false)).toBe(true);
    expect(isUlcCurrentSchemaAccepted(70, true, false)).toBe(true);
    expect(isUlcCurrentSchemaAccepted(70, false, false)).toBe(false);
  });

  it("recognizes only three additive VideoLab tables with an intact fence and ACL probe", () => {
    expect(isUlcCurrentSchemaAccepted(72, false, true)).toBe(true);
    expect(isUlcCurrentSchemaAccepted(73, true, true)).toBe(true);
    for (const [count, option, video] of [
      [71, false, false], [71, false, true], [72, true, false], [72, true, true],
      [71, true, false], [73, true, false], [74, true, true], [68, false, true],
    ] as const) {
      expect(isUlcCurrentSchemaAccepted(count, option, video)).toBe(false);
    }
    for (const fragment of [
      "ulc_linz_video_catalog",
      "ulc_video_measurement_catalog_fk",
      "ulc_linz_video_measurement",
      "ulc_linz_video_sync_grant",
      "ulc_linz_video_measurement_subject_fence",
      "ulc_linz_video_delete_on_athlete_marker",
      "ulc_linz_video_delete_on_training_subject_marker",
      "has_table_privilege",
      "NOT has_function_privilege",
    ]) {
      expect(ULC_VIDEOLAB_SCHEMA_PROBE_SQL).toContain(fragment);
    }
  });

  it("keeps Stage T54 exactly 70 and requires option + VideoLab for production 73", () => {
    expect(isUlcT54SchemaAccepted("preview", 70, true, false)).toBe(true);
    expect(isUlcT54SchemaAccepted("preview", 72, true, true)).toBe(false);
    expect(isUlcT54SchemaAccepted("production", 70, true, false)).toBe(true);
    expect(isUlcT54SchemaAccepted("production", 73, true, true)).toBe(true);
    expect(isUlcT54SchemaAccepted("production", 73, true, false)).toBe(false);
    expect(isUlcT54SchemaAccepted("production", 72, false, true)).toBe(false);
  });
});


it("accepts v21 only with the separate selection proof and exact option presence",()=>{
  expect(isUlcCurrentSchemaAccepted(73,false,true,true)).toBe(true);
  expect(isUlcCurrentSchemaAccepted(74,true,true,true)).toBe(true);
  expect(isUlcCurrentSchemaAccepted(74,true,true,false)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(74,true,false,true)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(73,true,true,true)).toBe(false);
  expect(isUlcT54SchemaAccepted("production",74,true,true,true)).toBe(true);
  expect(isUlcT54SchemaAccepted("preview",74,true,true,true)).toBe(false);
});

it("admits v22 only with the separately validated deletion table, trigger and ACL; rejects partial schema",()=>{
  expect(isUlcCurrentSchemaAccepted(74,false,true,true,true)).toBe(true);
  expect(isUlcCurrentSchemaAccepted(75,true,true,true,true)).toBe(true);
  expect(isUlcCurrentSchemaAccepted(74,true,true,true,false)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(75,true,true,true,null)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(74,false,true,false,true)).toBe(false);
  expect(isUlcT54SchemaAccepted("production",75,true,true,true,true)).toBe(true);
  expect(isUlcT54SchemaAccepted("preview",75,true,true,true,true)).toBe(false);
  expect(ULC_VIDEOLAB_STATISTICS_PROBE_SQL).toContain("NOT has_table_privilege");
  expect(ULC_VIDEOLAB_STATISTICS_PROBE_SQL).toContain("ulc_linz_video_measurement_z_statistics_fence");
});

it("AP5.1 accepts v23 only with all previous objects and the exact new role profile proof",()=>{
  expect(isUlcCurrentSchemaAccepted(75,false,true,true,true,true)).toBe(true);
  expect(isUlcCurrentSchemaAccepted(76,true,true,true,true,true)).toBe(true);
  expect(isUlcCurrentSchemaAccepted(76,true,true,true,true,null)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(76,true,true,true,true,false)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(76,true,true,true,false,true)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(75,true,true,true,true,true)).toBe(false);
  expect(isUlcCurrentSchemaAccepted(75,true,true,true,true,false)).toBe(false);
  expect(isUlcT54SchemaAccepted("production",76,true,true,true,true,true)).toBe(true);
  expect(isUlcT54SchemaAccepted("preview",76,true,true,true,true,true)).toBe(false);
  expect(isUlcT54SchemaAccepted("production",76,true,true,true,true,false)).toBe(false);
});
