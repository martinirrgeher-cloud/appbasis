import { describe, expect, it } from "vitest";
import {
  parseUlcExerciseOptionMutation,
  PostgresUlcExerciseOptionRepository,
  UlcExerciseOptionConflictError,
  type UlcExerciseOptionSqlClient,
} from "../worker/exercise-catalog-options";
import {
  ULC_EXERCISE_OPTIONS_CATALOG_HTML,
  ULC_EXERCISE_OPTIONS_MASTER_HTML,
  ULC_EXERCISE_OPTIONS_SCRIPT,
} from "../worker/exercise-catalog-options-ui";

const option = {
  kind: "material",
  key: "x_loop",
  label: "Loopband",
  parent_key: null,
  input_type: null,
  unit: "",
  sort_order: 10,
  revision: 3,
  is_active: true,
};

describe("K03b T54 option lifecycle without permission bypass", () => {
  it.each(["rename","activate","deactivate","delete"])(
    "enforces stable key, label and CAS revision for %s", action => {
      const expected = { action, kind: "material", key: "x_loop",
        label: "Loopband", expectedRevision: 3 };
      expect(parseUlcExerciseOptionMutation(expected)).toEqual(expected);
      expect(() => parseUlcExerciseOptionMutation({
        ...expected, expectedRevision: 0,
      })).toThrow();
      expect(() => parseUlcExerciseOptionMutation({
        ...expected, organizationId: "foreign-org",
      })).toThrow();
      expect(() => parseUlcExerciseOptionMutation({
        ...expected, key: "../path",
      })).toThrow();
    },
  );

  it("allows explicit unit changes only for an existing parameter", () => {
    const valid = { action: "updateUnit", kind: "parameter", key: "x_load",
      label: "Zusatzlast", expectedRevision: 2, unit: "" };
    expect(parseUlcExerciseOptionMutation(valid)).toEqual(valid);
    expect(() => parseUlcExerciseOptionMutation({
      ...valid, kind: "material",
    })).toThrow();
    expect(() => parseUlcExerciseOptionMutation({
      ...valid, unit: " kg ",
    })).toThrow();
    expect(() => parseUlcExerciseOptionMutation({
      ...valid, unit: "\n",
    })).toThrow();
    expect(() => parseUlcExerciseOptionMutation({
      ...valid, inputType: "number",
    })).toThrow();
  });

  it.each(["material","subcategory"] as const)(
    "reserves inactive %s labels across create and rename", async kind => {
      const statements: string[] = [];
      const sql: UlcExerciseOptionSqlClient = {
        unsafe: async () => [],
        begin: async work => work({unsafe: async (statement) => {
          statements.push(statement);
          if(statement.includes("pg_advisory_xact_lock(")) return [];
          if(statement.includes("INSERT INTO public.ulc_linz_exercise_option"))
            return [];
          if(statement.includes("WITH old AS MATERIALIZED")) return [];
          throw Error("Unexpected SQL for label reservation");
        }}),
      };
      const repository = new PostgresUlcExerciseOptionRepository(sql);
      const label = kind === "material" ? "Loopband" : "Sprung-ABC";
      const fields = kind === "subcategory" ? {parentKey:"strength"} : {};
      await expect(repository.save("ulc-linz-preview",{
        action:"create",kind,label,...fields,
      })).rejects.toBeInstanceOf(UlcExerciseOptionConflictError);
      expect(statements[0]).toContain("pg_advisory_xact_lock(");
      const insert = statements[1];
      expect(insert).toContain("reserved.organization_id=$1");
      expect(insert).toContain("lower(reserved.label)=lower($4)");
      expect(insert).toContain("reserved.parent_key IS NOT DISTINCT FROM $5");
      // The guard must reserve labels irrespective of whether the old
      // option is active: otherwise a future rename rewrites old text refs.
      expect(insert).not.toContain("reserved.is_active");

      statements.length=0;
      await expect(repository.save("ulc-linz-preview",{
        action:"rename",kind,key:"x_new",label,expectedRevision:2,
      })).rejects.toBeInstanceOf(UlcExerciseOptionConflictError);
      const rename = statements[1];
      expect(rename).toContain("reserved.key<>origin.key");
      expect(rename).toContain("lower(reserved.label)=lower($4)");
      expect(rename).toContain("reserved.parent_key IS NOT DISTINCT FROM origin.parent_key");
      expect(rename).not.toContain("reserved.is_active");
    },
  );

  it("uses the original org advisory write lock for activation and unit update", async () => {
    const queries: Array<{ sql: string; args: unknown }> = [];
    const client: UlcExerciseOptionSqlClient = {
      unsafe: async () => [],
      begin: async work => work({ unsafe: async (sql, args) => {
        queries.push({sql,args});
        return sql.includes("pg_advisory_xact_lock")
          ? [] : [{...option,is_active:false}];
      }}),
    };
    const repository = new PostgresUlcExerciseOptionRepository(client);
    await repository.save("ulc-linz-preview",{
      action:"deactivate", kind:"material", key:"x_loop",
      label:"Loopband", expectedRevision:3,
    });
    expect(queries[0]?.sql).toContain("pg_advisory_xact_lock(");
    expect(queries[1]?.sql).toContain("is_active<>$5");
    expect(queries[1]?.sql).toContain("revision=$6");
    expect(queries[1]?.args).toEqual([
      "ulc-linz-preview", "material", "x_loop", "Loopband", false, 3,
    ]);
    queries.length = 0;
    await repository.save("ulc-linz-preview",{
      action:"updateUnit", kind:"parameter", key:"x_load",
      label:"Zusatzlast", expectedRevision:2, unit:"kg",
    });
    expect(queries[0]?.sql).toContain("pg_advisory_xact_lock(");
    expect(queries[1]?.sql).toContain("SET unit=$5");
    expect(queries[1]?.args).toEqual([
      "ulc-linz-preview", "x_load", "Zusatzlast", 2, "kg",
    ]);
  });

  it.each([false,true])(
    "never deletes an option referenced by exercise/block history (in use=%s)", async inUse => {
      const commands: string[] = [];
      const client: UlcExerciseOptionSqlClient = {
        unsafe: async () => [],
        begin: async work => work({unsafe: async sql => {
          commands.push(sql);
          if(sql.includes("pg_advisory_xact_lock")) return [];
          if(sql.startsWith("LOCK TABLE")) return [];
          if(sql.includes("FOR UPDATE")) return [option];
          if(sql.includes(") AS in_use")) return [{in_use:inUse}];
          if(sql.startsWith("DELETE FROM")) return [option];
          throw Error("Unexpected option SQL query");
        }}),
      };
      const repository=new PostgresUlcExerciseOptionRepository(client);
      const operation=repository.save("ulc-linz-preview",{
        action:"delete",kind:"material",key:"x_loop",
        label:"Loopband",expectedRevision:3,
      });
      if(inUse)await expect(operation).rejects.toBeInstanceOf(UlcExerciseOptionConflictError);
      else await expect(operation).resolves.toMatchObject({key:"x_loop"});
      expect(commands[0]).toContain("pg_advisory_xact_lock(");
      expect(commands[1]).toContain("LOCK TABLE");
      expect(commands[1]).toContain("appbasis_training_block_revision");
      expect(commands[3]).toContain("public.appbasis_exercise_catalog_item");
      expect(commands[3]).toContain("public.appbasis_training_block_revision");
      expect(commands.some(q=>q.startsWith("DELETE FROM"))).toBe(!inUse);
      expect(commands.filter(q=>q.startsWith("DELETE FROM"))).toHaveLength(inUse?0:1);
    },
  );

  it("keeps administrator controls module-local and valid as embedded JS",()=>{
    for(const html of [ULC_EXERCISE_OPTIONS_CATALOG_HTML,ULC_EXERCISE_OPTIONS_MASTER_HTML]){
      for(const field of ["data-exercise-options-edit-unit-submit",
        "data-exercise-options-toggle", "data-exercise-options-delete"]){
        expect(html).toContain(field);
      }
    }
    expect(ULC_EXERCISE_OPTIONS_SCRIPT).toContain('saveExerciseOptionsPanel(root,"updateUnit")');
    expect(ULC_EXERCISE_OPTIONS_SCRIPT).toContain('saveExerciseOptionsPanel(root,"delete")');
    expect(ULC_EXERCISE_OPTIONS_SCRIPT).toContain('window.confirm(');
    expect(() => new Function(ULC_EXERCISE_OPTIONS_SCRIPT)).not.toThrow();
  });
});
