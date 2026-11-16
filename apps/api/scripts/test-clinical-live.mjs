import assert from 'node:assert/strict';
const base=(process.env.EMR_API_URL??'http://localhost:3000/api/v1').replace(/\/$/,'');
const org=process.env.EMR_ORG_ID,encounter=process.env.EMR_ENCOUNTER_ID;
if(!org||!encounter||!process.env.EMR_EMAIL||!process.env.EMR_PASSWORD)throw Error('Set EMR_ORG_ID, EMR_ENCOUNTER_ID, EMR_EMAIL and EMR_PASSWORD. See TESTING.md.');
let token='';
async function request(path,method='GET',body){
 const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined});
 const value=await response.json().catch(()=>null);return {status:response.status,value};
}
async function ok(path,method='GET',body){const r=await request(path,method,body);assert.ok(r.status>=200&&r.status<300,`${method} ${path}: ${r.status} ${r.value?.message??''}`);return r.value;}
const login=await ok('/auth/login','POST',{email:process.env.EMR_EMAIL,password:process.env.EMR_PASSWORD});token=login.accessToken;
const session=await ok('/auth/switch-organization','POST',{organizationId:org});token=session.accessToken;
for(const permission of ['encounters.read','clinical.read','clinical.write','clinical.sign'])assert.ok(session.user.permissions.includes(permission),`Missing ${permission}`);
const visit=await ok(`/organizations/${org}/encounters/${encounter}`);
assert.ok(['IN_PROGRESS','COMPLETED'].includes(visit.status),'Use a started/completed fictional encounter.');
const path=`/organizations/${org}/encounters/${encounter}/clinical`;
assert.equal(await ok(path),null,'STOP: this encounter already has clinical documentation. Use a fresh fictional encounter.');
const content={expectedVersion:0,subjective:'AUTOMATED TEST — fictional symptoms',objective:'AUTOMATED TEST — fictional findings',assessment:'AUTOMATED TEST — no clinical meaning',plan:'AUTOMATED TEST — no treatment recommendation',diagnoses:[{description:'Fictional test diagnosis',system:'FREE_TEXT',code:'',certainty:'PROVISIONAL',primary:true}]};
const race=await Promise.all([request(path,'PUT',content),request(path,'PUT',content)]);
assert.equal(race.filter(r=>r.status===200).length,1,'Exactly one create should succeed.');assert.equal(race.filter(r=>r.status===409).length,1,'Other concurrent create must conflict.');
let doc=await ok(path);assert.equal(doc.version,1);assert.equal(doc.revisions.length,1);
assert.equal((await request(path,'PUT',content)).status,409,'Stale version must be rejected.');
assert.equal((await request(path,'PUT',{...content,expectedVersion:1,plan:null})).status,400,'Null plan must be rejected.');
doc=await ok(`${path}/sign`,'POST',{expectedVersion:doc.version});assert.equal(doc.status,'SIGNED');assert.equal(doc.signedByUserId,session.user.userId);
assert.equal((await request(path,'PUT',{...content,expectedVersion:doc.version})).status,409,'Signed draft edit must be rejected.');
const original=doc.revisions.find(r=>r.action==='SIGNED');assert.ok(original);
doc=await ok(`${path}/amend`,'POST',{...content,expectedVersion:doc.version,plan:'AUTOMATED TEST amended plan',reason:'Automated test correction'});assert.equal(doc.status,'AMENDED');assert.equal(doc.revisions.find(r=>r.action==='SIGNED').snapshot.plan,original.snapshot.plan);
if(process.env.EMR_OTHER_ORG_ID)assert.ok([403,404].includes((await request(`/organizations/${process.env.EMR_OTHER_ORG_ID}/encounters/${encounter}/clinical`)).status),'Cross-organization access must fail.');
if(process.env.EMR_MARK_ERROR==='YES'){
 assert.ok(session.user.permissions.includes('clinical.error'),'Need clinical.error for terminal error test.');
 doc=await ok(`${path}/entered-in-error`,'POST',{expectedVersion:doc.version,reason:'Automated fixture entered in error'});assert.equal(doc.status,'ENTERED_IN_ERROR');
}
console.log(`PASS: concurrent draft creation, stale edit, validation, signing, signed-write protection, amendment history. Encounter ${encounter}; final version ${doc.version}, status ${doc.status}. Test records retained.`);
