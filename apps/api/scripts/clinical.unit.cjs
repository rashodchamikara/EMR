require('reflect-metadata');
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'../.clinical-test/src/modules/clinical');
const {ClinicalService}=require(path.join(root,'clinical.service.js'));
const {ClinicalController}=require(path.join(root,'clinical.controller.js'));
const {EncountersRepository}=require(path.join(root,'../encounters/encounters.repository.js'));
const {ClinicalContentDto,ClinicalVersionDto,ClinicalReasonDto,ClinicalAmendmentDto}=require(path.join(root,'clinical.dto.js'));
const {validateClinicalContent,assertClinicalAction}=require(path.join(root,'clinical-rules.js'));
const {ValidationPipe}=require('@nestjs/common');
const pipe=new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true});
const body=(patch={})=>({expectedVersion:0,subjective:'Test symptoms',objective:'Test observations',assessment:'Test assessment',plan:'Test plan',diagnoses:[{description:'Fictional diagnosis',system:'FREE_TEXT',code:'',certainty:'PROVISIONAL',primary:true}],...patch});
const validate=(data,type=ClinicalContentDto)=>pipe.transform(data,{type:'body',metatype:type});
const actor={userId:'user',firstName:'Test',lastName:'Clinician'};
function fixture(){
 let state={document:null,revisions:[]};let failAudit=false,eligible=true;let status='IN_PROGRESS';let queue=Promise.resolve();
 const tx={
  encounter:{findFirst:async({where})=>where.organizationId==='org'&&where.id==='visit'?{id:'visit',organizationId:'org',status,practitionerId:'lead',facilityId:'facility',participants:[{practitionerId:'support'}]}:null},
  practitioner:{findFirst:async({where})=>{assert.equal(where.organizationId,'org');assert.equal(where.membership.userId,actor.userId);assert.equal(where.membership.facilityAssignments.some.facilityId,'facility');assert.deepEqual(where.id.in,['lead','support']);assert.equal(where.membership.status,'ACTIVE');assert.equal(where.status,'ACTIVE');return eligible?{id:'lead'}:null;}},
  clinicalDocument:{
   findUnique:async()=>structuredClone(state.document),
   findUniqueOrThrow:async()=>({...structuredClone(state.document),revisions:structuredClone(state.revisions).reverse()}),
   create:async({data})=>{state.document={id:'doc',version:1,status:'DRAFT',signedAt:null,signedByName:null,signedByUserId:null,...structuredClone(data)};return structuredClone(state.document);},
   update:async({data})=>{const {version,...rest}=data;state.document={...state.document,...structuredClone(rest),version:state.document.version+version.increment};return structuredClone(state.document);},
  },
  clinicalRevision:{create:async({data})=>{if(failAudit)throw Error('audit failure');state.revisions.push(structuredClone(data));return data;}}
 };
 const repo={db:tx,transaction:(_org,work)=>{const p=queue.then(async()=>{const before=structuredClone(state);try{return await work(tx);}catch(e){state=before;throw e;}});queue=p.catch(()=>{});return p;}};
 return {service:new ClinicalService(repo),state:()=>state,setStatus:v=>status=v,failAudit:()=>failAudit=true,setEligible:v=>eligible=v};
}
test('DTO trims clinical text',async()=>assert.equal((await validate(body({assessment:'  hello  '}))).assessment,'hello'));
for(const [name,patch] of Object.entries({missingVersion:{expectedVersion:undefined},nullVersion:{expectedVersion:null},stringVersion:{expectedVersion:'1'},negativeVersion:{expectedVersion:-1},fractionVersion:{expectedVersion:1.1},longText:{plan:'a'.repeat(10001)},nullText:{subjective:null},missingText:{objective:undefined},missingDiagnoses:{diagnoses:undefined},nullDiagnoses:{diagnoses:null},tooManyDiagnoses:{diagnoses:Array(31).fill(body().diagnoses[0])},unknownField:{signedByUserId:'forged'},unknownStatus:{status:'SIGNED'},badNested:{diagnoses:[{...body().diagnoses[0],primary:'true'}]},badCertainty:{diagnoses:[{...body().diagnoses[0],certainty:'X'}]},blankDescription:{diagnoses:[{...body().diagnoses[0],description:'  '}]}}))test('DTO rejects '+name,async()=>assert.rejects(validate(body(patch))));
test('reason must be nonblank and five chars',async()=>{await assert.rejects(validate({expectedVersion:1,reason:'    '},ClinicalReasonDto));await assert.rejects(validate({...body(),reason:'no'},ClinicalAmendmentDto));});
test('sign rejects forged signature data',async()=>assert.rejects(validate({expectedVersion:1,signedAt:'2099-01-01'},ClinicalVersionDto)));
test('multiple primary diagnoses rejected',()=>assert.throws(()=>validateClinicalContent(body({diagnoses:[...body().diagnoses,{...body().diagnoses[0],description:'second'}]})),/one primary/));
test('ruled out primary rejected',()=>assert.throws(()=>validateClinicalContent(body({diagnoses:[{...body().diagnoses[0],certainty:'RULED_OUT'}]})),/ruled-out/));
test('ICD10 needs a code',()=>assert.throws(()=>validateClinicalContent(body({diagnoses:[{...body().diagnoses[0],system:'ICD10'}]})),/code/));
test('free text cannot contain code',()=>assert.throws(()=>validateClinicalContent(body({diagnoses:[{...body().diagnoses[0],code:'X'}]})),/empty code/));
test('duplicate descriptions case-insensitive',()=>assert.throws(()=>validateClinicalContent(body({diagnoses:[...body().diagnoses,{...body().diagnoses[0],description:'FICTIONAL DIAGNOSIS',primary:false}]})),/Duplicate/));
test('signature requires assessment and plan',()=>{for(const k of ['assessment','plan'])assert.throws(()=>validateClinicalContent(body({[k]:' '}),true),/required/);});
test('signature requires primary for active diagnoses',()=>assert.throws(()=>validateClinicalContent(body({diagnoses:[{...body().diagnoses[0],primary:false}]}),true),/primary/));
test('signature permits no diagnoses',()=>validateClinicalContent(body({diagnoses:[]}),true));
test('draft save creates one atomic snapshot',async()=>{const f=fixture();const r=await f.service.save('org','visit',body(),actor);assert.equal(r.version,1);assert.equal(r.revisions[0].snapshot.assessment,'Test assessment');});
test('foreign organization cannot read or write',async()=>{const f=fixture();await assert.rejects(f.service.read('other','visit'),/not found/);await assert.rejects(f.service.save('other','visit',body(),actor),/not found/);assert.equal(f.state().document,null);});
test('missing encounter rejected',async()=>assert.rejects(fixture().service.read('org','other'),/not found/));
test('cancelled encounter refuses save',async()=>{const f=fixture();f.setStatus('CANCELLED');await assert.rejects(f.service.save('org','visit',body(),actor),/read-only/);});
test('completed encounter permits late draft',async()=>{const f=fixture();f.setStatus('COMPLETED');assert.equal((await f.service.save('org','visit',body(),actor)).status,'DRAFT');});
test('stale writes preserve saved content',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);await assert.rejects(f.service.save('org','visit',body({plan:'stale'}),actor),/changed/);assert.equal(f.state().document.plan,'Test plan');});
test('parallel creates produce one draft',async()=>{const f=fixture();const out=await Promise.allSettled([f.service.save('org','visit',body(),actor),f.service.save('org','visit',body(),actor)]);assert.equal(out.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.state().revisions.length,1);});
test('sign checks care team identity',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);f.setEligible(false);await assert.rejects(f.service.sign('org','visit',{expectedVersion:1},actor),/care team/);assert.equal(f.state().document.status,'DRAFT');});
test('sign before visit starts rejected',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);f.setStatus('OPEN');await assert.rejects(f.service.sign('org','visit',{expectedVersion:1},actor),/Start/);});
test('sign records actor and immutable revision',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);const r=await f.service.sign('org','visit',{expectedVersion:1},actor);assert.equal(r.signedByUserId,'user');assert.equal(r.status,'SIGNED');assert.equal(r.revisions[1].snapshot.status,'DRAFT');assert.ok(r.signedAt instanceof Date);});
test('signed record cannot use draft update',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);await f.service.sign('org','visit',{expectedVersion:1},actor);await assert.rejects(f.service.save('org','visit',body({expectedVersion:2}),actor),/amendment/);});
test('amendment retains original signature and diagnosis',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);await f.service.sign('org','visit',{expectedVersion:1},actor);const r=await f.service.amend('org','visit',{...body({expectedVersion:2,plan:'Corrected plan',diagnoses:[]}),reason:'Correction after review'},actor);assert.equal(r.status,'AMENDED');assert.equal(r.revisions[0].reason,'Correction after review');assert.equal(r.revisions[1].snapshot.plan,'Test plan');assert.equal(r.revisions[1].snapshot.diagnoses.length,1);});
test('amendment requires eligible signer',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);await f.service.sign('org','visit',{expectedVersion:1},actor);f.setEligible(false);await assert.rejects(f.service.amend('org','visit',{...body({expectedVersion:2}),reason:'Reviewed correction'},actor),/care team/);});
test('entered in error retains data and is terminal',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);const r=await f.service.error('org','visit',{expectedVersion:1,reason:'Wrong encounter selected'},actor);assert.equal(r.status,'ENTERED_IN_ERROR');assert.equal(r.assessment,'Test assessment');await assert.rejects(f.service.save('org','visit',body({expectedVersion:2}),actor));});
test('audit failure rolls back write',async()=>{const f=fixture();await f.service.save('org','visit',body(),actor);f.failAudit();await assert.rejects(f.service.sign('org','visit',{expectedVersion:1},actor),/audit failure/);assert.equal(f.state().document.status,'DRAFT');assert.equal(f.state().document.version,1);assert.equal(f.state().revisions.length,1);});
test('stale signature rejected',()=>assert.throws(()=>assertClinicalAction('DRAFT','SIGN',2,1),/changed/));
test('missing document cannot be signed',()=>assert.throws(()=>assertClinicalAction(undefined,'SIGN',0,0),/saved draft/));
test('draft cannot be amended',()=>assert.throws(()=>assertClinicalAction('DRAFT','AMEND',1,1),/signed record/));
test('clinical controller requires explicit permissions',()=>{for(const [method,permission] of Object.entries({read:'clinical.read',save:'clinical.write',sign:'clinical.sign',amend:'clinical.sign',error:'clinical.error'})){const metadata=Reflect.getMetadataKeys(ClinicalController.prototype[method]).map(k=>Reflect.getMetadata(k,ClinicalController.prototype[method]));assert.ok(metadata.some(v=>Array.isArray(v)&&v.includes(permission)&&v.includes('encounters.read')));}});
test('repository locks shared sequence before work',async()=>{const events=[];const tx={organization:{findFirst:async()=>({id:'org'})},appointmentNumberSequence:{upsert:async()=>events.push('lock')}};const repo=new EncountersRepository({$transaction:async(fn,options)=>{assert.equal(options.isolationLevel,'Serializable');return fn(tx);}});await repo.transaction('org',async()=>events.push('write'));assert.deepEqual(events,['lock','write']);});
