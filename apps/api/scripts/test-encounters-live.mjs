// Development/staging only: use fictional records. Completed/cancelled visits and audit history remain.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const required=name=>{if(!process.env[name])throw new Error(`Set ${name}.`);return process.env[name];};
const base=(process.env.EMR_API_URL||'http://localhost:3000/api/v1').replace(/\/$/,'');
const token=required('EMR_ACCESS_TOKEN'),org=required('EMR_ORGANIZATION_ID');
const facilityId=required('EMR_FACILITY_ID'),patientId=required('EMR_PATIENT_ID'),practitionerId=required('EMR_PRACTITIONER_ID');
const startsAt=required('EMR_TEST_STARTS_AT');
if(!/(Z|[+-]\d{2}:\d{2})$/.test(startsAt)||!Number.isFinite(Date.parse(startsAt))||Date.parse(startsAt)<=Date.now()+3600000)throw new Error('Use a free time more than one hour in the future, with explicit timezone.');
const root=`${base}/organizations/${org}`;const encounters=new Set();let appointment;
async function request(path,method='GET',body){
 const r=await fetch(root+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await r.json();
 if(method==='POST'&&path==='/encounters'&&r.status===201&&data.id)encounters.add(data.id);
 return {status:r.status,data};
}
const ok=(r,status)=>assert.equal(r.status,status,JSON.stringify(r.data));
try{
 const booked=await request('/appointments','POST',{requestId:randomUUID(),facilityId,patientId,practitionerId,startsAt,durationMinutes:15,type:'CONSULTATION',reason:'Fictional Sprint 8 smoke test'});ok(booked,201);appointment=booked.data;
 const checked=await request(`/appointments/${appointment.id}/status`,'PATCH',{expectedVersion:appointment.version,status:'CHECKED_IN'});ok(checked,200);appointment=checked.data;
 const body={appointmentId:appointment.id,type:'OUTPATIENT',reason:'Fictional encounter integration test',participantIds:[],departmentId:null};
 const results=await Promise.all([request('/encounters','POST',{...body,requestId:randomUUID()}),request('/encounters','POST',{...body,requestId:randomUUID()})]);
 results.forEach(r=>ok(r,201));assert.equal(results[0].data.id,results[1].data.id);let visit=results[0].data;
 console.log('PASS: simultaneous encounter creation for one appointment returns one visit');
 const details=await request('/encounters/'+visit.id);ok(details,200);assert.equal(details.data.events.length,1);assert.equal('requestHash' in details.data,false);
 const direct=await request(`/appointments/${appointment.id}/status`,'PATCH',{expectedVersion:appointment.version,status:'IN_PROGRESS'});ok(direct,409);
 console.log('PASS: linked appointment cannot bypass encounter lifecycle');
 const stale=await request('/encounters/'+visit.id,'PUT',{type:'OUTPATIENT',reason:'Stale',participantIds:[],departmentId:null,expectedVersion:99});ok(stale,409);
 const edited=await request('/encounters/'+visit.id,'PUT',{type:'FOLLOW_UP',reason:'Updated fictional reason',participantIds:[],departmentId:null,expectedVersion:visit.version});ok(edited,200);visit=edited.data;
 for(const status of ['IN_PROGRESS','COMPLETED']){
  const result=await request(`/encounters/${visit.id}/status`,'PATCH',{expectedVersion:visit.version,status,note:'Automated fictional test'});ok(result,200);visit=result.data;
  const appt=await request('/appointments/'+appointment.id);ok(appt,200);assert.equal(appt.data.status,status);
 }
 console.log('PASS: versioned editing and synchronized start/completion');
 const closedEdit=await request('/encounters/'+visit.id,'PUT',{type:'OUTPATIENT',reason:'Forbidden',participantIds:[],expectedVersion:visit.version});ok(closedEdit,409);
 const final=await request('/encounters/'+visit.id);ok(final,200);assert.equal(final.data.events.length,4);assert.ok(final.data.startedAt);assert.ok(final.data.endedAt);
 const walkinBody={requestId:randomUUID(),facilityId,patientId,practitionerId,type:'OUTPATIENT',reason:'Fictional walk-in cancellation test',participantIds:[]};
 const walkin=await request('/encounters','POST',walkinBody);ok(walkin,201);
 const repeated=await request('/encounters','POST',walkinBody);ok(repeated,201);assert.equal(repeated.data.id,walkin.data.id);
 const duplicate=await request('/encounters','POST',{...walkinBody,requestId:randomUUID()});ok(duplicate,409);
 const cancelled=await request(`/encounters/${walkin.data.id}/status`,'PATCH',{expectedVersion:walkin.data.version,status:'CANCELLED',note:'Test complete'});ok(cancelled,200);
 console.log('PASS: closed-record protection, audit history, walk-in idempotency and active-visit duplicate prevention');
 console.log('Live encounter tests passed. Test records/history are retained.');
}finally{
 for(const id of encounters)try{
  const found=await request('/encounters/'+id);ok(found,200);const a=found.data;
  if(['OPEN','IN_PROGRESS'].includes(a.status)){
   const result=await request(`/encounters/${id}/status`,'PATCH',{expectedVersion:a.version,status:a.status==='OPEN'?'CANCELLED':'COMPLETED',note:'Fictional smoke-test cleanup'});ok(result,200);
  }
 }catch(e){console.error(`Resolve fictional encounter ${id} manually:`,e);process.exitCode=1;}
 if(appointment)try{
  const found=await request('/appointments/'+appointment.id);ok(found,200);const a=found.data;
  if(!a.encounter&&['SCHEDULED','CONFIRMED','CHECKED_IN'].includes(a.status)){const cancelled=await request(`/appointments/${a.id}/status`,'PATCH',{expectedVersion:a.version,status:'CANCELLED',note:'Fictional smoke-test cleanup'});ok(cancelled,200);}
 }catch(e){console.error(`Check fictional appointment ${appointment.id} manually:`,e);process.exitCode=1;}
}
