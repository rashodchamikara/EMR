import { AppointmentSlotPicker } from './AppointmentSlotPicker';
import { facilityDate } from './availability.types';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { FormEvent } from 'react';
import { useAuth } from '../auth/useAuth';
import { apiJson } from '../api/api-client';
import { clock, label, localDay, localInput, nextStatuses, pathFor, person, read, stamp, statuses } from './appointments-api';
import type { Appointment, FacilityOption, Page, PatientOption, Resources, Status, VisitType } from './appointments-api';
import './appointments.css';
const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed.';
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
export function AppointmentsPage() {
  const {user} = useAuth();
  if (!user?.organizationId) return <p>Select an organization to view appointments.</p>;
  if (!user.permissions.includes('appointments.read')) return <p>You do not have permission to view appointments.</p>;
  return <AppointmentsWorkspace key={user.organizationId} org={user.organizationId} permissions={user.permissions}/>;
}
export function AppointmentsWorkspace({org,permissions}: {org: string; permissions: string[]}) {
  const base = pathFor(org);
  const [facilities,setFacilities] = useState<FacilityOption[]>([]);
  const [facility,setFacility] = useState('');
  const [date,setDate] = useState(localDay);
  const [status,setStatus] = useState('');
  const [search,setSearch] = useState('');
  const [query,setQuery] = useState('');
  const [mode,setMode] = useState<'agenda'|'queue'>('agenda');
  const [page,setPage] = useState(1);
  const [revision,setRevision] = useState(0);
  const [rows,setRows] = useState<Appointment[]>([]);
  const [total,setTotal] = useState(0);
  const [pages,setPages] = useState(0);
  const [truncated,setTruncated] = useState(false);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [editing,setEditing] = useState<Appointment|null|undefined>(undefined);
  const [detail,setDetail] = useState<Appointment|null>(null);
  const detailRequest = useRef(0);
  const [opening,setOpening] = useState(false);
  const canCreate = permissions.includes('appointments.create');
  const canUpdate = permissions.includes('appointments.update');
  useEffect(()=>{const c=new AbortController(); read<FacilityOption[]>(`${base}/facilities`,c.signal).then(v=>{setFacilities(v);setFacility(v.find(f=>f.status==='ACTIVE')?.id ?? v[0]?.id ?? '');}).catch(e=>{if(!c.signal.aborted)setError(message(e));});return()=>c.abort();},[base]);
  useEffect(()=>{
    const c=new AbortController(); setRows([]);setTotal(0);setError('');
    if(!facility || (mode==='agenda' && !date)) {setLoading(false);return ()=>c.abort();}
    setLoading(true);
    let url = `${base}/queue?facilityId=${facility}`;
    if(mode==='agenda') {
      const from = new Date(`${date}T00:00:00`),to = new Date(from); to.setDate(to.getDate()+1);
      const q = new URLSearchParams({facilityId: facility,from: from.toISOString(),to:to.toISOString(),page:String(page),limit:'20'});
      if(status)q.set('status',status);if(query)q.set('search',query);url=`${base}?${q}`;
    }
    read<Page<Appointment>&{truncated?: boolean}>(url,c.signal).then(v=>{setRows(v.data);setTotal(v.meta?.total??v.data.length);setPages(v.meta?.totalPages??1);setTruncated(v.truncated??false);}).catch(e=>{if(!c.signal.aborted)setError(message(e));}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return()=>c.abort();
  },[base,facility,date,status,query,page,revision,mode]);
  const refresh = ()=>setRevision(v=>v+1);
  async function open(id: string) { const request=++detailRequest.current;setOpening(true);setError('');setDetail(null);try {const value=await read<Appointment>(`${base}/${id}`);if(request===detailRequest.current)setDetail(value);}catch(e){if(request===detailRequest.current)setError(message(e));}finally{if(request===detailRequest.current)setOpening(false);} }
  function move(days: number) {const d=new Date(`${date || localDay()}T12:00:00`);d.setDate(d.getDate()+days);setDate(localInput(d).slice(0,10));setPage(1);}
  return <section className="appointments">
    <header className="ap-heading"><div><h1>Appointments</h1><p>Book visits and manage arrivals. Agenda times use <strong>{zone}</strong>. Booking dates and available times use the selected facility timezone.</p></div>{canCreate && <button disabled={!facilities.some(f=>f.status==='ACTIVE')} onClick={()=>{setEditing(null);setDetail(null);setNotice('');}}>Book appointment</button>}</header>
    {error && <p role="alert" className="ap-error">{error}</p>}{notice && <p role="status" className="ap-success">{notice}</p>}
    <div className="ap-toolbar"><label>Facility<select value={facility} onChange={e=>{setFacility(e.target.value);setPage(1);setDetail(null);}}><option value="">Select facility</option>{facilities.map(f=><option key={f.id} value={f.id}>{f.name}{f.status!=='ACTIVE'?` (${label(f.status)})`:''}</option>)}</select></label>
      <button aria-pressed={mode==='agenda'} onClick={()=>{setMode('agenda');setPage(1);}}>Daily agenda</button><button aria-pressed={mode==='queue'} onClick={()=>{setMode('queue');setPage(1);}}>Waiting queue</button><button disabled={loading} onClick={refresh}>Refresh</button>
    </div>
    {mode==='agenda' ? <div className="ap-toolbar"><button onClick={()=>move(-1)}>Previous day</button><label>Date<input type="date" value={date} onChange={e=>{setDate(e.target.value);setPage(1);}}/></label><button onClick={()=>{setDate(localDay());setPage(1);}}>Today</button><button onClick={()=>move(1)}>Next day</button><label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All statuses</option>{statuses.map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label><form onSubmit={e=>{e.preventDefault();setQuery(search.trim());setPage(1);}}><label>Find appointment<input value={search} maxLength={100} placeholder="Patient name, MRN, appointment number" onChange={e=>setSearch(e.target.value)}/></label><button>Search</button></form></div>:<p>Checked-in and in-progress visits, ordered by arrival. Includes unfinished visits from earlier days. Refresh to see changes from other desks.</p>}
    {loading ? <p role="status">Loading appointments…</p>:<><p>{total} {mode==='queue'?'visits in queue':'appointments'}{truncated?' (showing first 200; complete older visits to shorten the queue)':''}</p><div className="ap-table-wrap"><table><thead><tr><th>Time</th><th>Patient</th><th>Practitioner / room</th><th>Visit</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(a=><tr key={a.id}><td>{mode==='queue' && <small>{new Date(a.startsAt).toLocaleDateString()}<br/></small>}{clock(a.startsAt)}–{clock(a.endsAt)}{a.checkedInAt && <small>Arrived {stamp(a.checkedInAt)}</small>}</td><td><strong>{person(a.patient)}</strong><small>{a.patient.medicalRecordNumber}</small></td><td>{person(a.practitioner.membership.user)}<small>{a.room?.name??'No room assigned'}</small></td><td>{label(a.type)}<small>{a.number}</small></td><td><span className={`ap-badge ap-${a.status.toLowerCase()}`}>{label(a.status)}</span></td><td><button disabled={opening} onClick={()=>void open(a.id)}>Open</button></td></tr>)}</tbody></table>{rows.length===0 && <p>No appointments match this view.</p>}</div>{mode==='agenda' && <div className="ap-toolbar"><button disabled={page<=1} onClick={()=>setPage(v=>v-1)}>Previous page</button><span>Page {page} of {Math.max(pages,1)}</span><button disabled={page>=pages} onClick={()=>setPage(v=>v+1)}>Next page</button></div>}</>}
    {opening && <p role="status">Loading appointment details…</p>}
    {editing!==undefined && <AppointmentEditor key={editing?.id??'new'} org={org} facilities={facilities} initialFacility={facility} initial={editing} close={()=>setEditing(undefined)} saved={a=>{setEditing(undefined);setFacility(a.facilityId);setDate(localInput(a.startsAt).slice(0,10));setMode('agenda');setStatus('');setQuery('');setSearch('');setPage(1);setNotice(`${a.number} saved.`);refresh();void open(a.id);}}/>}
    {detail && editing===undefined && <AppointmentDetail key={`${detail.id}-${detail.version}`} value={detail} org={org} canUpdate={canUpdate} canEncounterRead={permissions.includes('encounters.read')} canEncounterCreate={permissions.includes('encounters.create')} close={()=>setDetail(null)} edit={()=>{setEditing(detail);setDetail(null);}} refresh={()=>void open(detail.id)} changed={a=>{setDetail(a);setNotice(`${a.number} updated.`);refresh();void open(a.id);}}/>}
  </section>;
}
function AppointmentEditor({org,facilities,initialFacility,initial,close,saved}: {org: string;facilities: FacilityOption[];initialFacility: string;initial: Appointment|null;close:()=>void;saved:(a:Appointment)=>void}) {
  const base=pathFor(org);
  const [facilityId,setFacilityId]=useState(initial?.facilityId??initialFacility);
  const [practitionerId,setPractitionerId]=useState(initial?.practitionerId??'');
  const [roomId,setRoomId]=useState(initial?.roomId??'');
  const [patient,setPatient]=useState<PatientOption|null>(initial?.patient??null);
  const [search,setSearch]=useState('');const [lookup,setLookup]=useState('');const [patientPage,setPatientPage]=useState(1);
  const [patients,setPatients]=useState<Page<PatientOption>|null>(null);
  const [resources,setResources]=useState<Resources>({rooms:[],practitioners:[]});
  const [resourceLoading,setResourceLoading]=useState(true);const [patientLoading,setPatientLoading]=useState(false);
  const [startsAt,setStartsAt]=useState('');
  const facilityZone=facilities.find(f=>f.id===facilityId)?.timezone??zone;
  const [bookingDate,setBookingDate]=useState(()=>facilityDate(initial?.startsAt??new Date(),facilities.find(f=>f.id===(initial?.facilityId??initialFacility))?.timezone??zone));
  const [duration,setDuration]=useState(initial ? Math.round((Date.parse(initial.endsAt)-Date.parse(initial.startsAt))/60000) : 15);
  const [type,setType]=useState<VisitType>(initial?.type??'CONSULTATION');const [reason,setReason]=useState(initial?.reason??'');
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const request=useRef<{body: string; id: string}|null>(null);
  useEffect(()=>{const c=new AbortController();setResources({rooms:[],practitioners:[]});if(!facilityId){setResourceLoading(false);return()=>c.abort();}setResourceLoading(true);read<Resources>(`${base}/resources?facilityId=${facilityId}`,c.signal).then(setResources).catch(e=>{if(!c.signal.aborted)setError(message(e));}).finally(()=>{if(!c.signal.aborted)setResourceLoading(false);});return()=>c.abort();},[base,facilityId]);
  useEffect(()=>{const c=new AbortController();setPatients(null);if(lookup.length<2)return()=>c.abort();setPatientLoading(true);read<Page<PatientOption>>(`${base}/patient-options?${new URLSearchParams({search:lookup,page:String(patientPage)})}`,c.signal).then(setPatients).catch(e=>{if(!c.signal.aborted)setError(message(e));}).finally(()=>{if(!c.signal.aborted)setPatientLoading(false);});return()=>c.abort();},[base,lookup,patientPage]);
  async function submit(e: FormEvent) {
    e.preventDefault();setError('');if(!patient){setError('Search for and select a patient.');return;}
    const date=new Date(startsAt);if(!startsAt||!Number.isFinite(date.getTime())){setError('Select an available appointment time.');return;}
    if(!resources.practitioners.some(p=>p.id===practitionerId) || (roomId && !resources.rooms.some(r=>r.id===roomId))){setError('Choose currently available practitioner and room options.');return;}
    const body={facilityId,patientId:patient.id,practitionerId,roomId:roomId||null,startsAt:date.toISOString(),durationMinutes:duration,type,reason:reason.trim()||null};
    const fingerprint=JSON.stringify(body);
    if(request.current?.body!==fingerprint)request.current={body:fingerprint,id:crypto.randomUUID()};
    setBusy(true);
    try {saved(await apiJson<Appointment>(initial?`${base}/${initial.id}`:base,{method:initial?'PUT':'POST',body:JSON.stringify({...body,...(initial?{expectedVersion:initial.version}:{requestId:request.current!.id})})}));}catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <div className="ap-panel" role="region" aria-label={initial?'Reschedule appointment':'Book appointment'}><h2>{initial?`Reschedule ${initial.number}`:'Book appointment'}</h2><p>Booking dates and times use <strong>{facilityZone}</strong>. The complete appointment must fit published availability.</p>{error && <p className="ap-error" role="alert">{error}</p>}
    <form onSubmit={submit}><fieldset disabled={busy}><div className="ap-grid">
      <label>Booking facility<select required value={facilityId} onChange={e=>{setFacilityId(e.target.value);setPractitionerId('');setRoomId('');}}><option value="">Select facility</option>{facilities.filter(f=>f.status==='ACTIVE').map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      <label>Practitioner<select required disabled={resourceLoading} value={practitionerId} onChange={e=>{setPractitionerId(e.target.value);const p=resources.practitioners.find(p=>p.id===e.target.value);if(p)setDuration(Math.max(5,Math.min(480,p.consultationDurationMinutes)));}}><option value="">Select practitioner</option>{resources.practitioners.map(p=><option key={p.id} value={p.id}>{person(p.membership.user)}</option>)}</select></label>
      <label>Room<select disabled={resourceLoading} value={roomId} onChange={e=>setRoomId(e.target.value)}><option value="">No room</option>{resources.rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label>Appointment type<select value={type} onChange={e=>setType(e.target.value as VisitType)}>{(['CONSULTATION','FOLLOW_UP','PROCEDURE','OTHER'] as const).map(t=><option key={t} value={t}>{label(t)}</option>)}</select></label>
      <label>Appointment date ({facilityZone})<input required type="date" value={bookingDate} onChange={e=>setBookingDate(e.target.value)}/></label><label>Duration (minutes)<input required type="number" min={5} max={480} step={1} value={duration} onChange={e=>setDuration(Number(e.target.value))}/></label>
    </div>
    {!resourceLoading && resources.practitioners.length===0 && <p>No eligible practitioners. In Staff, assign an active staff member to this facility, then create or activate their practitioner profile.</p>}
    <div className="ap-patient"><strong>Patient: {patient?`${person(patient)} · ${patient.medicalRecordNumber}`:'None selected'}</strong>{!initial && <><label>Patient search<input value={search} minLength={2} maxLength={100} placeholder="At least 2 characters of name or MRN" onChange={e=>setSearch(e.target.value)}/></label><button type="button" disabled={search.trim().length<2||patientLoading} onClick={()=>{setLookup(search.trim());setPatientPage(1);}}>Find patients</button>{patientLoading && <p>Searching…</p>}{patients && <><ul>{patients.data.map(p=><li key={p.id}><button type="button" aria-pressed={patient?.id===p.id} onClick={()=>setPatient(p)}>{person(p)} · {p.medicalRecordNumber}</button></li>)}</ul>{patients.data.length===0 && <p>No active patients found. Register the patient in Patients first.</p>}<button type="button" disabled={patientPage<=1} onClick={()=>setPatientPage(v=>v-1)}>Previous results</button><span> {patientPage} / {Math.max(patients.meta.totalPages,1)} </span><button type="button" disabled={patientPage>=patients.meta.totalPages} onClick={()=>setPatientPage(v=>v+1)}>More patients</button></>}</>}</div>
    <AppointmentSlotPicker org={org} facilityId={facilityId} practitionerId={practitionerId} date={bookingDate} duration={duration} patientId={patient?.id} roomId={roomId} excludeAppointmentId={initial?.id} initial={initial?.startsAt} value={startsAt} onChange={setStartsAt}/>
    <label>Booking reason (optional; up to 500 characters)<textarea maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    {initial && <p>Saving returns the appointment to scheduled. The patient stays the same. On a stale-edit error, close this form and reopen the appointment before retrying.</p>}
    <div className="ap-toolbar"><button disabled={resourceLoading||!patient||!startsAt}>{busy?'Saving…':initial?'Save changes':'Create appointment'}</button><button type="button" onClick={close}>Close</button></div></fieldset></form></div>;
}
function AppointmentDetail({value,org,canUpdate,canEncounterRead,canEncounterCreate,close,edit,refresh,changed}: {value:Appointment;org:string;canUpdate:boolean;canEncounterRead:boolean;canEncounterCreate:boolean;close:()=>void;edit:()=>void;refresh:()=>void;changed:(a:Appointment)=>void}) {
  const [error,setError]=useState('');const [note,setNote]=useState('');const [busy,setBusy]=useState(false);
  async function change(status: Status){setBusy(true);setError('');try{changed(await apiJson<Appointment>(`${pathFor(org)}/${value.id}/status`,{method:'PATCH',body:JSON.stringify({expectedVersion:value.version,status,note:note.trim()||undefined})}));}catch(e){setError(message(e));}finally{setBusy(false);}}
  return <section className="ap-panel" aria-label="Appointment details"><div className="ap-heading"><h2>{value.number}</h2><button disabled={busy} onClick={close}>Close details</button></div><p><strong>{person(value.patient)}</strong> · {value.patient.medicalRecordNumber}</p><p>{stamp(value.startsAt)} – {clock(value.endsAt)} · {label(value.type)} · <strong>{label(value.status)}</strong></p><p>{value.facility.name} · {person(value.practitioner.membership.user)} · {value.room?.name??'No room'}</p>{value.reason && <p>Booking reason: {value.reason}</p>}{error && <p role="alert" className="ap-error">{error} <button onClick={refresh}>Reload details</button></p>}
    {value.encounter && <p>Visit {value.encounter.number} manages this appointment's lifecycle. Use Encounters for further status changes.</p>}
    {canEncounterRead && (value.encounter || (canEncounterCreate && ['CHECKED_IN','IN_PROGRESS'].includes(value.status))) && <p><Link to={value.encounter?`/encounters?encounterId=${value.encounter.id}`:`/encounters?appointmentId=${value.id}`}>{value.encounter?'Open encounter':'Create encounter'}</Link></p>}
    {canUpdate && !value.encounter && <fieldset disabled={busy}><label>Status note (required for cancellation)<textarea value={note} maxLength={500} onChange={e=>setNote(e.target.value)}/></label><div className="ap-toolbar">{['SCHEDULED','CONFIRMED'].includes(value.status) && <button onClick={edit}>Reschedule / edit</button>}{nextStatuses[value.status].filter(s=>s!=='NO_SHOW'||Date.parse(value.startsAt)<=Date.now()).map(s=><button key={s} disabled={s==='CANCELLED'&&!note.trim()} onClick={()=>void change(s)}>{label(s)}</button>)}</div></fieldset>}
    <h3>Change history</h3><ol className="ap-history">{value.events?.map(e=><li key={e.id}><strong>{label(e.action)} → {label(e.snapshot.status)}</strong><p>{stamp(e.createdAt)} · {e.actorName} · version {e.snapshot.version}</p><p>Scheduled: {stamp(e.snapshot.startsAt)} – {clock(e.snapshot.endsAt)} · {label(e.snapshot.type)}</p>{e.note && <p>{e.note}</p>}{e.snapshot.reason && <p>Booking reason: {e.snapshot.reason}</p>}</li>)}</ol>
  </section>;
}
