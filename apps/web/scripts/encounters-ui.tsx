import React from 'react';
import {render,fireEvent,waitFor,cleanup,within} from '@testing-library/react';
import assert from 'node:assert/strict';
import {EncountersWorkspace} from '../src/pages/EncountersPage';
const permissions=['encounters.read','encounters.create','encounters.update'];
const patient={id:'patient',firstName:'Test',lastName:'Patient',medicalRecordNumber:'MRN-TEST'};
const practitioner={id:'lead',membership:{user:{firstName:'Lead',lastName:'Doctor'}}};
const supporting={id:'support',membership:{user:{firstName:'Supporting',lastName:'Doctor'}}};
const facility={id:'facility',name:'Test Clinic',status:'ACTIVE'};
const source={id:'appointment',number:'APT-1',status:'CHECKED_IN',startsAt:'2026-10-16T09:00:00Z',facilityId:'facility',patientId:'patient',practitionerId:'lead',reason:'Follow-up visit',patient,practitioner,encounter:null};
let rows:any[]=[];let posts:any[]=[];let fail=false;let stale=false;
const page=(data:any[])=>({data,meta:{page:1,total:data.length,totalPages:data.length?1:0}});
globalThis.fetch=async(url,init)=>{
 const u=new URL(String(url));const p=u.pathname;let data:any=[];let status=200;
 if(init?.method==='POST'){
  const input=JSON.parse(String(init.body));posts.push(input);
  if(fail){fail=false;throw Error('Network interrupted');}
  const row={...input,id:'encounter'+rows.length,number:'ENC-00000001',status:'OPEN',version:1,createdAt:new Date().toISOString(),startedAt:null,endedAt:null,patient,patientId:patient.id,facility,facilityId:facility.id,practitioner,practitionerId:practitioner.id,department:null,appointment:input.appointmentId?source:null,participants:input.participantIds.map((id:string)=>({practitionerId:id,practitioner:supporting})),events:[]};rows.push(row);data=row;status=201;
 }else if(init?.method==='PATCH'){
  const row=rows.find(a=>p.includes(a.id));const input=JSON.parse(String(init.body));if(stale){status=409;data={message:'Encounter changed. Reload before saving.'};}else{Object.assign(row,{status:input.status,version:row.version+1});data=row;}
 }else if(init?.method==='PUT'){
  const row=rows.find(a=>p.endsWith(a.id));const input=JSON.parse(String(init.body));Object.assign(row,input,{version:row.version+1});data=row;
 }else if(p.endsWith('/facilities'))data=[facility];
 else if(p.endsWith('/resources'))data={departments:[],practitioners:[practitioner,supporting]};
 else if(p.includes('/appointment-context/'))data={...source,encounter:rows.find(a=>a.appointmentId==='appointment')?{id:rows.find(a=>a.appointmentId==='appointment').id}:null};
 else if(p.endsWith('/appointment-options'))data=page([source]);
 else if(p.endsWith('/patient-options'))data=page([patient]);
 else if(p.endsWith('/encounters'))data=page(rows);
 else data=rows.find(a=>p.endsWith(a.id));
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
};
async function fillWalkin(s:ReturnType<typeof render>){
 await waitFor(()=>assert.equal((s.getByRole('button',{name:'New encounter'}) as HTMLButtonElement).disabled,false));
 fireEvent.click(s.getByRole('button',{name:'New encounter'}));
 fireEvent.change(s.getByLabelText('Visit source'),{target:{value:'walkin'}});
 fireEvent.change(s.getByLabelText('Visit facility'),{target:{value:'facility'}});
 await waitFor(()=>assert.ok(s.getByRole('option',{name:'Lead Doctor'})));
 fireEvent.change(s.getByLabelText('Lead practitioner'),{target:{value:'lead'}});
 fireEvent.change(s.getByLabelText('Find patient'),{target:{value:'Test'}});
 fireEvent.click(s.getByRole('button',{name:'Find',exact:true}));
 await waitFor(()=>assert.ok(s.getByRole('button',{name:'Test Patient · MRN-TEST'})));
 fireEvent.click(s.getByRole('button',{name:'Test Patient · MRN-TEST'}));
 fireEvent.change(s.getByLabelText('Visit reason'),{target:{value:'Fictional visit'}});
 fireEvent.click(s.getByLabelText('Supporting Doctor'));
}
async function run(){
 let s=render(<EncountersWorkspace org="org" permissions={permissions}/>);await fillWalkin(s);
 fireEvent.click(s.getByRole('button',{name:'Create encounter',exact:true}));
 await waitFor(()=>assert.ok(s.getByRole('region',{name:'Encounter details'})));
 assert.equal(posts[0].patientId,'patient');assert.deepEqual(posts[0].participantIds,['support']);assert.equal(posts[0].appointmentId,undefined);
 console.log('PASS: walk-in submits identity, reason and supporting team');
 fireEvent.click(s.getByRole('button',{name:'Start visit'}));await waitFor(()=>assert.ok(s.getByRole('button',{name:'Complete visit'})));
 fireEvent.click(s.getByRole('button',{name:'Complete visit'}));await waitFor(()=>assert.ok(s.getByText('This visit is closed and read-only.')));
 assert.equal(s.queryByRole('button',{name:'Edit visit details'}),null);
 console.log('PASS: start/complete updates workspace and protects closed record');cleanup();
 rows=[];posts=[];
 s=render(<EncountersWorkspace org="org" permissions={permissions} appointmentId="appointment"/>);
 await waitFor(()=>assert.ok(s.getByRole('region',{name:'Encounter form'})));
 await waitFor(()=>assert.equal((s.getByRole('button',{name:'Create encounter',exact:true}) as HTMLButtonElement).disabled,false));
 fireEvent.click(s.getByRole('button',{name:'Create encounter',exact:true}));await waitFor(()=>assert.ok(s.getByRole('region',{name:'Encounter details'})));
 assert.equal(posts[0].appointmentId,'appointment');assert.equal(posts[0].patientId,undefined);assert.equal(posts[0].practitionerId,undefined);assert.equal(posts[0].facilityId,undefined);
 console.log('PASS: appointment deep link derives identity on server');
 let detail=within(s.getByRole('region',{name:'Encounter details'}));assert.equal((detail.getByRole('button',{name:'Cancel visit'}) as HTMLButtonElement).disabled,true);
 fireEvent.change(detail.getByLabelText('Action note (required to cancel)'),{target:{value:'Fictional test cancellation'}});fireEvent.click(detail.getByRole('button',{name:'Cancel visit'}));
 await waitFor(()=>assert.ok(s.getByText('This visit is closed and read-only.')));
 console.log('PASS: cancellation requires action note');cleanup();
 s=render(<EncountersWorkspace org="org" permissions={permissions} appointmentId="appointment"/>);
 await waitFor(()=>assert.ok(s.getByRole('region',{name:'Encounter details'})));assert.equal(s.queryByRole('region',{name:'Encounter form'}),null);
 console.log('PASS: existing appointment encounter opens without creating duplicate');cleanup();
 rows=[];posts=[];fail=true;
 s=render(<EncountersWorkspace org="org" permissions={permissions}/>);await fillWalkin(s);fireEvent.click(s.getByRole('button',{name:'Create encounter',exact:true}));
 await waitFor(()=>assert.match(s.getByRole('alert').textContent??'',/Network/));fireEvent.click(s.getByRole('button',{name:'Create encounter',exact:true}));await waitFor(()=>assert.ok(s.getByRole('region',{name:'Encounter details'})));assert.equal(posts[0].requestId,posts[1].requestId);
 console.log('PASS: interrupted identical retry keeps request ID');
 stale=true;fireEvent.click(s.getByRole('button',{name:'Start visit'}));await waitFor(()=>assert.match(s.getByRole('alert').textContent??'',/Reload/));assert.ok(s.getByRole('button',{name:'Reload visit'}));
 console.log('PASS: stale lifecycle error offers reload');cleanup();stale=false;
 s=render(<EncountersWorkspace org="org" permissions={['encounters.read']} encounterId={rows[0].id}/>);
 await waitFor(()=>assert.ok(s.getByRole('region',{name:'Encounter details'})));assert.equal(s.queryByRole('button',{name:'New encounter'}),null);assert.equal(s.queryByRole('button',{name:'Start visit'}),null);
 console.log('PASS: read-only permissions hide write controls');cleanup();
}
run().catch(e=>{console.error(e);process.exitCode=1;cleanup();});
