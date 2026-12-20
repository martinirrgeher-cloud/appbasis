import { describe, expect, it, vi } from "vitest";
import {
  parseVideoLabMeasurement,
  parseVideoLabCatalog,
  VideoLabValidationError,
  VideoLabMeasurementDeletedError,
  type VideoLabMeasurement,
  type PostgresUlcVideoLabRepository,
} from "../worker/videolab-postgres";
import {
  videoLabHttpResponse,
  videoLabPreflightResponse,
} from "../worker/videolab-http";

const valid: VideoLabMeasurement = {
  id: "run-123",
  athleteId: "athlete-123",
  disciplineId: "d60",
  catalogRevision: 1,
  discipline: "60 m",
  schemaId: "sprint60",
  schemaName: "60 m Sprint",
  recordedAt: "2026-12-14T16:00:00.000Z",
  recordedSource: "metadata",
  durationMs: 2000,
  revisionMs: 1765728000000,
  note: "",
  marks: [
    { id: "mark-start", type: "start", label: "Start", comment: "", videoMs: 1500, cumulativeMs: 0, segmentMs: 0 },
    { id: "mark-10m", type: "split", label: "10 m", comment: "", videoMs: 2000, cumulativeMs: 500, segmentMs: 500 },
    { id: "mark-finish", type: "finish", label: "Ziel", comment: "", videoMs: 3500, cumulativeMs: 2000, segmentMs: 1500 },
  ],
};

describe("VideoLab result contract", () => {
  it("accepts frame-derived cumulative and segment timings", () => {
    expect(parseVideoLabMeasurement(valid)).toEqual(valid);
  });
  it("rejects mismatched segment durations", () => {
    expect(() => parseVideoLabMeasurement({
      ...valid,
      marks: valid.marks.map((m, i) => i === 1 ? { ...m, segmentMs: 480 } : m),
    })).toThrow(VideoLabValidationError);
  });
  it("rejects reordered or forged video positions", () => {
    expect(() => parseVideoLabMeasurement({
      ...valid,
      marks: valid.marks.map((m, i) => i === 2 ? { ...m, videoMs: 1999 } : m),
    })).toThrow(VideoLabValidationError);
  });
  it("requires a real athlete id, discipline, completed run and valid ISO recording timestamp", () => {
    for (const altered of [
      { ...valid, athleteId: "" },
      { ...valid, discipline: "" },
      { ...valid, disciplineId: "" },
      { ...valid, catalogRevision: 0 },
      { ...valid, recordedAt: "2026-12-14" },
      { ...valid, marks: valid.marks.slice(0, 1) },
    ]) expect(() => parseVideoLabMeasurement(altered)).toThrow();
  });
});

describe("VideoLab endpoint isolation", () => {
  const url = new URL("https://ulc.example/api/modules/videolab/measurements");
  const repository = {
    authorize: vi.fn(async () => ({ organizationId: "club", identityId: "trainer" })),
    selectionAvailable: vi.fn(async()=>true),
    distanceAvailable: vi.fn(async()=>true),
    save: vi.fn(async () => true),
    remove: vi.fn(async () => undefined),
  } as unknown as PostgresUlcVideoLabRepository;
  const deps = {
    repository,
    authorize: vi.fn(async () => ({ organizationId: "club", canEdit: true })),
    currentIdentity: vi.fn(async () => ({ identity: { identityId: "trainer" } })),
    grantCanReadMasterdata: vi.fn(async () => true),
    grantCanEditStatistics: vi.fn(async () => true),
    authorizeStatistics: vi.fn(async () => ({ organizationId: "club", canEdit: true })),
  };
  it("requires independent statistics access for first-party deletion and scopes the deletion", async () => {
    const del = new URL("https://ulc.example/api/modules/videolab/statistics/run-123");
    const req = () => new Request(del, { method: "DELETE", body: JSON.stringify({ removeFromStatistics: true }) });
    const remove = vi.fn(async () => undefined);
    const scoped = { ...deps, repository: { removePermanently: remove } as unknown as PostgresUlcVideoLabRepository };
    expect((await videoLabHttpResponse(req(), del, { ...scoped, authorizeStatistics: vi.fn(async () => ({ organizationId: "club", canEdit: false })) })).status).toBe(403);
    const { authorizeStatistics: removedAuthorization, ...missingAuthorization } = scoped;
    void removedAuthorization;
    expect((await videoLabHttpResponse(req(), del, missingAuthorization)).status).toBe(503);
    expect(remove).not.toHaveBeenCalled();
    expect((await videoLabHttpResponse(req(), del, scoped)).status).toBe(200);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith("club", "run-123");
  });
  it("reports a centrally deleted measurement as gone, even for an authorized publisher", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify({ ...valid, includeInStatistics: true }),
    }), url, { ...deps, repository: {
      ...repository,
      save: vi.fn(async () => { throw new VideoLabMeasurementDeletedError(); }),
    } as unknown as PostgresUlcVideoLabRepository });
    expect(response.status).toBe(410);
    expect((await response.json() as {error: string}).error).toBe("MEASUREMENT_PERMANENTLY_DELETED");
  });
  it("negotiates the V23 distance policy and fails closed before migration",async()=>{
    const payload={...valid,includeInStatistics:true,distancePolicy:"single-distance-m-v1",distance:{schemaId:"step3",schemaName:"3. Schritt",meters:1.86}};
    const req=()=>new Request(url,{method:"POST",headers:{Authorization:"Bearer "+"a".repeat(64),Origin:"https://holy-base-908c.martin-irrgeher.workers.dev"},body:JSON.stringify(payload)});
    const save=vi.fn(async()=>true);
    const blocked={...repository,distanceAvailable:vi.fn(async()=>false),save} as unknown as PostgresUlcVideoLabRepository;
    expect((await videoLabHttpResponse(req(),url,{...deps,repository:blocked})).status).toBe(426);
    expect(save).not.toHaveBeenCalled();
    const res=await videoLabHttpResponse(req(),url,deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({saved:true,distancePolicy:"single-distance-m-v1"});
  });
  it("does not grant statistics publishing through athlete-edit alone", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify({ ...valid, includeInStatistics: true }),
    }), url, { ...deps, grantCanEditStatistics: vi.fn(async () => false) });
    expect(response.status).toBe(403);
    expect((await response.json() as {error: string}).error).toBe("STATISTICS_PERMISSION_DENIED");
  });
  it("rejects unapproved preflight origins", () => {
    const response = videoLabPreflightResponse(new Request(url, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" },
    }), url);
    expect(response?.status).toBe(403);
  });
  it("requires a bearer token before writes", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      body: JSON.stringify(valid),
    }), url, deps);
    expect(response.status).toBe(401);
  });
  it("refuses expired or revoked grants", async () => {
    const revoked = {
      ...deps,
      repository: {
        authorize: vi.fn(async () => null),
      } as unknown as PostgresUlcVideoLabRepository,
    };
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify(valid),
    }), url, revoked);
    expect(response.status).toBe(401);
    expect(response.headers.get("Access-Control-Allow-Origin"))
      .toBe("https://holy-base-908c.martin-irrgeher.workers.dev");
  });

  it("blocks an already-paired device when the masterdata read grant is revoked", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify(valid),
    }), url, { ...deps, grantCanReadMasterdata: vi.fn(async () => false) });
    expect(response.status).toBe(403);
    expect((await response.json() as { error: string }).error)
      .toBe("LINK_PERMISSION_REVOKED");
  });

  it("refuses unapproved origins even with a bearer token", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://foreign.example" },
      body: JSON.stringify(valid),
    }), url, deps);
    expect(response.status).toBe(403);
  });

  it("pairs a first-party authenticated read-only trainer with the correct organization", async () => {
    const linkRepo = {
      issueGrant: vi.fn(async () => ({
        token: "c".repeat(64),
        expiresAt: "2026-12-15T12:00:00.000Z",
      })),
    } as unknown as PostgresUlcVideoLabRepository;
    const linkUrl = new URL("https://ulc.example/api/modules/videolab/link");
    const authorize = vi.fn(async () => ({ organizationId: "club", canEdit: false }));
    const response = await videoLabHttpResponse(new Request(linkUrl, { method: "POST" }), linkUrl, {
      ...deps,
      authorize,
      repository: linkRepo,
    });
    expect(authorize).toHaveBeenCalledWith("view");
    expect(response.status).toBe(200);
    const payload = await response.json() as { url: string };
    const fragment = new URLSearchParams(new URL(payload.url).hash.slice(1));
    expect(fragment.get("ulcSyncOrganization")).toBe("club");
    expect(fragment.get("ulcSyncApi")).toBe("https://ulc.example");
    expect(fragment.get("ulcSyncToken")).toBe("c".repeat(64));
  });

  it("does not issue a link when current read permission is revoked", async () => {
    const linkUrl = new URL("https://ulc.example/api/modules/videolab/link");
    const issueGrant = vi.fn(async () => null);
    const res = await videoLabHttpResponse(new Request(linkUrl, { method: "POST" }), linkUrl, {
      ...deps,
      repository: { issueGrant } as unknown as PostgresUlcVideoLabRepository,
      grantCanReadMasterdata: vi.fn(async () => false),
    });
    expect(res.status).toBe(403);
    expect(issueGrant).not.toHaveBeenCalled();
  });

  it("allows linked read-only devices to retrieve all opted-in masterdata without statistics publish permission", async () => {
    const masterdata = new URL("https://ulc.example/api/modules/videolab/masterdata");
    const listAthletes = vi.fn(async () => [{ id: "athlete-123" }]);
    const listCatalog = vi.fn(async () => ({ revision: 1, disciplines: [], schemas: [], distanceSchemas: [] }));
    const response = await videoLabHttpResponse(new Request(masterdata, {
      headers: { Authorization: "Bearer " + "a".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
    }), masterdata, {
      ...deps,
      grantCanEditStatistics: vi.fn(async () => false),
      repository: { ...repository, listAthletes, listCatalog } as unknown as PostgresUlcVideoLabRepository,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ athletes: [{ id: "athlete-123" }], catalog: { distanceSchemas: [] } });
    expect(listAthletes).toHaveBeenCalledWith("club");
    expect(listCatalog).toHaveBeenCalledWith("club");
  });

  it("rejects a link if the account became ineligible after session authorization",async()=>{
    const linkUrl=new URL("https://ulc.example/api/modules/videolab/link");
    const repository={issueGrant:vi.fn(async()=>null)} as unknown as PostgresUlcVideoLabRepository;
    const response=await videoLabHttpResponse(new Request(linkUrl,{method:"POST"}),linkUrl,{...deps,repository});
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({error:"ACCOUNT_NOT_ELIGIBLE"});
  });

  it("rejects automatic v13 upload and implicit deletion even with an active bearer grant",async()=>{
    const headers={Authorization:"Bearer "+"a".repeat(64),Origin:"https://holy-base-908c.martin-irrgeher.workers.dev"};
    const before=(repository.save as ReturnType<typeof vi.fn>).mock.calls.length;
    expect((await videoLabHttpResponse(new Request(url,{method:"POST",headers,body:JSON.stringify(valid)}),url,deps)).status).toBe(426);
    expect((repository.save as ReturnType<typeof vi.fn>).mock.calls.length).toBe(before);
    const del=new URL(url.href+"/run-123");
    expect((await videoLabHttpResponse(new Request(del,{method:"DELETE",headers}),del,deps)).status).toBe(426);
    expect(repository.remove).not.toHaveBeenCalled();
    expect((await videoLabHttpResponse(new Request(del,{method:"DELETE",headers,body:JSON.stringify({removeFromStatistics:true})}),del,deps)).status).toBe(200);
    expect(repository.remove).toHaveBeenCalledWith("club","run-123");
  });
  it("allows explicit bearer-grant writes for a checked organization only", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "a".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify({...valid,includeInStatistics:true}),
    }), url, deps);
    expect(response.status).toBe(200);
    expect((repository.save as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0]).toBe("club");
  });
});

describe("VL-04 central catalog",()=>{
  const catalog={disciplines:[{id:"d60",name:"60 m",active:true},{id:"d100",name:"100 m",active:true}],
    schemas:[{id:"sprint60",name:"60 m Sprint",active:true,disciplineIds:["d60","d100"],labels:["10 m","Ziel"]}]};
  it("allows empty catalog, multi-discipline schemas and free labels",()=>{
    expect(parseVideoLabCatalog({disciplines:[],schemas:[]})).toEqual({disciplines:[],schemas:[]});
    expect(parseVideoLabCatalog(catalog)).toEqual(catalog);
    expect(parseVideoLabCatalog({...catalog,schemas:[{...catalog.schemas[0]!,labels:[],disciplineIds:[]}]}).schemas[0]?.labels).toEqual([]);
  });
  it("rejects duplicate names and unknown associations",()=>{
    expect(()=>parseVideoLabCatalog({...catalog,disciplines:[...catalog.disciplines,{id:"new",name:"60 m",active:true}]})).toThrow(VideoLabValidationError);
    expect(()=>parseVideoLabCatalog({...catalog,schemas:[{...catalog.schemas[0]!,disciplineIds:["other"]}]})).toThrow(VideoLabValidationError);
  });
  it("only lets the same-origin editor change the catalog",async()=>{
    const url=new URL("https://ulc.example/api/modules/videolab/catalog");
    const saveCatalog=vi.fn(async()=>({...catalog,revision:1}));
    const distanceAvailable=vi.fn(async()=>false);
    const deps={repository:{listCatalog:vi.fn(async()=>({...catalog,revision:0})),saveCatalog,distanceAvailable} as unknown as PostgresUlcVideoLabRepository,
      authorize:vi.fn(async()=>({organizationId:"club",canEdit:true})),
      currentIdentity:vi.fn(async()=>({identity:{identityId:"trainer"}})),grantCanReadMasterdata:vi.fn(async()=>true)};
    const req=(origin?:string)=>new Request(url,{method:"POST",...(origin?{headers:{Origin:origin}}:{}),body:JSON.stringify({...catalog,revision:0})});
    expect((await videoLabHttpResponse(req("https://holy-base-908c.martin-irrgeher.workers.dev"),url,deps)).status).toBe(403);
    expect((await videoLabHttpResponse(req(),url,{...deps,authorize:vi.fn(async()=>({organizationId:"club",canEdit:false}))})).status).toBe(403);
    expect(saveCatalog).not.toHaveBeenCalled();
    expect((await videoLabHttpResponse(req(),url,deps)).status).toBe(200);
    expect(saveCatalog).toHaveBeenCalledWith("club",0,catalog);
    const conflict={...deps,repository:{saveCatalog:vi.fn(async()=>null),distanceAvailable} as unknown as PostgresUlcVideoLabRepository};
    expect((await videoLabHttpResponse(req(),url,conflict)).status).toBe(409);
  });
  it("returns athletes and the central catalog to the matching grant organization",async()=>{
    const url=new URL("https://ulc.example/api/modules/videolab/masterdata");
    const listCatalog=vi.fn(async()=>({...catalog,revision:1})),listAthletes=vi.fn(async()=>[{id:"athlete"}]);
    const deps={repository:{authorize:vi.fn(async()=>({organizationId:"club",identityId:"trainer"})),listCatalog,listAthletes,selectionAvailable:vi.fn(async()=>true),distanceAvailable:vi.fn(async()=>false)} as unknown as PostgresUlcVideoLabRepository,
      authorize:vi.fn(async()=>({organizationId:"wrong",canEdit:true})),currentIdentity:vi.fn(async()=>({identity:{identityId:"trainer"}})),grantCanReadMasterdata:vi.fn(async()=>true)};
    const res=await videoLabHttpResponse(new Request(url,{headers:{Authorization:"Bearer "+"a".repeat(64),Origin:"https://holy-base-908c.martin-irrgeher.workers.dev"}}),url,deps);
    expect(res.status).toBe(200);expect(listCatalog).toHaveBeenCalledWith("club");expect(listAthletes).toHaveBeenCalledWith("club");
    expect(await res.json()).toMatchObject({organizationId:"club",catalog:{revision:1}});
  });
});

describe("VL-06 athlete masterdata preference",()=>{
  it("only lets the same-origin editor change the exact athlete in its own organization",async()=>{
    const url=new URL("https://ulc.example/api/modules/videolab/athlete-selection");
    const athleteSelection=vi.fn(async()=>false),setAthleteSelection=vi.fn(async()=>true);
    const deps={repository:{athleteSelection,setAthleteSelection,selectionAvailable:vi.fn(async()=>true)} as unknown as PostgresUlcVideoLabRepository,
      authorize:vi.fn(async()=>({organizationId:"club",canEdit:true})),currentIdentity:vi.fn(async()=>({identity:{identityId:"trainer"}})),grantCanReadMasterdata:vi.fn(async()=>true)};
    const req=(origin?:string)=>new Request(url,{method:"POST",...(origin?{headers:{Origin:origin}}:{}),body:JSON.stringify({athleteId:"a1",enabled:true,expectedEnabled:false})});
    expect((await videoLabHttpResponse(req("https://holy-base-908c.martin-irrgeher.workers.dev"),url,deps)).status).toBe(403);
    expect((await videoLabHttpResponse(req(),url,{...deps,authorize:vi.fn(async()=>({organizationId:"club",canEdit:false}))})).status).toBe(403);
    expect(setAthleteSelection).not.toHaveBeenCalled();
    const get=new URL(url.href+"?athleteId=a1");
    expect(await (await videoLabHttpResponse(new Request(get),get,deps)).json()).toEqual({enabled:false,canEdit:true});
    expect(athleteSelection).toHaveBeenCalledWith("club","a1");
    expect((await videoLabHttpResponse(req(),url,deps)).status).toBe(200);
    expect(setAthleteSelection).toHaveBeenCalledWith("club","a1",true,false);
    setAthleteSelection.mockResolvedValueOnce(false);
    expect((await videoLabHttpResponse(req(),url,deps)).status).toBe(409);
  });
});


describe("VL-M04 optional distance result",()=>{
  it("validates the explicit protocol and finite positive metric value",()=>{
    const base={...valid,distancePolicy:"single-distance-m-v1",distance:{schemaId:"d3",schemaName:"3. Schritt",meters:1.86}};
    expect(parseVideoLabMeasurement(base).distance).toEqual(base.distance);
    expect(parseVideoLabMeasurement({...base,distance:null}).distance).toBeNull();
    for(const meters of [0,-1,Infinity,NaN,100001,"1.86"])expect(()=>parseVideoLabMeasurement({...base,distance:{...base.distance,meters}})).toThrow();
    expect(()=>parseVideoLabMeasurement({...valid,distance:base.distance})).toThrow();
    expect(()=>parseVideoLabMeasurement({...valid,distancePolicy:"single-distance-m-v1"})).toThrow();
  });
  it("validates distance catalog definitions independently of interval schemas",()=>{
    const draft={disciplines:[{id:"sprint",name:"Sprint",active:true}],schemas:[],distanceSchemas:[{id:"step3",name:"3. Schritt",active:true,disciplineIds:["sprint"]}]};
    expect(parseVideoLabCatalog(draft)).toEqual(draft);
    expect(()=>parseVideoLabCatalog({...draft,distanceSchemas:[{...draft.distanceSchemas[0],disciplineIds:["other"]}]})).toThrow();
  });
});
