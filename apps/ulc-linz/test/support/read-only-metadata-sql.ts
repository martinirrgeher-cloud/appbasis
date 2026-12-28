import assert from "node:assert/strict";

/**
 * Test-only contract for the readiness probes (not a general SQL parser or
 * an authorization boundary). The real PostgreSQL READ ONLY transaction is
 * the enforcement layer. Here we detect extra statements, write syntax and
 * transaction drift without mistaking catalog/privilege literals for SQL.
 */
const TRANSACTION = "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY";
const WRITE_WORDS = new Set([
  "INSERT","UPDATE","DELETE","MERGE","TRUNCATE","GRANT","REVOKE","CREATE",
  "ALTER","DROP","COPY","CALL","DO","SET","RESET","LOCK","COMMENT",
  "INTO","VACUUM","ANALYZE","REINDEX","CLUSTER","REFRESH","EXECUTE",
  "PREPARE","DEALLOCATE","COMMIT","ROLLBACK","SAVEPOINT","RELEASE",
  "DISCARD","LISTEN","UNLISTEN","NOTIFY",
]);
const SIDE_EFFECT_FUNCTIONS = new Set([
  "NEXTVAL","SETVAL","SET_CONFIG","PG_NOTIFY","PG_ADVISORY_LOCK",
  "PG_ADVISORY_LOCK_SHARED","PG_ADVISORY_XACT_LOCK","PG_ADVISORY_XACT_LOCK_SHARED",
  "PG_TRY_ADVISORY_LOCK","PG_TRY_ADVISORY_LOCK_SHARED",
  "PG_TRY_ADVISORY_XACT_LOCK","PG_TRY_ADVISORY_XACT_LOCK_SHARED",
  "PG_ADVISORY_UNLOCK","PG_ADVISORY_UNLOCK_SHARED","PG_ADVISORY_UNLOCK_ALL",
]);

type Token = { kind:"word"|"identifier"|"literal"|"symbol"; value:string };

function tokens(sql:string):Token[] {
  const result:Token[]=[];
  let i=0;
  while(i<sql.length){
    const c=sql[i]!;
    if(/\s/.test(c)){i++;continue;}
    if(sql.startsWith("--",i)){
      while(i<sql.length&&sql[i]!=="\n"&&sql[i]!=="\r")i++;
      continue;
    }
    if(sql.startsWith("/*",i)){
      let depth=1;i+=2;
      while(i<sql.length&&depth>0){
        if(sql.startsWith("/*",i)){depth++;i+=2;}
        else if(sql.startsWith("*/",i)){depth--;i+=2;}
        else i++;
      }
      assert.equal(depth,0,"unterminated SQL comment");
      continue;
    }
    if(c==="'"||c==='"'){
      const kind=c==="'"?"literal":"identifier";
      let value="",closed=false;i++;
      while(i<sql.length){
        // The metadata probes do not need backslash escapes. Refuse them
        // rather than guess server string settings or E/U& literal semantics.
        assert.notEqual(sql[i],"\\","unsupported SQL escape in metadata");
        if(sql[i]===c){
          if(sql[i+1]===c){value+=c;i+=2;continue;}
          i++;closed=true;break;
        }
        value+=sql[i++]!;
      }
      assert.ok(closed,"unterminated SQL quote");
      result.push({kind,value:kind==="identifier"?value.toUpperCase():""});
      continue;
    }
    const rest=sql.slice(i);
    const dollar=rest.match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/)?.[0];
    if(dollar){
      const end=sql.indexOf(dollar,i+dollar.length);
      assert.ok(end>=0,"unterminated dollar-quoted SQL literal");
      i=end+dollar.length;result.push({kind:"literal",value:""});continue;
    }
    const word=rest.match(/^[A-Za-z_][A-Za-z0-9_$]*/)?.[0];
    if(word){result.push({kind:"word",value:word.toUpperCase()});i+=word.length;continue;}
    const parameter=rest.match(/^\$[0-9]+/)?.[0];
    if(parameter){result.push({kind:"literal",value:""});i+=parameter.length;continue;}
    result.push({kind:"symbol",value:c});i++;
  }
  return result;
}

export function assertReadOnlyMetadataQueries(statements:readonly string[]):void {
  assert.equal(statements.length,2,"expected one read-only transaction setup and one metadata query");
  assert.equal(statements[0]?.trim(),TRANSACTION,"read-only transaction setup drift");
  const query=tokens(statements[1]!);
  if(query.at(-1)?.kind==="symbol"&&query.at(-1)?.value===";")query.pop();
  assert.ok(query[0]?.kind==="word"&&query[0].value==="SELECT","metadata query must start with SELECT");
  for(let i=0;i<query.length;i++){
    const t=query[i]!,next=query[i+1];
    assert.ok(!(t.kind==="symbol"&&t.value===";"),"multiple SQL statements");
    if(t.kind==="word"){
      assert.ok(!WRITE_WORDS.has(t.value),"non-read SQL syntax: "+t.value);
      assert.ok(!(t.value==="FOR"&&next?.kind==="word"&&["SHARE","KEY","NO"].includes(next.value)),"row lock in metadata query");
    }
    if((t.kind==="word"||t.kind==="identifier")&&next?.kind==="symbol"&&next.value==="(")
      assert.ok(!SIDE_EFFECT_FUNCTIONS.has(t.value),"side-effecting metadata function: "+t.value);
  }
}
