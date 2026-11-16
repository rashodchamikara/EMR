import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base=(process.env.EMR_API_URL??'http://localhost:3000/api/v1').replace(/\/$/,'');
for(const key of ['EMR_ORG_ID','EMR_FACILITY_ID','EMR_PRACTITIONER_ID','EMR_PATIENT_ID','EMR_TEST_DATE','EMR_EMAIL','EMR_PASSWORD'])if(!process.env[key])throw Error(`Missing ${key}. See TESTING.md.`);
const org=process.env.EMR_ORG_ID,facilityId=process.env.EMR_FACILITY_ID,practitionerId=process.env.EMR_PRACTITIONER_ID,patientId=process.env.EMR_PATIENT_ID,date=process.env.EMR_TEST_DATE;
const next=new Date(date+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);const to=next.toISOString().slice(0,10);
let token='';
async function req(path,method='GET',body){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json().catch(()=>null)};}
async function ok(path,method='GET',body){const r=await req(path,method,body);assert.ok(r.status>=200&&r.status<300,`${method} ${path}: ${r.status} ${r.body?.message??''}`);return r.body;}
token=(await ok('/auth/login','POST',{email:process.env.EMR_EMAIL,password:process.env.EMR_PASSWORD})).accessToken;
const session=await ok('/auth/switch-organization','POST',{organizationId:org});token=session.accessToken;
for(const code of ['availability.read','availability.manage','appointments.read','appointments.create','appointments.update'])assert.ok(session.user.permissions.includes(code),`Missing ${code}`);
const av=`/organizations/${org}/availability`,ap=`/organizations/${org}/appointments`;
const q=new URLSearchParams({facilityId,practitionerId,from:date,to});
let calendar=await ok(`${av}?${q}`);
assert.equal(calendar.entries.length,0,'STOP: use a test day with no existing calendar entries.');assert.equal(calendar.bookings.length,0,'STOP: test day already has appointments.');
const slotQuery=new URLSearchParams({facilityId,practitionerId,patientId,date,durationMinutes:'30'});
assert.equal((await ok(`${ap}/available-slots?${slotQuery}`)).slots.length,0,'Unpublished day must have no slots.');
let version=calendar.version;
const sessionBody={facilityId,practitionerId,expectedVersion:version,kind:'AVAILABLE',date,startTime:'09:00',endTime:'10:00',note:'AUTOMATED TEST — fictional schedule'};
version=(await ok(av,'POST',sessionBody)).version;
const slots=await ok(`${ap}/available-slots?${slotQuery}`);assert.ok(slots.slots.length,'Use a future date with an unbooked fictional patient.');
const first=slots.slots[0];const outside=new Date(Date.parse(first.startsAt)+3*3600000).toISOString();
const booking={facilityId,practitionerId,patientId,startsAt:first.startsAt,durationMinutes:30,type:'CONSULTATION',reason:'AUTOMATED TEST — fictional appointment'};
assert.equal((await req(ap,'POST',{...booking,startsAt:outside,requestId:randomUUID()})).status,409,'Direct booking outside hours must fail.');
const appointment=await ok(ap,'POST',{...booking,requestId:randomUUID()});
assert.equal((await req(`${ap}/${appointment.id}`,'PUT',{...booking,startsAt:outside,expectedVersion:appointment.version})).status,409,'Reschedule outside hours must fail.');
const block={...sessionBody,expectedVersion:version,kind:'UNAVAILABLE'};
assert.equal((await req(av,'POST',block)).status,409,'Absence overlapping the live booking must fail.');
calendar=await ok(`${av}?${q}`);assert.equal(calendar.version,version);assert.equal(calendar.entries.length,1);
assert.equal((await req(`${av}/${calendar.entries[0].id}/remove`,'POST',{facilityId,practitionerId,expectedVersion:version})).status,409,'Removing booked session must fail.');
await ok(`${ap}/${appointment.id}/status`,'PATCH',{expectedVersion:appointment.version,status:'CANCELLED',note:'Automated test cancellation'});
const race=await Promise.all([req(av,'POST',block),req(ap,'POST',{...booking,requestId:randomUUID()})]);
assert.equal(race.filter(r=>r.status>=200&&r.status<300).length,1,'Exactly one of concurrent absence/booking should succeed.');assert.equal(race.filter(r=>r.status===409).length,1,'The competing write must conflict.');
if(process.env.EMR_OTHER_ORG_ID){const other=await req(`/organizations/${process.env.EMR_OTHER_ORG_ID}/availability?${q}`);assert.ok([403,404].includes(other.status),'Cross-organization query must fail.');}
console.log(`PASS: no unpublished slots, out-of-hours create/reschedule rejection, booked-session protection, and real database calendar/booking race. Test date ${date}. Records retained; first appointment ${appointment.number} is cancelled.`);
if(race[1].status<300)console.log(`Race created ${race[1].body.number}; cancel it manually after reviewing the test. Otherwise the unavailable entry won and remains in the calendar.`);
