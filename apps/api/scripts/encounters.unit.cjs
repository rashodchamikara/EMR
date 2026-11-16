require('reflect-metadata');
const {test}=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');
const build=process.env.ENCOUNTERS_TEST_BUILD||path.join(__dirname,'../.encounters-test');
const load=p=>require(path.join(build,'src/modules/encounters',p));
const {ValidationPipe}=require('@nestjs/common');
const {EncountersService}=load('encounters.service.js');
const {EncountersRepository}=load('encounters.repository.js');
const {CreateEncounterDto,UpdateEncounterDto,EncounterStatusDto,QueryEncountersDto}=load('dto/encounter.dto.js');
const {assertEncounterTransition}=load('encounter-rules.js');
const {AppointmentsService}=require(path.join(build,'src/modules/appointments/appointments.service.js'));
const pipe=new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const org=id(1),patient=id(2),facility=id(3),lead=id(4),support=id(5),department=id(6),apptId=id(7);
const actor={userId:id(8),firstName:'Test',lastName:'Admin'};
const details=()=>({type:'OUTPATIENT',reason:' Test visit ',departmentId:department,participantIds:[support]});
const dto=(patch={})=>({...details(),requestId:id(9),patientId:patient,facilityId:facility,practitionerId:lead,...patch});
const linked=(patch={})=>({...details(),requestId:id(9),appointmentId:apptId,...patch});
const validate=(data,metatype=CreateEncounterDto)=>pipe.transform(data,{type:'body',metatype});
function fixture(){
 let state={rows:[],events:[],appointments:[],appointmentEvents:[],next:1};let locked=false;let calls=0;
 const person=practitionerId=>({id:practitionerId,membership:{user:{firstName:practitionerId===lead?'Lead':'Supporting',lastName:'Clinician'}}});
 const hydrate=row=>row?{...structuredClone(row),patient:{id:patient,firstName:'Fictional',lastName:'Patient',medicalRecordNumber:'MRN-1'},facility:{id:facility,name:'Test Clinic'},department:row.departmentId?{id:department,name:'Test Department'}:null,practitioner:person(row.practitionerId),participants:row.participantIds.map(p=>({practitionerId:p,practitioner:person(p)})),appointment:state.appointments.find(a=>a.id===row.appointmentId)??null}:null;
 const match=(r,w)=>r.organizationId===w.organizationId&&(!w.id||r.id===w.id)&&(!w.patientId||r.patientId===w.patientId)&&(!w.appointmentId||r.appointmentId===w.appointmentId)&&(!w.status||w.status.in.includes(r.status));
 const tx={
  organization:{findFirst:async({where})=>where.id===org?{id:org}:null},
  appointmentNumberSequence:{upsert:async()=>{locked=true;return {nextValue:1};}},
  encounterNumberSequence:{upsert:async()=>({nextValue:++state.next})},
  facility:{findFirst:async({where})=>where.organizationId===org&&where.id===facility?{id:facility}:null},
  patient:{findFirst:async({where})=>where.organizationId===org&&where.id===patient?{id:patient}:null},
  department:{findFirst:async({where})=>where.organizationId===org&&where.facilityId===facility&&where.id===department?{id:department}:null},
  practitioner:{count:async({where})=>where.organizationId===org&&where.membership.facilityAssignments.some.facilityId===facility?where.id.in.filter(x=>[lead,support].includes(x)).length:0},
  encounter:{
   findUnique:async({where})=>hydrate(state.rows.find(r=>r.organizationId===where.organizationId_requestId.organizationId&&r.requestId===where.organizationId_requestId.requestId)),
   findFirst:async({where})=>{assert.ok(locked);return hydrate(state.rows.find(r=>match(r,where)));},
   create:async({data})=>{const {participants,...rest}=data;const row={id:id(100+state.rows.length),version:1,endedAt:null,createdAt:new Date(),updatedAt:new Date(),...rest,participantIds:participants.create.map(p=>p.practitionerId)};state.rows.push(row);return hydrate(row);},
   update:async({where,data})=>{const r=state.rows.find(r=>r.id===where.id);const {version,participants,...rest}=data;Object.assign(r,rest);if(version)r.version+=version.increment;if(participants)r.participantIds=participants.create.map(p=>p.practitionerId);return hydrate(r);},
  },
  encounterEvent:{create:async({data})=>{state.events.push(data);return data;}},
  appointment:{
   findFirst:async({where})=>{const a=state.appointments.find(a=>a.id===where.id&&a.organizationId===where.organizationId);return a?{...a,encounter:state.rows.find(r=>r.appointmentId===a.id)??null}:null;},
   update:async({where,data})=>{const a=state.appointments.find(a=>a.id===where.id);a.status=data.status;a.version+=data.version.increment;return {...a};},
  },
  appointmentEvent:{create:async({data})=>{state.appointmentEvents.push(data);return data;}},
 };
 const db={...tx,$transaction:async(work)=>{const before=structuredClone(state);locked=false;calls++;try{return await work(tx);}catch(e){state=before;throw e;}}};
 const repo=new EncountersRepository(db);
 const addAppointment=(status='CHECKED_IN')=>{state.appointments.push({id:apptId,organizationId:org,patientId:patient,facilityId:facility,practitionerId:lead,roomId:null,number:'APT-1',status,version:2,startsAt:new Date('2099-01-01T00:00:00Z'),endsAt:new Date('2099-01-01T00:30:00Z'),type:'CONSULTATION',reason:'Test'});};
 return {service:new EncountersService(repo),repo,tx,db,state:()=>state,addAppointment,calls:()=>calls};
}
test('valid DTO trims reason',async()=>assert.equal((await validate(dto())).reason,'Test visit'));
for(const [name,patch] of Object.entries({reasonBlank:{reason:' '},reasonLong:{reason:'a'.repeat(501)},reasonNull:{reason:null},badType:{type:'INPATIENT'},participantsMissing:{participantIds:undefined},participantsNull:{participantIds:null},duplicateParticipants:{participantIds:[support,support]},tooManyParticipants:{participantIds:Array.from({length:21},(_,i)=>id(300+i))},badParticipant:{participantIds:['x']},foreignField:{organizationId:org},forgedStatus:{status:'COMPLETED'},invalidSource:{appointmentId:'x'},invalidRequestId:{requestId:'x'},nullIdentity:{patientId:null}}))test('DTO rejects '+name,async()=>assert.rejects(validate(dto(patch))));
test('update requires version',async()=>assert.rejects(validate(details(),UpdateEncounterDto)));
test('status requires version',async()=>assert.rejects(validate({status:'IN_PROGRESS'},EncounterStatusDto)));
test('query limit bounded',async()=>assert.rejects(validate({limit:101},QueryEncountersDto)));
test('walk-in creates number, snapshot and hides request fields',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);assert.equal(a.number,'ENC-00000001');assert.equal(a.status,'OPEN');assert.equal('requestHash' in a,false);assert.equal('requestId' in a,false);assert.equal(f.state().events[0].snapshot.participants[0].name,'Supporting Clinician');});
test('identical retry creates only one encounter',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);const b=await f.service.create(org,dto(),actor);assert.equal(a.id,b.id);assert.equal(f.state().events.length,1);});
test('same key different payload rejected',async()=>{const f=fixture();await f.service.create(org,dto(),actor);await assert.rejects(f.service.create(org,dto({reason:'Different'}),actor),/different visit/);});
test('walk-in missing identity rejected',async()=>{const f=fixture();await assert.rejects(async()=>f.service.create(org,dto({patientId:undefined}),actor),/Walk-ins require/);});
test('linked visit cannot override source identity',async()=>{const f=fixture();await assert.rejects(async()=>f.service.create(org,linked({patientId:patient}),actor),/omit patientId/);});
for(const field of ['patientId','facilityId','practitionerId','departmentId'])test('foreign '+field+' rejected',async()=>{const f=fixture();await assert.rejects(f.service.create(org,dto({[field]:id(99)}),actor));assert.equal(f.state().rows.length,0);});
test('lead cannot also be supporting',async()=>{const f=fixture();await assert.rejects(f.service.create(org,dto({participantIds:[lead]}),actor),/lead practitioner/);});
test('inactive or unassigned supporting practitioner rejected',async()=>{const f=fixture();f.tx.practitioner.count=async()=>1;await assert.rejects(f.service.create(org,dto(),actor),/Every practitioner/);});
test('appointment from another organization rejected',async()=>{const f=fixture();f.addAppointment();f.state().appointments[0].organizationId=id(99);await assert.rejects(f.service.create(org,linked(),actor),/not found/);});
for(const status of ['SCHEDULED','CONFIRMED','CANCELLED','NO_SHOW','COMPLETED'])test('cannot create encounter for '+status,async()=>{const f=fixture();f.addAppointment(status);await assert.rejects(f.service.create(org,linked(),actor),/Check in/);});
test('checked-in appointment creates open encounter with fixed identity',async()=>{const f=fixture();f.addAppointment();const a=await f.service.create(org,linked(),actor);assert.equal(a.patientId,patient);assert.equal(a.practitionerId,lead);assert.equal(a.status,'OPEN');assert.equal(f.state().appointments[0].status,'CHECKED_IN');});
test('already in-progress appointment starts encounter now',async()=>{const f=fixture();f.addAppointment('IN_PROGRESS');const a=await f.service.create(org,linked(),actor);assert.equal(a.status,'IN_PROGRESS');assert.ok(a.startedAt);});
test('different request for same appointment opens existing without overwriting',async()=>{const f=fixture();f.addAppointment();const a=await f.service.create(org,linked(),actor);const b=await f.service.create(org,linked({requestId:id(99),reason:'Not overwritten'}),actor);assert.equal(a.id,b.id);assert.equal(b.reason,a.reason);assert.equal(f.state().events.length,1);});
test('one active encounter per patient in organization',async()=>{const f=fixture();await f.service.create(org,dto(),actor);await assert.rejects(f.service.create(org,dto({requestId:id(99)}),actor),/already has/);});
test('audit failure rolls back creation and counter',async()=>{const f=fixture();f.tx.encounterEvent.create=async()=>{throw Error('audit failed');};await assert.rejects(f.service.create(org,dto(),actor),/audit failed/);assert.equal(f.state().rows.length,0);assert.equal(f.state().next,1);});
test('stale update rejected',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);await assert.rejects(f.service.update(org,a.id,{...details(),expectedVersion:99},actor),/changed/);});
test('update records removal of participants and department',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);const b=await f.service.update(org,a.id,{...details(),expectedVersion:a.version,participantIds:[],departmentId:null},actor);assert.equal(b.version,2);assert.equal(b.participants.length,0);assert.equal(b.departmentId,null);assert.equal(f.state().events[1].version,2);});
test('linked start and completion update both records and histories',async()=>{const f=fixture();f.addAppointment();let a=await f.service.create(org,linked(),actor);a=await f.service.status(org,a.id,{expectedVersion:a.version,status:'IN_PROGRESS'},actor);assert.equal(f.state().appointments[0].status,'IN_PROGRESS');assert.ok(a.startedAt);a=await f.service.status(org,a.id,{expectedVersion:a.version,status:'COMPLETED'},actor);assert.equal(f.state().appointments[0].status,'COMPLETED');assert.ok(a.endedAt);assert.equal(f.state().appointmentEvents.length,2);assert.equal(f.state().events.length,3);});
test('linked cancellation requires note and cancels appointment',async()=>{const f=fixture();f.addAppointment();let a=await f.service.create(org,linked(),actor);await assert.rejects(f.service.status(org,a.id,{expectedVersion:1,status:'CANCELLED'},actor),/reason/);a=await f.service.status(org,a.id,{expectedVersion:1,status:'CANCELLED',note:'Test cancellation'},actor);assert.equal(a.status,'CANCELLED');assert.equal(f.state().appointments[0].status,'CANCELLED');});
test('audit failure rolls back both lifecycle records',async()=>{const f=fixture();f.addAppointment();const a=await f.service.create(org,linked(),actor);f.tx.encounterEvent.create=async()=>{throw Error('audit failed');};await assert.rejects(f.service.status(org,a.id,{expectedVersion:1,status:'IN_PROGRESS'},actor),/audit failed/);assert.equal(f.state().appointments[0].status,'CHECKED_IN');assert.equal(f.state().rows[0].status,'OPEN');assert.equal(f.state().appointmentEvents.length,0);});
test('appointment mismatch rejected without partial status change',async()=>{const f=fixture();f.addAppointment();const a=await f.service.create(org,linked(),actor);f.state().appointments[0].status='COMPLETED';await assert.rejects(f.service.status(org,a.id,{expectedVersion:1,status:'IN_PROGRESS'},actor),/does not match/);assert.equal(f.state().rows[0].status,'OPEN');});
test('direct appointment status route cannot bypass encounter lifecycle',async()=>{const f=fixture();f.addAppointment();await f.service.create(org,linked(),actor);const service=new AppointmentsService(f.db);await assert.rejects(service.status(org,apptId,{expectedVersion:2,status:'IN_PROGRESS'},actor),/Manage its lifecycle/);});
test('completed encounter cannot be edited or reopened',async()=>{const f=fixture();let a=await f.service.create(org,dto(),actor);a=await f.service.status(org,a.id,{expectedVersion:1,status:'IN_PROGRESS'},actor);a=await f.service.status(org,a.id,{expectedVersion:2,status:'COMPLETED'},actor);await assert.rejects(f.service.update(org,a.id,{...details(),expectedVersion:3},actor),/Closed encounters/);await assert.rejects(f.service.status(org,a.id,{expectedVersion:3,status:'OPEN'},actor),/Cannot change/);});
test('cannot skip open to completed or cancel in-progress',()=>{assert.throws(()=>assertEncounterTransition('OPEN','COMPLETED'),/Cannot change/);assert.throws(()=>assertEncounterTransition('IN_PROGRESS','CANCELLED','x'),/Cannot change/);});
test('closed visit permits new walk-in for same patient',async()=>{const f=fixture();let a=await f.service.create(org,dto(),actor);await f.service.status(org,a.id,{expectedVersion:a.version,status:'CANCELLED',note:'x'},actor);const b=await f.service.create(org,dto({requestId:id(99)}),actor);assert.notEqual(b.id,a.id);});
test('cross-organization edit cannot find encounter',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);f.tx.organization.findFirst=async()=>({id:id(99)});await assert.rejects(f.service.update(id(99),a.id,{...details(),expectedVersion:1},actor),/not found/);});
test('bounded transaction retries return conflict',async()=>{const f=fixture();let calls=0;f.db.$transaction=async()=>{calls++;throw Object.assign(Error('deadlock'),{code:'P2034'});};await assert.rejects(f.service.create(org,dto(),actor),/Concurrent/);assert.equal(calls,3);});
test('partial date filter rejected',()=>{const f=fixture();assert.throws(()=>f.service.list(org,{from:'2099-01-01T00:00:00Z',page:1,limit:20}),/both/);});
test('overlong date filter rejected',()=>{const f=fixture();assert.throws(()=>f.service.list(org,{from:'2099-01-01T00:00:00Z',to:'2101-01-01T00:00:00Z',page:1,limit:20}),/366/);});
test('list always includes organization and requested patient filter',async()=>{const f=fixture();let captured;f.repo.list=async w=>{captured=w;return {data:[],meta:{}};};await f.service.list(org,{patientId:patient,page:1,limit:20});assert.equal(captured.organizationId,org);assert.equal(captured.patientId,patient);});
const {Reflector}=require('@nestjs/core');
const {PermissionsGuard}=require(path.join(build,'src/modules/auth/guards/permissions.guard.js'));
const {OrganizationContextGuard}=require(path.join(build,'src/modules/auth/guards/organization-context.guard.js'));
const {EncountersController}=load('encounters.controller.js');
function context(method,permissions,requested=org,roles=['ORG_ADMIN']){return {getHandler:()=>EncountersController.prototype[method],getClass:()=>EncountersController,switchToHttp:()=>({getRequest:()=>({params:{organizationId:requested},user:{permissions,organizationId:org,roles}})})};}
test('every encounter endpoint requires read permission',()=>{const guard=new PermissionsGuard(new Reflector());for(const method of ['facilities','resources','patients','appointments','context','list','one','create','update','status'])assert.throws(()=>guard.canActivate(context(method,[])),/permission/);});
test('write endpoints require their write grant as well as read',()=>{const guard=new PermissionsGuard(new Reflector());for(const [method,grant] of [['create','encounters.create'],['update','encounters.update'],['status','encounters.update']]){assert.throws(()=>guard.canActivate(context(method,['encounters.read'])),/permission/);assert.throws(()=>guard.canActivate(context(method,[grant])),/permission/);assert.equal(guard.canActivate(context(method,['encounters.read',grant])),true);}});
test('organization guard denies another tenant and preserves existing system-admin exception',()=>{const guard=new OrganizationContextGuard();assert.equal(guard.canActivate(context('list',['encounters.read'])),true);assert.throws(()=>guard.canActivate(context('list',['encounters.read'],id(99))),/outside/);assert.equal(guard.canActivate(context('list',['encounters.read'],id(99),['SYSTEM_ADMIN'])),true);});
