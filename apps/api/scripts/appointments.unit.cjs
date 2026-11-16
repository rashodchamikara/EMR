require('reflect-metadata');
const {test}=require('node:test');const assert=require('node:assert/strict');
const path=require('node:path');
const build=process.env.APPOINTMENTS_TEST_BUILD || path.join(__dirname,'../.appointments-test');
const load=(p)=>require(path.join(build,'src/modules/appointments',p));
const {ValidationPipe}=require('@nestjs/common');
const {AppointmentsService}=load('appointments.service.js');
const {CreateAppointmentDto,AppointmentQueryDto,AppointmentStatusDto}=load('dto/appointment.dto.js');
const {slot,assertTransition}=load('appointment-rules.js');
const pipe=new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true});
const uuid=(n)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const org=uuid(1),patient=uuid(2),practitioner=uuid(3),facility=uuid(4),room=uuid(5);
const actor={userId:uuid(6),firstName:'Test',lastName:'Admin'};
const dto=(patch={})=>({facilityId:facility,patientId:patient,practitionerId:practitioner,roomId:room,startsAt:'2099-10-20T09:00:00+05:30',durationMinutes:30,type:'CONSULTATION',requestId:uuid(7),...patch});
const validate=(d,t=CreateAppointmentDto)=>pipe.transform(d,{type:'body',metatype:t});
function fixture(){
 let state={rows:[],events:[],next:1};let locked=false;
 const tx={
  availabilityEntry:{findMany:async()=>[{kind:"AVAILABLE",startsAt:new Date("2099-01-01T00:00:00Z"),endsAt:new Date("2100-01-01T00:00:00Z")}]},
  organization:{findFirst:async({where})=>where.id===org?{id:org}:null},
  appointmentNumberSequence:{upsert:async()=>{locked=true;return {nextValue:state.next};},update:async()=>({nextValue:++state.next})},
  facility:{findFirst:async({where})=>where.id===facility&&where.organizationId===org?{id:facility}:null},
  patient:{findFirst:async({where})=>where.id===patient&&where.organizationId===org?{id:patient}:null},
  practitioner:{findFirst:async({where})=>where.id===practitioner&&where.organizationId===org&&where.membership.facilityAssignments.some.facilityId===facility?{id:practitioner}:null},
  room:{findFirst:async({where})=>where.id===room&&where.organizationId===org&&where.facilityId===facility?{id:room}:null},
  appointment:{
   findUnique:async({where})=>state.rows.find(r=>r.organizationId===where.organizationId_requestId.organizationId&&r.requestId===where.organizationId_requestId.requestId)??null,
   findFirst:async({where})=>{assert.ok(locked);return state.rows.find(r=>{
    if(r.organizationId!==where.organizationId)return false;
    if(typeof where.id==='string')return r.id===where.id;
    return r.id!==where.id?.not && !where.status.notIn.includes(r.status)&&r.startsAt<where.startsAt.lt&&r.endsAt>where.endsAt.gt&&where.OR.some(o=>Object.entries(o).every(([k,v])=>r[k]===v));
   })??null;},
   create:async({data})=>{const row={id:uuid(100+state.rows.length),status:'SCHEDULED',version:1,checkedInAt:null,createdAt:new Date(),updatedAt:new Date(),...data};state.rows.push(row);return row;},
   update:async({where,data})=>{const row=state.rows.find(r=>r.id===where.id);const {version,...rest}=data;Object.assign(row,rest);if(version)row.version+=version.increment;return row;},
  },
  appointmentEvent:{create:async({data})=>{state.events.push(data);return data;}}
 };
 const prisma={...tx,$transaction:async(work)=>{const before=structuredClone(state);locked=false;try{return await work(tx);}catch(e){state=before;throw e;}}};
 return {service:new AppointmentsService(prisma),tx,prisma,state:()=>state};
}
test('DTO accepts offset timestamp and nullable optional room',async()=>assert.equal((await validate(dto({roomId:null}))).roomId,null));
for(const [name,patch] of Object.entries({timezoneMissing:{startsAt:'2099-10-20T09:00:00'},badDate:{startsAt:'2099-02-30T09:00:00Z'},badUuid:{patientId:'other'},durationNull:{durationMinutes:null},durationString:{durationMinutes:'30'},durationShort:{durationMinutes:4},durationLong:{durationMinutes:481},durationFraction:{durationMinutes:5.5},typeNull:{type:null},typeInvalid:{type:'bad'},statusForged:{status:'COMPLETED'},orgForged:{organizationId:uuid(9)},tooLongReason:{reason:'x'.repeat(501)},missingRequestId:{requestId:undefined}}))test('validation rejects '+name,async()=>assert.rejects(validate(dto(patch))));
test('query rejects invalid pagination',async()=>assert.rejects(validate({from:'2099-01-01T00:00:00Z',to:'2099-01-02T00:00:00Z',limit:1000},AppointmentQueryDto)));
test('status requires optimistic version',async()=>assert.rejects(validate({status:'CANCELLED'},AppointmentStatusDto)));
test('past booking rejected',()=>assert.throws(()=>slot('2000-01-01T00:00:00Z',30),/future/));
test('offset converted to UTC and duration calculated',()=>{const t=slot(dto().startsAt,30);assert.equal(t.startsAt.toISOString(),'2099-10-20T03:30:00.000Z');assert.equal(t.endsAt.toISOString(),'2099-10-20T04:00:00.000Z');});
test('creates number and event atomically and hides idempotency fields',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);assert.equal(a.number,'APT-00000001');assert.equal(f.state().events.length,1);assert.equal('requestHash' in a,false);assert.equal('requestId' in a,false);assert.equal(f.state().events[0].actorUserId,actor.userId);});
test('same request retries return same booking and one event',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);const b=await f.service.create(org,dto(),actor);assert.equal(a.id,b.id);assert.equal(f.state().rows.length,1);assert.equal(f.state().events.length,1);});
test('reused key with changed payload rejected',async()=>{const f=fixture();await f.service.create(org,dto(),actor);await assert.rejects(f.service.create(org,dto({durationMinutes:40}),actor),/different booking/);});
test('audit failure rolls booking and sequence back',async()=>{const f=fixture();f.tx.appointmentEvent.create=async()=>{throw new Error('audit failure');};await assert.rejects(f.service.create(org,dto(),actor),/audit failure/);assert.equal(f.state().rows.length,0);assert.equal(f.state().next,1);});
for(const field of ['patientId','practitionerId','roomId','facilityId'])test('reject foreign '+field,async()=>{const f=fixture();await assert.rejects(f.service.create(org,dto({[field]:uuid(90)}),actor));assert.equal(f.state().rows.length,0);});
test('inactive practitioner or missing assignment rejected',async()=>{const f=fixture();f.tx.practitioner.findFirst=async()=>null;await assert.rejects(f.service.create(org,dto(),actor),/active staff/);});
for(const resource of ['patientId','practitionerId','roomId'])test('overlap independently detected for '+resource,async()=>{const f=fixture();f.state().rows.push({...dto(),id:uuid(20),requestId:uuid(99),organizationId:org,patientId:uuid(30),practitionerId:uuid(31),roomId:uuid(32),[resource]:dto()[resource],startsAt:new Date('2099-10-20T03:40:00Z'),endsAt:new Date('2099-10-20T04:10:00Z'),status:'SCHEDULED'});await assert.rejects(f.service.create(org,dto(),actor),/overlapping/);});
test('adjacent appointments permitted',async()=>{const f=fixture();await f.service.create(org,dto(),actor);await f.service.create(org,dto({requestId:uuid(8),startsAt:'2099-10-20T04:00:00Z'}),actor);assert.equal(f.state().rows.length,2);});
for(const status of ['CANCELLED','NO_SHOW'])test(status+' releases scheduled slot',async()=>{const f=fixture();await f.service.create(org,dto(),actor);f.state().rows[0].status=status;await f.service.create(org,dto({requestId:uuid(8)}),actor);assert.equal(f.state().rows.length,2);});
test('completed appointment retains occupied interval',async()=>{const f=fixture();await f.service.create(org,dto(),actor);f.state().rows[0].status='COMPLETED';await assert.rejects(f.service.create(org,dto({requestId:uuid(8)}),actor),/overlapping/);});
test('stale edit blocked and no extra event',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);await assert.rejects(f.service.update(org,a.id,{...dto(),expectedVersion:9},actor),/changed/);assert.equal(f.state().events.length,1);});
test('reschedule excludes itself and resets confirmation',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);f.state().rows[0].status='CONFIRMED';const b=await f.service.update(org,a.id,{...dto(),expectedVersion:1},actor);assert.equal(b.status,'SCHEDULED');assert.equal(b.version,2);});
test('patient immutable on reschedule',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);await assert.rejects(f.service.update(org,a.id,{...dto({patientId:uuid(9)}),expectedVersion:1},actor),/Patient cannot/);});
test('scheduled -> checked in -> in progress -> completed is audited',async()=>{const f=fixture();let a=await f.service.create(org,dto(),actor);for(const status of ['CHECKED_IN','IN_PROGRESS','COMPLETED'])a=await f.service.status(org,a.id,{expectedVersion:a.version,status},actor);assert.equal(a.version,4);assert.ok(a.checkedInAt);assert.equal(f.state().events.length,4);});
test('cancel requires reason',()=>assert.throws(()=>assertTransition('SCHEDULED','CANCELLED',new Date()),/reason/));
test('no-show cannot be future',()=>assert.throws(()=>assertTransition('SCHEDULED','NO_SHOW',new Date('2099-01-01')),/future/));
test('past no-show allowed',()=>assert.doesNotThrow(()=>assertTransition('SCHEDULED','NO_SHOW',new Date('2000-01-01'))));
for(const s of ['CANCELLED','COMPLETED','NO_SHOW'])test('terminal '+s+' cannot reopen',()=>assert.throws(()=>assertTransition(s,'SCHEDULED',new Date()),/Cannot change/));
test('cannot skip to completed',()=>assert.throws(()=>assertTransition('SCHEDULED','COMPLETED',new Date()),/Cannot change/));
test('cross-organization update cannot find appointment',async()=>{const f=fixture();const a=await f.service.create(org,dto(),actor);f.tx.organization.findFirst=async()=>({id:uuid(9)});await assert.rejects(f.service.update(uuid(9),a.id,{...dto(),expectedVersion:1},actor),/not found/);});
test('deadlock retries bounded then conflict',async()=>{const f=fixture();let calls=0;f.prisma.$transaction=async()=>{calls++;throw Object.assign(new Error('deadlock'),{code:'P2034'});};await assert.rejects(f.service.create(org,dto(),actor),/Concurrent/);assert.equal(calls,3);});
