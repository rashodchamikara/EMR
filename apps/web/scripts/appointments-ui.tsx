import React from 'react';
import {render,fireEvent,waitFor,cleanup,within} from '@testing-library/react';
import assert from 'node:assert/strict';
import {AppointmentsWorkspace} from '../src/pages/AppointmentsPage';
const permissions=['appointments.read','appointments.create','appointments.update'];
let rows:any[]=[];let posts:any[]=[];let conflict=false;let failCreate=false;
const p={id:'patient',firstName:'Ada',lastName:'Patient',medicalRecordNumber:'MRN-1'};
const f={id:'facility',name:'Test Clinic',status:'ACTIVE',timezone:'Asia/Colombo'};
const practitioner={id:'practitioner',consultationDurationMinutes:30,membership:{user:{firstName:'Test',lastName:'Doctor'}}};
const page=(data:any[])=>({data,meta:{page:1,total:data.length,totalPages:data.length?1:0}});
globalThis.fetch=async(url,init)=>{
 const u=new URL(String(url));const path=u.pathname;let data:any=[];let status=200;
 if(init?.method==='POST'){
  const input=JSON.parse(String(init.body));posts.push(input);
  if(failCreate){failCreate=false;throw new Error('Network interrupted');}
  if(conflict){data={message:'The practitioner already has an overlapping appointment.'};status=409;}
  else {const a={...input,id:'appt'+rows.length,number:'APT-00000001',version:1,status:'SCHEDULED',endsAt:new Date(Date.parse(input.startsAt)+input.durationMinutes*60000).toISOString(),patient:p,practitioner,facility:f,room:null,events:[]};rows.push(a);data=a;status=201;}
 }else if(init?.method==='PATCH'){
  const a=rows.find(a=>path.includes(a.id));const input=JSON.parse(String(init.body));Object.assign(a,{status:input.status,version:a.version+1});data=a;
 }else if(init?.method==='PUT'){
  const a=rows.find(a=>path.endsWith(a.id));const input=JSON.parse(String(init.body));Object.assign(a,input,{version:a.version+1,status:'SCHEDULED'});data=a;
 }else if(path.endsWith('/facilities'))data=[f];
 else if(path.endsWith('/resources'))data={rooms:[],practitioners:[practitioner]};
 else if(path.endsWith('/patient-options'))data=page([p]);
 else if(path.endsWith('/queue'))data={data:rows.filter(a=>['CHECKED_IN','IN_PROGRESS'].includes(a.status)),truncated:false};
 else if(path.endsWith('/appointments'))data=page(rows);
 else data=rows.find(a=>path.endsWith(a.id));
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
};
async function fill(s:ReturnType<typeof render>){
 await waitFor(()=>assert.equal((s.getByRole('button',{name:'Book appointment',exact:true}) as HTMLButtonElement).disabled,false));
 fireEvent.click(s.getByRole('button',{name:'Book appointment',exact:true}));
 await waitFor(()=>assert.ok(s.getByRole('option',{name:'Test Doctor'})));
 fireEvent.change(s.getByLabelText('Practitioner'),{target:{value:'practitioner'}});
 fireEvent.change(s.getByLabelText('Patient search'),{target:{value:'Ada'}});
 fireEvent.click(s.getByRole('button',{name:'Find patients'}));
 await waitFor(()=>assert.ok(s.getByRole('button',{name:'Ada Patient · MRN-1'})));
 fireEvent.click(s.getByRole('button',{name:'Ada Patient · MRN-1'}));
}
async function run(){
 let s=render(<AppointmentsWorkspace org="org" permissions={permissions}/>);await fill(s);
 fireEvent.click(s.getByRole('button',{name:'Create appointment'}));
 await waitFor(()=>assert.ok(s.getByRole('region',{name:'Appointment details'})));
 assert.equal(posts[0].durationMinutes,30);assert.equal(posts[0].patientId,'patient');assert.match(posts[0].startsAt,/Z$/);assert.ok(posts[0].requestId);
 console.log('PASS: booking uses selected patient, practitioner duration, UTC time and request ID');
 let detail=within(s.getByRole('region',{name:'Appointment details'}));
 fireEvent.click(detail.getByRole('button',{name:'checked in'}));
 await waitFor(()=>assert.equal(rows[0].status,'CHECKED_IN'));
 fireEvent.click(s.getByRole('button',{name:'Waiting queue'}));
 await waitFor(()=>assert.ok(s.getByText('1 visits in queue')));
 console.log('PASS: check-in updates status and waiting queue');
 detail=within(s.getByRole('region',{name:'Appointment details'}));
 assert.equal((detail.getByRole('button',{name:'cancelled'}) as HTMLButtonElement).disabled,true);
 fireEvent.change(detail.getByLabelText('Status note (required for cancellation)'),{target:{value:'Fictional test cancellation'}});
 fireEvent.click(detail.getByRole('button',{name:'cancelled'}));
 await waitFor(()=>assert.equal(rows[0].status,'CANCELLED'));await waitFor(()=>assert.ok(s.getByText('0 visits in queue')));
 console.log('PASS: cancellation requires note and removes visit from queue');cleanup();
 rows=[];posts=[];conflict=true;
 s=render(<AppointmentsWorkspace org="org" permissions={permissions}/>);await fill(s);fireEvent.click(s.getByRole('button',{name:'Create appointment'}));
 await waitFor(()=>assert.ok(s.getByRole('alert')));assert.match(s.getByRole('alert').textContent??'',/overlapping/);assert.ok(s.getByLabelText('Patient search'));
 console.log('PASS: booking conflict is shown without losing form');cleanup();
 conflict=false;failCreate=true;posts=[];
 s=render(<AppointmentsWorkspace org="org" permissions={permissions}/>);await fill(s);fireEvent.click(s.getByRole('button',{name:'Create appointment'}));
 await waitFor(()=>assert.match(s.getByRole('alert').textContent??'',/Network/));fireEvent.click(s.getByRole('button',{name:'Create appointment'}));
 await waitFor(()=>assert.ok(s.getByRole('region',{name:'Appointment details'})));assert.equal(posts[0].requestId,posts[1].requestId);
 console.log('PASS: identical retry retains idempotency key');cleanup();
 s=render(<AppointmentsWorkspace org="org" permissions={['appointments.read']}/>);
 await waitFor(()=>assert.ok(s.getByRole('button',{name:'Open'})));assert.equal(s.queryByRole('button',{name:'Book appointment'}),null);
 fireEvent.click(s.getByRole('button',{name:'Open'}));await waitFor(()=>assert.ok(s.getByRole('region',{name:'Appointment details'})));assert.equal(s.queryByRole('button',{name:'Reschedule / edit'}),null);
 console.log('PASS: read-only view hides mutation controls');cleanup();
}
run().catch(e=>{console.error(e);process.exitCode=1;cleanup();});
