/** Synthetic GitHub records and protected environment only. Never issue or
 * authenticate a real approval. */
import {createHash} from "node:crypto";
const hash=x=>createHash("sha256").update(x).digest("hex");
export function syntheticApprovalFixture(provision,p,now){
  const at=d=>new Date(now+d).toISOString();
  const {ULC_N4_SIGNING_GRANT:grantJson,ULC_N4_SIGNING_GRANT_SHA256:grantSha256,...environment}=provision.environment;
  const owner={id:237611517,login:"martinirrgeher-cloud",type:"User"},repo={id:1331284462,full_name:"martinirrgeher-cloud/appbasis"};
  const api="https://api.github.com/repos/"+repo.full_name,issueNumber=990001,issueId=12345678,commentId=12345679;
  const channel={format:"ulc-n44g-approval-channel-v1",repositoryId:repo.id,ownerId:owner.id,ownerLogin:owner.login,
    issueId,issueNumber,intentSha256:environment.ULC_N4_SIGNING_INTENT_SHA256};
  environment.ULC_N4_SIGNING_APPROVAL_CHANNEL=JSON.stringify(channel);
  environment.ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256=hash(environment.ULC_N4_SIGNING_APPROVAL_CHANNEL);
  const issue={id:issueId,number:issueNumber,url:api+"/issues/"+issueNumber,repository_url:api,state:"open",locked:true,user:owner,comments:1};
  const comment={id:commentId,url:api+"/issues/comments/"+commentId,issue_url:issue.url,user:owner,author_association:"OWNER",performed_via_github_app:null,
    created_at:at(0),updated_at:at(0),body:"ULC_N4_SIGNING_APPROVAL_V1\n"+JSON.stringify({format:"ulc-n44g-owner-approval-v1",grantJson,grantSha256})};
  const active=s=>({run:{id:s.runId,workflow_id:s.rule.workflowId,event:s.rule.event,head_sha:s.identity.controllerSha,
    head_branch:"main",path:s.identity.workflowPath,repository:repo,head_repository:repo,actor:{login:s.rule.actor},triggering_actor:{login:s.rule.actor},
    run_attempt:1,status:"in_progress",conclusion:null,created_at:at(-10000),updated_at:at(-1000)},
    inventory:{total_count:1,jobs:[{id:s.runId+100,name:s.signingJob,run_id:s.runId,run_attempt:1,head_sha:s.identity.controllerSha,
      status:"in_progress",conclusion:null,started_at:at(-9000),completed_at:null,steps:[
        {name:s.rule.jobs[0].steps[0],number:1,status:"completed",conclusion:"success",started_at:at(-8999),completed_at:at(-7000)},
        {name:s.signingStep,number:2,status:"in_progress",conclusion:null,started_at:at(-5000),completed_at:null}]}]}});
  return {environment,firstIssue:structuredClone(issue),firstComments:[structuredClone(comment)],directComment:structuredClone(comment),
    lastIssue:structuredClone(issue),lastComments:[structuredClone(comment)],records:{legacy:active(p.legacySigner),build:active(p.buildSigner)},now};
}
