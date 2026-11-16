require('reflect-metadata');
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const dir=path.join(__dirname,'../.availability-test/src/modules');
const {AvailabilityService}=require(path.join(dir,'availability/availability.service.js'));
const {AvailabilityController}=require(path.join(dir,'availability/availability.controller.js'));
const {EncountersRepository}=require(path.join(dir,'encounters/encounters.repository.js'));
const {AppointmentsService}=require(path.join(dir,'appointments/appointments.service.js'));
const {AddAvailabilityDto,SaveAvailabilityDto,CalendarVersionDto,AvailableSlotsDto}=require(path.join(dir,'availability/availability.dto.js'));
const {covers,wallTime,availableSlots,dateValue}=require(path.join(dir,'availability/availability-time.js'));
const {ValidationPipe}=require('@nestjs/common');
const pipe=new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const org=id(1),facility=id(2),practitioner=id(3),patient=id(4),otherFacility=id(5);
const actor={userId:id(6),firstName:'Test',lastName:'Admin',permissions:['availability.read','availability.manage']};
const dto=(patch={})=>({facilityId:facility,practitionerId:practitioner,expectedVersion:0,kind:'AVAILABLE',date:'2099-10-20',startTime:'09:00',endTime:'17:00',note:'Test session',...patch});
const input=(patch={})=>({facilityId:facility,practitionerId:practitioner,patientId:patient,startsAt:'2099-10-20T09:00:00+05:30',durationMinutes:30,type:'CONSULTATION',requestId:id(9),...patch});
const validate=(v,t=AddAvailabilityDto)=>pipe.transform(v,{type:'body',metatype:t});
const interval=(start,end,kind='AVAILABLE')=>({startsAt:new Date(start),endsAt:new Date(end),kind});
function fixture(){
 let state={calendars:[],entries:[],events:[],bookings:[],bookingEvents:[],seq:1};let auditFail=false,eligible=true;let queue=Promise.resolve();const calls=[];
 function match(row,w){return Object.entries(w).every(([k,v])=>{if(v===undefined)return true;if(k==='OR')return v.some(o=>match(row,o));if(k==='calendar')return match(state.calendars.find(c=>c.id===row.calendarId)||{},v);if(v===null)return row[k]==null;if(typeof v==='object'&&!(v instanceof Date)){return Object.entries(v).every(([op,x])=>op==='lt'?row[k]<x:op==='gt'?row[k]>x:op==='in'?x.includes(row[k]):op==='notIn'?!x.includes(row[k]):op==='not'?row[k]!==x:false);}return row[k]===v;});}
 const tx={
  organization:{findFirst:async({where})=>where.id===org?{id:org}:null},
  appointmentNumberSequence:{upsert:async()=>{calls.push('lock');return {nextValue:state.seq};},update:async()=>({nextValue:++state.seq})},
  facility:{findFirst:async({where})=>where.organizationId===org&&[facility,otherFacility].includes(where.id)?{id:where.id,name:'Test Clinic',timezone:'Asia/Colombo'}:null},
  practitioner:{findFirst:async({where})=>eligible&&where.organizationId===org&&where.id===practitioner&&[facility,otherFacility].includes(where.membership.facilityAssignments.some.facilityId)?{id:practitioner,membership:{userId:actor.userId}}:null},
  patient:{findFirst:async({where})=>where.id===patient&&where.organizationId===org?{id:patient}:null},
  room:{findFirst:async()=>null},
  availabilityCalendar:{findUnique:async({where})=>state.calendars.find(c=>match(c,where.organizationId_practitionerId_facilityId))??null,upsert:async({create})=>{let c=state.calendars.find(c=>match(c,create));if(!c){c={id:id(100+state.calendars.length),version:0,...create};state.calendars.push(c);}return {...c};},update:async({where,data})=>{const c=state.calendars.find(c=>c.id===where.id);c.version+=data.version.increment;return {...c};}},
  availabilityEntry:{findFirst:async({where})=>state.entries.find(e=>match(e,where))??null,findMany:async({where})=>structuredClone(state.entries.filter(e=>match(e,where))),createMany:async({data})=>{calls.push('entries');for(const e of data)state.entries.push({id:id(200+state.entries.length),deletedAt:null,...e});},update:async({where,data})=>{const e=state.entries.find(e=>e.id===where.id);Object.assign(e,data);return {...e};}},
  availabilityEvent:{create:async({data})=>{if(auditFail)throw Error('audit failure');state.events.push(data);return data;}},
  appointment:{
   findMany:async({where})=>structuredClone(state.bookings.filter(b=>match(b,where))),
   findFirst:async({where})=>state.bookings.find(b=>match(b,where))??null,
   findUnique:async({where})=>state.bookings.find(b=>match(b,where.organizationId_requestId))??null,
   create:async({data})=>{const row={id:id(300+state.bookings.length),status:'SCHEDULED',version:1,...data};state.bookings.push(row);return row;},
   update:async({where,data})=>{const row=state.bookings.find(b=>b.id===where.id);const {version,...rest}=data;Object.assign(row,rest);row.version+=version.increment;return row;}
  },
  appointmentEvent:{create:async({data})=>state.bookingEvents.push(data)}
 };
 const db={...tx,$transaction:(work)=>{const run=queue.then(async()=>{const before=structuredClone(state);try{return await work(tx);}catch(e){state=before;throw e;}});queue=run.catch(()=>{});return run;}};
 const repo=new EncountersRepository(db);
 return {service:new AvailabilityService(db,repo),appointments:new AppointmentsService(db),state:()=>state,tx,calls,failAudit:()=>auditFail=true,setEligible:v=>eligible=v};
}
test('valid DTO allows whole-day end',async()=>assert.equal((await validate(dto({endTime:'24:00'}))).endTime,'24:00'));
for(const [name,patch] of Object.entries({versionMissing:{expectedVersion:undefined},negativeVersion:{expectedVersion:-1},stringVersion:{expectedVersion:'0'},badFacility:{facilityId:'x'},badKind:{kind:'CLOSED'},badStart:{startTime:'24:00'},badEnd:{endTime:'25:00'},nullEnd:{endTime:null},nullRepeat:{repeatUntil:null},badWeekday:{weekdays:[7]},duplicateWeekdays:{weekdays:[1,1]},emptyWeekdays:{weekdays:[]},noteTooLong:{note:'a'.repeat(201)},forgedActor:{actorUserId:id(9)}}))test('DTO rejects '+name,async()=>assert.rejects(validate(dto(patch))));
test('update cannot include repetition',async()=>assert.rejects(validate(dto({repeatUntil:'2099-10-21'}),SaveAvailabilityDto)));
test('remove rejects unknown fields',async()=>assert.rejects(validate({...dto()},CalendarVersionDto)));
test('slot duration numeric query transformed',async()=>assert.equal((await validate({facilityId:facility,practitionerId:practitioner,date:'2099-10-20',durationMinutes:'30'},AvailableSlotsDto)).durationMinutes,30));
test('invalid dates rejected',()=>{for(const d of ['2099-02-30','2099-13-01','1999-01-01'])assert.throws(()=>dateValue(d));});
test('Colombo wall time is independent of server zone',()=>assert.equal(wallTime('2099-10-20','09:00','Asia/Colombo').toISOString(),'2099-10-20T03:30:00.000Z'));
test('DST spring gap rejected',()=>assert.throws(()=>wallTime('2027-03-14','02:30','America/New_York'),/nonexistent/));
test('DST fall repeated time rejected',()=>assert.throws(()=>wallTime('2027-11-07','01:30','America/New_York'),/ambiguous/));
test('invalid timezone rejected',()=>assert.throws(()=>wallTime('2099-10-20','09:00','Invalid/Zone'),/timezone/));
const a=interval('2099-01-01T09:00Z','2099-01-01T10:00Z'),b=interval('2099-01-01T10:00Z','2099-01-01T11:00Z');
test('no schedule means unavailable',()=>assert.equal(covers([],a),false));
test('adjacent sessions cover full appointment',()=>assert.equal(covers([a,b],interval('2099-01-01T09:30Z','2099-01-01T10:30Z')),true));
test('appointment cannot extend beyond session end',()=>assert.equal(covers([a],interval('2099-01-01T09:30Z','2099-01-01T10:01Z')),false));
test('gap between sessions prevents crossing',()=>assert.equal(covers([a,interval('2099-01-01T10:01Z','2099-01-01T11:00Z')],interval('2099-01-01T09:30Z','2099-01-01T10:30Z')),false));
test('unavailable wins over published hours',()=>assert.equal(covers([a,{...a,kind:'UNAVAILABLE'}],a),false));
test('end/start boundaries do not overlap',()=>assert.equal(covers([a,{...b,kind:'UNAVAILABLE'}],a),true));
test('slot suggestions filter full duration and busy intervals',()=>{const slots=availableSlots([a],[interval('2099-01-01T09:20Z','2099-01-01T09:40Z')],a,20,new Date('2098-01-01'));assert.deepEqual(slots.map(s=>s.startsAt.toISOString()),['2099-01-01T09:00:00.000Z','2099-01-01T09:40:00.000Z']);});
test('create records dated entry and audit under lock',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');assert.equal(f.state().entries.length,1);assert.equal(f.state().calendars[0].version,1);assert.equal(f.state().events.length,1);assert.equal(f.calls[0],'lock');});
test('repeat weekdays expands into finite dated sessions',async()=>{const f=fixture();await f.service.change(org,dto({repeatUntil:'2099-10-27',weekdays:[new Date('2099-10-20').getUTCDay()]}),actor,'ADD');assert.equal(f.state().entries.length,2);});
test('repeat across DST keeps local start time',async()=>{const f=fixture();f.tx.facility.findFirst=async()=>({id:facility,name:'Clinic',timezone:'America/New_York'});await f.service.change(org,dto({date:'2099-03-07',repeatUntil:'2099-03-08',weekdays:[0,6]}),actor,'ADD');assert.deepEqual(f.state().entries.map(e=>e.startsAt.toISOString()),['2099-03-07T14:00:00.000Z','2099-03-08T13:00:00.000Z']);});
test('repeat limit and missing weekdays rejected',async()=>{for(const patch of [{repeatUntil:'2100-02-01',weekdays:[1]},{repeatUntil:'2099-10-21'}])await assert.rejects(fixture().service.change(org,dto(patch),actor,'ADD'));});
test('whole-day block includes final minute',async()=>{const f=fixture();await f.service.change(org,dto({kind:'UNAVAILABLE',startTime:'00:00',endTime:'24:00'}),actor,'ADD');const e=f.state().entries[0];assert.equal(+e.endsAt-+e.startsAt,86400000);});
test('past entry and reverse hours rejected',async()=>{for(const patch of [{date:'2020-01-01'},{endTime:'08:00'}])await assert.rejects(fixture().service.change(org,dto(patch),actor,'ADD'));});
test('foreign organization cannot publish',async()=>await assert.rejects(fixture().service.change(id(99),dto(),actor,'ADD')));
test('foreign facility and practitioner rejected',async()=>{for(const patch of [{facilityId:id(99)},{practitionerId:id(99)}])await assert.rejects(fixture().service.change(org,dto(patch),actor,'ADD'));});
test('unassigned/inactive practitioner rejected',async()=>{const f=fixture();f.setEligible(false);await assert.rejects(f.service.change(org,dto(),actor,'ADD'));});
test('read-only permission cannot write',async()=>await assert.rejects(fixture().service.change(org,dto(),{...actor,permissions:['availability.read']},'ADD'),/permission/));
test('doctor may write own schedule',async()=>{const f=fixture();await f.service.change(org,dto(),{...actor,permissions:['availability.read','availability.self']},'ADD');assert.equal(f.state().entries.length,1);});
test('doctor cannot write another practitioner schedule',async()=>await assert.rejects(fixture().service.change(org,dto(),{...actor,userId:id(99),permissions:['availability.read','availability.self']},'ADD'),/own availability/));
test('stale calendar version rejected without extra history',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await assert.rejects(f.service.change(org,dto({startTime:'18:00',endTime:'19:00'}),actor,'ADD'),/changed/);assert.equal(f.state().events.length,1);});
test('duplicate entry rejected atomically',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await assert.rejects(f.service.change(org,dto({expectedVersion:1}),actor,'ADD'),/identical/);assert.equal(f.state().entries.length,1);});
test('facilities keep independent versions and hours',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await f.service.change(org,dto({facilityId:otherFacility,startTime:'18:00',endTime:'19:00'}),actor,'ADD');assert.equal(f.state().calendars.length,2);assert.equal(f.state().calendars[1].version,1);});
test('audit failure rolls back calendar mutation',async()=>{const f=fixture();f.failAudit();await assert.rejects(f.service.change(org,dto(),actor,'ADD'),/audit failure/);assert.equal(f.state().entries.length,0);assert.equal(f.state().calendars.length,0);});
test('booking without availability rejected even via direct service/API path',async()=>await assert.rejects(fixture().appointments.create(org,input(),actor),/not available/));
test('booking requires correct facility calendar',async()=>{const f=fixture();await f.service.change(org,dto({facilityId:otherFacility}),actor,'ADD');await assert.rejects(f.appointments.create(org,input(),actor),/not available/);});
test('booking fits session and entire duration enforced',async()=>{const f=fixture();await f.service.change(org,dto({endTime:'09:30'}),actor,'ADD');await assert.rejects(f.appointments.create(org,input({durationMinutes:31}),actor),/not available/);assert.equal((await f.appointments.create(org,input(),actor)).status,'SCHEDULED');});
test('new absence intersecting booking rejected and rolled back',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await f.appointments.create(org,input(),actor);await assert.rejects(f.service.change(org,dto({expectedVersion:1,kind:'UNAVAILABLE',startTime:'09:15',endTime:'09:45'}),actor,'ADD'),/Reschedule or cancel/);assert.equal(f.state().entries.length,1);assert.equal(f.state().calendars[0].version,1);});
test('removing booked session rejected',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await f.appointments.create(org,input(),actor);await assert.rejects(f.service.change(org,dto({expectedVersion:1}),actor,'REMOVE',f.state().entries[0].id),/Reschedule or cancel/);assert.equal(f.state().entries[0].deletedAt,null);});
test('shrinking booked session rejected',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await f.appointments.create(org,input(),actor);await assert.rejects(f.service.change(org,dto({expectedVersion:1,endTime:'09:15'}),actor,'UPDATE',f.state().entries[0].id),/Reschedule or cancel/);});
test('cancel appointment first permits absence',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');const a=await f.appointments.create(org,input(),actor);await f.appointments.status(org,a.id,{expectedVersion:1,status:'CANCELLED',note:'Test leave'},actor);await f.service.change(org,dto({expectedVersion:1,kind:'UNAVAILABLE',startTime:'09:15',endTime:'09:45'}),actor,'ADD');assert.equal(f.state().entries.length,2);});
test('reschedule is checked against availability',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');const a=await f.appointments.create(org,input(),actor);await assert.rejects(f.appointments.update(org,a.id,{...input({startsAt:'2099-10-20T18:00:00+05:30'}),expectedVersion:1},actor),/not available/);assert.equal(f.state().bookings[0].version,1);});
test('same practitioner cannot book in two facilities simultaneously',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await f.service.change(org,dto({facilityId:otherFacility}),actor,'ADD');await f.appointments.create(org,input(),actor);await assert.rejects(f.appointments.create(org,input({facilityId:otherFacility,requestId:id(10)}),actor),/overlapping/);});
test('soft remove retains row and audit',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await f.service.change(org,dto({expectedVersion:1}),actor,'REMOVE',f.state().entries[0].id);assert.ok(f.state().entries[0].deletedAt);assert.equal(f.state().events.length,2);});
test('cannot edit another calendar entry',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await assert.rejects(f.service.change(org,dto({facilityId:otherFacility}),actor,'REMOVE',f.state().entries[0].id),/not found/);});
test('concurrent block/booking cannot both succeed',async()=>{for(const blockFirst of [true,false]){const f=fixture();await f.service.change(org,dto(),actor,'ADD');const block=()=>f.service.change(org,dto({expectedVersion:1,kind:'UNAVAILABLE'}),actor,'ADD'),book=()=>f.appointments.create(org,input(),actor);const out=await Promise.allSettled(blockFirst?[block(),book()]:[book(),block()]);assert.equal(out.filter(r=>r.status==='fulfilled').length,1);}});
test('slot API removes busy doctor times at another facility',async()=>{const f=fixture();await f.service.change(org,dto(),actor,'ADD');await f.service.change(org,dto({facilityId:otherFacility}),actor,'ADD');await f.appointments.create(org,input({facilityId:otherFacility}),actor);const r=await f.service.slots(org,{facilityId:facility,practitionerId:practitioner,date:'2099-10-20',durationMinutes:30,patientId:patient});assert.ok(r.slots.length);assert.equal(r.slots[0].startsAt,'2099-10-20T04:00:00.000Z');});
test('legacy appointments remain confirmable without a calendar',async()=>{const f=fixture();f.state().bookings.push({id:id(300),number:'LEGACY',organizationId:org,facilityId:facility,practitionerId:practitioner,patientId:patient,startsAt:new Date(input().startsAt),endsAt:new Date('2099-10-20T04:00Z'),status:'SCHEDULED',version:1});const r=await f.appointments.status(org,id(300),{expectedVersion:1,status:'CONFIRMED'},actor);assert.equal(r.status,'CONFIRMED');});
test('all management routes require availability.read',()=>{for(const m of ['options','calendar','add','update','remove'])assert.ok(Reflect.getMetadataKeys(AvailabilityController.prototype[m]).map(k=>Reflect.getMetadata(k,AvailabilityController.prototype[m])).some(v=>Array.isArray(v)&&v.includes('availability.read')));});

test('overnight suggestions use following-day availability and absence',()=>{const range=interval('2099-01-01T00:00Z','2099-01-02T00:00Z');const rows=[interval('2099-01-01T23:30Z','2099-01-02T00:00Z'),interval('2099-01-02T00:00Z','2099-01-02T01:00Z')];assert.ok(availableSlots(rows,[],range,60,new Date('2098-01-01')).some(s=>s.startsAt.toISOString()==='2099-01-01T23:30:00.000Z'));assert.equal(availableSlots([...rows,interval('2099-01-02T00:00Z','2099-01-02T01:00Z','UNAVAILABLE')],[],range,60,new Date('2098-01-01')).length,0);});
test('overnight slot endpoint checks next-day busy interval',async()=>{const f=fixture();await f.service.change(org,dto({startTime:'23:00',endTime:'24:00'}),actor,'ADD');await f.service.change(org,dto({expectedVersion:1,date:'2099-10-21',startTime:'00:00',endTime:'02:00'}),actor,'ADD');const r=await f.service.slots(org,{facilityId:facility,practitionerId:practitioner,date:'2099-10-20',durationMinutes:90});assert.ok(r.slots.some(s=>s.label.includes('next day')));f.state().bookings.push({id:id(999),organizationId:org,facilityId:otherFacility,practitionerId:practitioner,status:'SCHEDULED',startsAt:new Date('2099-10-20T18:30:00Z'),endsAt:new Date('2099-10-20T20:30:00Z')});assert.equal((await f.service.slots(org,{facilityId:facility,practitionerId:practitioner,date:'2099-10-20',durationMinutes:90})).slots.length,0);});
