// Run only with fictional patients/practitioners in a development or staging database.
// Creates appointments and retains their cancellation audit records. Does not delete data.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base=(process.env.EMR_API_URL||'http://localhost:3000/api/v1').replace(/\/$/,'');
const required=name=>{if(!process.env[name])throw new Error(`Set ${name}.`);return process.env[name];};
const token=required('EMR_ACCESS_TOKEN'),org=required('EMR_ORGANIZATION_ID');
const startsAt=required('EMR_TEST_STARTS_AT');
if(!/(Z|[+-]\d{2}:\d{2})$/.test(startsAt)||!Number.isFinite(Date.parse(startsAt))||Date.parse(startsAt)<=Date.now()+3600000)throw new Error('EMR_TEST_STARTS_AT must include a timezone and be more than one hour in the future.');
const input={facilityId:required('EMR_FACILITY_ID'),patientId:required('EMR_PATIENT_ID'),practitionerId:required('EMR_PRACTITIONER_ID'),roomId:process.env.EMR_ROOM_ID||null,startsAt,durationMinutes:15,type:'CONSULTATION',reason:'Fictional Sprint 7 automated smoke test'};
const url=`${base}/organizations/${org}/appointments`;
const ids=new Set();
async function request(suffix='',method='GET',body) {
 const r=await fetch(url+suffix,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await r.json();if(method==='POST'&&r.status===201&&data.id)ids.add(data.id);return {status:r.status,data};
}
try {
 const first={...input,requestId:randomUUID()},second={...input,requestId:randomUUID()};
 const results=await Promise.all([request('','POST',first),request('','POST',second)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[201,409],JSON.stringify(results));
 const winningIndex=results.findIndex(r=>r.status===201);let a=results[winningIndex].data;const winning=winningIndex===0?first:second;
 console.log('PASS: two simultaneous competing bookings yield one success and one conflict');
 const retry=await request('','POST',winning);assert.equal(retry.status,201);assert.equal(retry.data.id,a.id);
 const reused=await request('','POST',{...winning,durationMinutes:20});assert.equal(reused.status,409);
 console.log('PASS: identical retry is idempotent; changed payload with same key is rejected');
 const stale=await request(`/${a.id}`,'PUT',{...input,expectedVersion:99});assert.equal(stale.status,409);
 const moved={...input,startsAt:new Date(Date.parse(startsAt)+3600000).toISOString(),expectedVersion:a.version};
 const rescheduled=await request(`/${a.id}`,'PUT',moved);assert.equal(rescheduled.status,200,JSON.stringify(rescheduled.data));a=rescheduled.data;
 console.log('PASS: stale edit rejected; valid reschedule succeeds');
 for(const status of ['CONFIRMED','CHECKED_IN']){const result=await request(`/${a.id}/status`,'PATCH',{status,expectedVersion:a.version});assert.equal(result.status,200,JSON.stringify(result.data));a=result.data;}
 const queue=await request('/queue?facilityId='+input.facilityId);assert.equal(queue.status,200);assert.ok(queue.data.data.some(r=>r.id===a.id));
 const detail=await request('/'+a.id);assert.equal(detail.status,200);assert.equal(detail.data.events.length,4);assert.equal('requestHash' in detail.data,false);
 console.log('PASS: confirmation, check-in, waiting queue and four audit events');
 const invalid=await request('','POST',{...input,requestId:randomUUID(),durationMinutes:0});assert.equal(invalid.status,400);
 const cancelled=await request(`/${a.id}/status`,'PATCH',{status:'CANCELLED',expectedVersion:a.version,note:'Smoke test completed'});assert.equal(cancelled.status,200);a=cancelled.data;
 const after=await request('/queue?facilityId='+input.facilityId);assert.ok(!after.data.data.some(r=>r.id===a.id));
 const reopened=await request(`/${a.id}/status`,'PATCH',{status:'SCHEDULED',expectedVersion:a.version});assert.equal(reopened.status,409);
 const freed=await request('','POST',{...input,startsAt:moved.startsAt,requestId:randomUUID()});assert.equal(freed.status,201,JSON.stringify(freed.data));
 console.log('PASS: cancellation removes queue entry, prevents reopening, and releases reserved slot');
 console.log('Live appointment tests passed.');
} finally {
 for(const id of ids) {
  try {
   const current=await request('/'+id);if(current.status!==200)throw new Error('Cannot load test appointment.');
   if(['SCHEDULED','CONFIRMED','CHECKED_IN'].includes(current.data.status)) {
    const result=await request(`/${id}/status`,'PATCH',{status:'CANCELLED',expectedVersion:current.data.version,note:'Automated test cleanup'});
    if(result.status!==200)throw new Error(JSON.stringify(result.data));
   }
   console.log(`Cleanup: ${id} retained with cancellation history.`);
  }catch(e){console.error(`Cancel test appointment ${id} manually:`,e);process.exitCode=1;}
 }
}
