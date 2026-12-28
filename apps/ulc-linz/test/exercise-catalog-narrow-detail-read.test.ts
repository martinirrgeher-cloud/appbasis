import { describe, expect, it } from "vitest";
import {
  InMemoryExerciseCatalogRepository,
  PostgresExerciseCatalogRepository,
  type ExerciseCatalogItem,
  type ExerciseCatalogPostgresClient,
  type ExerciseCatalogPostgresQueryClient,
  type ExerciseCatalogSqlParameter,
} from "@appbasis/exercise-catalog";

const EXERCISE: ExerciseCatalogItem = Object.freeze({
  id: "exercise-1",
  organizationId: "org-1",
  name: "Flying 30",
  categoryKey: "max_velocity",
  subcategory: null,
  difficultyKey: null,
  goal: null,
  description: null,
  coachingCues: null,
  commonMistakes: null,
  equipment: Object.freeze(["cones"]),
  videoUrl: null,
  videoUrls: Object.freeze([]),
  audienceIds: Object.freeze([]),
  similarExerciseIds: Object.freeze([]),
  parameters: Object.freeze([]),
  isActive: true,
});

describe("B14.2 catalog detail: one organization-scoped item plus favorite", () => {
  it("uses only the requested in-memory item and principal favorite", async () => {
    const repository = new InMemoryExerciseCatalogRepository([EXERCISE]);
    await repository.setFavorite("org-1", "principal-A", "exercise-1", true);
    await expect(repository.findItemByIdWithFavorite(
      "org-1","principal-A","exercise-1",
    )).resolves.toMatchObject({item:EXERCISE,isFavorite:true});
    await expect(repository.findItemByIdWithFavorite(
      "org-1","principal-B","exercise-1",
    )).resolves.toMatchObject({item:EXERCISE,isFavorite:false});
    await expect(repository.findItemByIdWithFavorite(
      "org-2","principal-A","exercise-1",
    )).resolves.toEqual({item:undefined,isFavorite:false});
    await expect(repository.findItemByIdWithFavorite(
      "org-1","principal-A","missing",
    )).resolves.toEqual({item:undefined,isFavorite:false});
  });

  it("joins the caller's write snapshot for plain list and detail reads", async () => {
    const calls: {sql:string; params: readonly ExerciseCatalogSqlParameter[]}[] = [];
    const outer: ExerciseCatalogPostgresQueryClient = {
      async unsafe(sql, params = []) {
        calls.push({sql, params});
        if (sql.startsWith("SET TRANSACTION")) throw Error("cannot change the established write snapshot");
        if (sql.includes("FROM appbasis_exercise_catalog_item\n")) {
          return params[0] === "org-1" && (params.length === 1 || params[1] === "exercise-1")
            ? [{id:EXERCISE.id,organization_id:EXERCISE.organizationId,name:EXERCISE.name,
                category_key:EXERCISE.categoryKey,subcategory:null,difficulty_key:null,goal:null,
                description:null,coaching_cues:null,common_mistakes:null,equipment:["cones"],video_url:null,is_active:true}]
            : [];
        }
        return [];
      },
    };
    const pool: ExerciseCatalogPostgresClient = {
      async unsafe() { throw Error("pooled query forbidden"); },
      async begin() { throw Error("nested transaction forbidden"); },
    };
    const repository = new PostgresExerciseCatalogRepository(pool,{catalogImportTransaction:outer});
    await expect(repository.listItems("org-1")).resolves.toEqual([EXERCISE]);
    await expect(repository.findItemById("org-1","exercise-1")).resolves.toEqual(EXERCISE);
    await expect(repository.findItemById("other-org","exercise-1")).resolves.toBeUndefined();
    expect(calls.every(call=>!call.sql.startsWith("SET TRANSACTION"))).toBe(true);
    expect(calls.some(call=>call.params.length===2&&call.params[0]==="org-1"&&call.params[1]==="exercise-1")).toBe(true);
  });

  it("reads a single ID and a single principal favorite in the same read-only snapshot", async () => {
    const calls: {sql:string; params: readonly ExerciseCatalogSqlParameter[]}[] = [];
    let favorite=true;
    const unsafe = async (
      sql: string, params: ExerciseCatalogSqlParameter[] = [],
    ): Promise<readonly Record<string,unknown>[]> => {
      calls.push({sql,params:[...params]});
      if(sql.startsWith("SET TRANSACTION"))return [];
      if(sql.includes("FROM appbasis_exercise_catalog_item\n")) {
        expect(sql).toContain("AND id = $2");
        return params[0]==="org-1"&&params[1]==="exercise-1"
          ?[{
            id: EXERCISE.id,
            organization_id: EXERCISE.organizationId,
            name: EXERCISE.name,
            category_key: EXERCISE.categoryKey,
            subcategory: null, difficulty_key: null, goal: null,
            description: null, coaching_cues: null, common_mistakes: null,
            equipment:["cones"],video_url:null,is_active:true,
          }]:[];
      }
      if(sql.includes("FROM appbasis_exercise_catalog_favorite AS favorite")) {
        expect(params).toEqual(["org-1","principal-A","exercise-1"]);
        expect(sql).toContain("favorite.exercise_id = $3");
        return favorite?[{exercise_id:"exercise-1"}]:[];
      }
      if(sql.includes("appbasis_exercise_catalog_")) {
        expect(sql).toContain("AND exercise_id = $2");
        expect(params).toEqual(["org-1","exercise-1"]);
      }
      return [];
    };
    const transaction: ExerciseCatalogPostgresQueryClient={unsafe};
    const client: ExerciseCatalogPostgresClient={
      unsafe,
      async begin<T>(callback:(tx:ExerciseCatalogPostgresQueryClient)=>Promise<T>): Promise<T> {
        return callback(transaction);
      },
    };
    const repository = new PostgresExerciseCatalogRepository(client);
    const first = await repository.findItemByIdWithFavorite(
      "org-1","principal-A","exercise-1",
    );
    expect(first).toMatchObject({item:EXERCISE,isFavorite:true});
    // 1 transaction SET, 1 scoped item read, 4 scoped child reads, 1 scoped favorite.
    expect(calls).toHaveLength(7);
    expect(calls[0]?.sql).toMatch(/REPEATABLE READ, READ ONLY/);
    favorite=false;
    const second = await repository.findItemByIdWithFavorite(
      "org-1","principal-A","exercise-1",
    );
    expect(second.isFavorite).toBe(false);
    calls.length=0;
    const missing = await repository.findItemByIdWithFavorite(
      "other-org","principal-A","exercise-1",
    );
    expect(missing).toEqual({item:undefined,isFavorite:false});
    // Missing organization/item never queries unrelated child data or favorites.
    expect(calls).toHaveLength(2);
  });
});
