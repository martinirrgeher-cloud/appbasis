import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyV28MigrationSource,planV28Acl,V28_ROLES,assertV28EffectiveAcl,V28_EXPORT_SQL,V28_RETENTION_SQL,V28_CATALOG_SQL,V28_INTEGRITY_SQL,v28AdmissionStatus} from './ulc-linz-v28-admission-candidate.mjs';
test('pins SQL and remains blocked even when given invented evidence',()=>{
 assert.equal(verifyV28MigrationSource().postTables,82);
 assert.throws(()=>verifyV28MigrationSource(Buffer.from('SELECT 1')),/drift/);
 assert.deepEqual(v28AdmissionStatus({review:true,ci:true,acl:true}),v28AdmissionStatus());
 assert.equal(v28AdmissionStatus().allowsRelease,false);assert.equal(v28AdmissionStatus().allowsMigration,false);assert.equal(v28AdmissionStatus().allowsRestorePromotion,false);
});
test('ACL plan only targets the V28 table and restricts redaction to actor column',()=>{
 const p=planV28Acl();assert.equal(p.automaticApply,false);assert.equal(p.statements.length,5);
 assert.ok(p.statements.every(s=>s.includes('public.ulc_linz_athlete_module_delegation')));
 assert.match(p.statements[4],/GRANT UPDATE \(actor_principal_id\)/);assert.ok(!p.statements.join(' ').includes('WITH GRANT OPTION'));
});
const rights={[V28_ROLES.runtime]:['SELECT','INSERT'],[V28_ROLES.backup]:['SELECT'],[V28_ROLES.retention]:['SELECT','DELETE'],public:[]};
function matrix(){const t=[],c=[];for(const [role,allowed] of Object.entries(rights)){
 for(const privilege of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'])t.push({role,privilege,allowed:allowed.includes(privilege),grantable:false});
 for(const attname of ['identity_id','organization_id','module_key','revision','role_revision','state','level','scope','actor_principal_id','created_at'])for(const privilege of ['SELECT','INSERT','UPDATE','REFERENCES'])c.push({role,attname,privilege,allowed:allowed.includes(privilege)||(role===V28_ROLES.retention&&attname==='actor_principal_id'&&privilege==='UPDATE'),grantable:false});
 }return [t,c];}
test('ACL matrix rejects missing, duplicate, public, column update and grant-option drift',()=>{
 assert.equal(assertV28EffectiveAcl(...matrix()),true);
 for(const change of [([t])=>t.pop(),([t])=>t[1]=t[0],([t])=>t.find(r=>r.role==='public'&&r.privilege==='SELECT').allowed=true,([t])=>t[0].grantable=true,([,c])=>c.find(r=>r.role===V28_ROLES.retention&&r.attname==='scope'&&r.privilege==='UPDATE').allowed=true,([,c])=>c.find(r=>r.role===V28_ROLES.runtime&&r.attname==='actor_principal_id'&&r.privilege==='UPDATE').allowed=true]){
  const m=matrix();change(m);assert.throws(()=>assertV28EffectiveAcl(...m),/ACL/);
 }
});
test('privacy SQL requires tenant and account, retains newest revision and excludes actor from export',()=>{
 assert.match(V28_EXPORT_SQL,/organization_id=\$1 AND identity_id=\$2/);assert.doesNotMatch(V28_EXPORT_SQL,/actor_principal_id/);
 assert.match(V28_RETENTION_SQL,/interval '12 months'/);assert.match(V28_RETENTION_SQL,/n.module_key=d.module_key AND n.revision>d.revision/);assert.match(V28_RETENTION_SQL,/NOT EXISTS/);assert.match(V28_RETENTION_SQL,/SET actor_principal_id=NULL/);
 assert.match(V28_INTEGRITY_SQL,/m.organization_id=d.organization_id/);assert.match(V28_CATALOG_SQL,/pg_get_constraintdef/);assert.match(V28_CATALOG_SQL,/pg_get_indexdef/);
});
import {inspectV28ReadOnly,V28_ROLE_FENCE_SQL,V28_DIRECT_ACL_SQL,V28_ACL_SQL,V28_COLUMN_ACL_SQL} from './ulc-linz-v28-admission-candidate.mjs';
function probe(phase,overrides={}){
 const calls=[];const [t,c]=matrix();return {calls,tx:{async unsafe(sql){calls.push(sql);if(sql==='SHOW transaction_read_only')return [{transaction_read_only:overrides.mode??'on'}];if(sql===V28_ROLE_FENCE_SQL)return [{ready:overrides.roles??true}];if(sql.includes('FROM pg_tables'))return [{tables:overrides.tables??(phase==='pre'?81:82),present:phase==='post'}];if(sql===V28_DIRECT_ACL_SQL)return [{ready:overrides.direct??true}];if(sql===V28_ACL_SQL)return t;if(sql===V28_COLUMN_ACL_SQL)return c;if(sql===V28_INTEGRITY_SQL)return [{tenant_bound:overrides.tenant??true,revisions_valid:true}];if(sql===V28_CATALOG_SQL)return [{catalog:'synthetic catalog only'}];throw Error('unexpected query');}}};
}
test('read-only diagnostic fails closed; no migration or release authorization from observed metadata',async()=>{
 for(const phase of ['pre','post']){const f=probe(phase);const result=await inspectV28ReadOnly(f.tx,{phase});assert.equal(result.allowsRelease,false);assert.equal(result.allowsMigration,false);assert.equal(result.tables,phase==='pre'?81:82);assert.ok(f.calls.every(s=>/^(SHOW|SELECT)/.test(s)));}
 for(const options of [{mode:'off'},{roles:false},{tables:83},{direct:false},{tenant:false}])await assert.rejects(inspectV28ReadOnly(probe('post',options).tx,{phase:'post'}),/STOP/);
});
import {candidateV28Inventory,assertV28ExactTableInventory,V28_TABLE} from './ulc-linz-v28-admission-candidate.mjs';
test('backup/restore candidate requires exact names, not simply 82 relations',()=>{
 const v27={version:27,tableCount:81,tables:Array.from({length:81},(_,i)=>'synthetic_'+i)};
 const c=candidateV28Inventory(v27);assert.equal(c.tableCount,82);assert.ok(c.tables.includes(V28_TABLE));assert.equal(assertV28ExactTableInventory(c,[...c.tables].reverse()),true);
 assert.throws(()=>assertV28ExactTableInventory(c,[...c.tables.slice(1),'foreign_table']),/drift/);
 assert.throws(()=>candidateV28Inventory({...v27,tables:[...v27.tables.slice(1),V28_TABLE]}),/invalid/);
});
