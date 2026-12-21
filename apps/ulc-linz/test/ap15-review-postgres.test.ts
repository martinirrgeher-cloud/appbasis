import { describe, expect, it } from "vitest";
import { PostgresAp15Review, type Ap15Sql, type Ap15Transaction } from "../worker/ap15-review-postgres";

function fake(events: string[], failInsert = false): Ap15Sql {
  const tx: Ap15Transaction = {
    unsafe: async (query, params) => {
      events.push(query.split(" ")[0] + ":" + String(params?.[0]));
      if (query.startsWith("SELECT")) return [{value_kind:"discipline",value_id:"d",created_revision:2,created_by:"trainer",created_at:"2026-12-20T12:00:00Z"}];
      if (query.startsWith("INSERT") && failInsert) return [];
      return [{value_id:"d",person_id:"person"}];
    },
  };
  return {
    unsafe: tx.unsafe,
    begin: async fn => {
      events.push("begin");
      try {const result = await fn(tx); events.push("commit"); return result;}
      catch(e) {events.push("rollback"); throw e;}
    },
  };
}
const actor = {organizationId:"club",identityId:"trainer"};
describe("AP15 same-transaction write primitives",()=>{
  it("writes review only after real value creation and commits together",async()=>{
    const events: string[]=[];
    const result=await new PostgresAp15Review(fake(events)).propose(actor,async tx=>{
      await tx.unsafe("CREATE_VALUE",["club"]);
      return {ref:{kind:"discipline",id:"d",revision:2},value:"new"};
    });
    expect(result).toBe("new");
    expect(events).toEqual(["begin","CREATE_VALUE:club","INSERT:club","commit"]);
  });
  it("rolls back a canonical change if its event could not be recorded",async()=>{
    const events: string[]=[];
    try {
      await new PostgresAp15Review(fake(events,true)).propose(actor,async tx=>{
        await tx.unsafe("CREATE_VALUE",["club"]);return {ref:{kind:"discipline",id:"d",revision:2},value:"new"};
      });
      throw new Error("expected conflict");
    } catch(e) {expect((e as Error).message).toBe("AP15_PROPOSAL_EVENT_NOT_WRITTEN");}
    expect(events).toEqual(["begin","CREATE_VALUE:club","INSERT:club","rollback"]);
  });
  it("locks pending review then applies catalog mutation then marks resolved",async()=>{
    const events: string[]=[];
    const result=await new PostgresAp15Review(fake(events)).resolve({organizationId:"club",identityId:"admin"},{kind:"discipline",id:"d",createdRevision:2},"merged",async()=>{events.push("authorize");},async(tx,review)=>{
      expect(review.createdBy).toBe("trainer");await tx.unsafe("CHANGE_VALUE",["club"]);
      return {revision:3,targetId:"target",value:"merged"};
    });
    expect(result).toBe("merged");
    expect(events).toEqual(["begin","authorize","SELECT:club","CHANGE_VALUE:club","UPDATE:club","commit"]);
  });
  it("denies before fetching pending review or writing anything",async()=>{
    const events: string[]=[];
    try {
      await new PostgresAp15Review(fake(events)).resolve(actor,{kind:"discipline",id:"d",createdRevision:2},"confirmed",async()=>{throw new Error("DENIED");},async()=>{throw new Error("must not reach canonical callback");});
      throw new Error("expected deny");
    } catch(e) {expect((e as Error).message).toBe("DENIED");}
    expect(events).toEqual(["begin","rollback"]);
  });
  it("records person event in same transaction as creation",async()=>{
    const events: string[]=[];
    await new PostgresAp15Review(fake(events)).personCreated(actor,"athlete",async tx=>{
      await tx.unsafe("CREATE_PERSON",["club"]);return {id:"person",value:"person"};
    });
    expect(events).toEqual(["begin","CREATE_PERSON:club","INSERT:club","commit"]);
  });
});
