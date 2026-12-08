/**
 * T54 partial-Stage-deployment FORENSICS ONLY.
 * No cookies, auth tokens, provider credentials, SQL, Worker mutations or
 * response bodies. Safe for the PR CI runner without any secrets.
 */
const ORIGINS={
  stage:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev",
  production:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
};
const ENDPOINTS=[
  "/api/health",
  "/api/modules/exercise-catalog",
  "/api/modules/exercise-catalog/options",
  "/api/modules/training-plans",
  "/api/modules/training-documentation",
  "/app.js",
];
export const NON_MUTATING_METHOD="GET";
export async function inspectOne({
  base,path,request=fetch,
}){
  if(!Object.values(ORIGINS).includes(base)||
     !ENDPOINTS.includes(path))throw Error("T54 READ-ONLY DIAGNOSTIC STOP: unsupported origin/path");
  const response=await request(base+path,{
    method:NON_MUTATING_METHOD,
    redirect:"manual",
    headers:{
      "Accept":"application/json",
      "Cache-Control":"no-cache",
      "User-Agent":"ulc-t54-read-only-unauthenticated-diagnostic",
    },
    signal:AbortSignal.timeout(20000),
  });
  const result={
    environment:base===ORIGINS.stage?"stage":"production",
    endpoint:path,
    status:response.status,
    contentType:(response.headers.get("content-type")||"").split(";")[0],
    cacheControl:response.headers.get("cache-control")||"",
    redirected:response.status>=300&&response.status<400,
    isAuthorizationDenied:response.status===401||response.status===403,
    serverError:response.status>=500,
  };
  // Do not access response.text()/json()/body: never leak sensitive data.
  return Object.freeze(result);
}
export async function diagnose({request=fetch}={}){
  const checks=[
    ...ENDPOINTS.map(path=>({base:ORIGINS.stage,path})),
    ...["/api/health","/api/modules/exercise-catalog/options",
      "/api/modules/training-plans","/api/modules/training-documentation"]
       .map(path=>({base:ORIGINS.production,path})),
  ];
  const results=[];
  for(const target of checks){
    try{
      results.push(await inspectOne({...target,request}));
    }catch(error){
      results.push({
        environment:target.base===ORIGINS.stage?"stage":"production",
        endpoint:target.path,
        networkError:String(error?.name||"UNKNOWN_NETWORK_ERROR"),
      });
    }
  }
  return results;
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  const results=await diagnose();
  console.log("T54 FORENSIC READ ONLY: GET no credentials, no cookies, no body");
  for(const row of results)console.log(JSON.stringify(row));
  const options=results.find(x=>x.environment==="stage"&&
    x.endpoint==="/api/modules/exercise-catalog/options");
  if(!options?.isAuthorizationDenied){
    console.log("T54 FORENSIC ANOMALY: Stage unauth options GET is not 401/403; do not retry previous workflow or attest success");
  }
  console.log("T54 FORENSIC DONE: no Worker upload, no SQL or GitHub deployment mutations");
}
