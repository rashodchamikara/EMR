import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { apiFetch, apiJson } from '../api/api-client';
import { carePath, careError, type Investigation, type ReportFile } from './care.types';
import { downloadReport } from './care-ui';
import { StructuredResults } from './StructuredResults';
import './investigations.css';

type Kind = 'LAB' | 'IMAGING' | 'OTHER';
type Status = 'ISSUED' | 'DRAFT' | 'CANCELLED';
type WorkOrder = {
  id: string; encounterId: string; kind:Kind; status:Status; version:number;
  content:Investigation; createdAt:string; updatedAt:string; reports:ReportFile[];
  structuredResult:{id:string;status:string;version:number;updatedAt:string;reviewedAt:string|null}|null;
  encounter:{number:string;status:string;facilityId:string;facility:{name:string};patient:{id:string;firstName:string;lastName:string;medicalRecordNumber:string}};
};
type Page = {data:WorkOrder[];meta:{page:number;limit:number;total:number;totalPages:number}};
const formatDate = (s:string) => new Date(s).toLocaleString();

export function InvestigationsPage() {
  const {user} = useAuth();
  const org = user?.organizationId;
  const permissions = user?.permissions ?? [];
  const allowed = permissions.includes('encounters.read') && permissions.includes('care.read');
  if (!org) return <p>Select an organization first.</p>;
  if (!allowed) return <p>Investigations access requires encounters.read and care.read.</p>;
  return <InvestigationWorklist key={org} org={org} permissions={permissions}/>;
}

function InvestigationWorklist({org,permissions}:{org:string;permissions:string[]}) {
  const [kind,setKind] = useState<Kind>('LAB');
  const [status,setStatus] = useState<Status>('ISSUED');
  const [search,setSearch] = useState('');
  const [term,setTerm] = useState('');
  const [page,setPage] = useState(1);
  const [refresh,setRefresh] = useState(0);
  const [data,setData] = useState<Page|null>(null);
  const [selected,setSelected] = useState<string|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [file,setFile] = useState<File|null>(null);
  const canUpload = permissions.includes('care.reports.upload');
  const canReview = permissions.includes('care.write');
  const base = `/organizations/${org}`;
  useEffect(()=>{
    const c = new AbortController();
    const q = new URLSearchParams({kind,status,page:String(page),limit:'20'});
    if(term)q.set('search',term);
    setLoading(true);setError('');setData(null);
    apiJson<Page>(`${base}/investigations?${q.toString()}`,{signal:c.signal})
      .then(d=>{if(!c.signal.aborted)setData(d);})
      .catch(e=>{if(!c.signal.aborted)setError(careError(e));})
      .finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return ()=>c.abort();
  },[base,kind,status,term,page,refresh]);
  const row = data?.data.find(r=>r.id===selected) ?? null;
  const careBase = row ? carePath(org,row.encounterId) : '';
  function reload(){setRefresh(v=>v+1);}
  async function upload(e:FormEvent) {
    e.preventDefault();
    if(!row||!file)return;
    if(file.size>8*1024*1024){setError('Maximum file size is 8 MiB.');return;}
    setBusy(true);setError('');setNotice('');
    try {
      const form = new FormData();
      form.set('file',file);
      form.set('requestId',crypto.randomUUID());
      form.set('expectedVersion',String(row.version));
      const response = await apiFetch(`${careBase}/orders/${row.id}/reports`,{method:'POST',body:form});
      if(!response.ok){
        let message = `Upload failed (HTTP ${response.status}).`;
        if(response.headers.get('content-type')?.includes('application/json')){
          const body: {message?:string|string[]} = await response.json();
          message = Array.isArray(body.message)?body.message.join(', '):body.message??message;
        }
        throw new Error(message);
      }
      setFile(null);setSelected(null);setNotice('Report uploaded. Reopen the order to view it.');reload();
    }catch(e){setError(careError(e));}finally{setBusy(false);}
  }
  return <main className="investigation-worklist">
    <header><div><h1>Laboratory & radiology worklist</h1><p>Issued investigations, reports and clinician result review</p></div><button type="button" onClick={reload} disabled={loading||busy}>Refresh</button></header>
    <div className="iw-filters">
      <label>Department<select value={kind} onChange={e=>{setKind(e.target.value as Kind);setSelected(null);setPage(1);}}><option value="LAB">Laboratory</option><option value="IMAGING">Radiology / imaging</option><option value="OTHER">Other investigations</option></select></label>
      <label>Order status<select value={status} onChange={e=>{setStatus(e.target.value as Status);setSelected(null);setPage(1);}}><option value="ISSUED">Issued (ready for reporting)</option><option value="DRAFT">Draft (not ready)</option><option value="CANCELLED">Cancelled</option></select></label>
      <form onSubmit={e=>{e.preventDefault();setTerm(search.trim());setPage(1);setSelected(null);}}><label>Patient / MRN / encounter<input value={search} maxLength={100} onChange={e=>setSearch(e.target.value)} placeholder="Search by name, MRN or encounter" /></label><button type="submit">Search</button><button type="button" onClick={()=>{setSearch('');setTerm('');setPage(1);}}>Clear</button></form>
    </div>
    {error&&<p role="alert" className="iw-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {loading?<p>Loading investigations…</p>:data&&<>
      <p>{data.meta.total} matching investigations · Page {data.meta.page} of {Math.max(1,data.meta.totalPages)}</p>
      <div className="iw-table-wrap"><table><thead><tr><th>Patient / MRN</th><th>Encounter</th><th>Investigation</th><th>Priority</th><th>Report status</th><th>Action</th></tr></thead><tbody>
      {data.data.map(r=><tr key={r.id}>
        <td><strong>{r.encounter.patient.firstName} {r.encounter.patient.lastName}</strong><small>{r.encounter.patient.medicalRecordNumber}</small></td>
        <td>{r.encounter.number}<small>{r.encounter.facility.name}</small></td>
        <td>{r.content.name}<small>{formatDate(r.createdAt)}</small></td>
        <td>{r.content.priority??'ROUTINE'}</td>
        <td>{r.structuredResult?.status??'NO STRUCTURED RESULT'}<small>{r.reports.filter(f=>f.status==='AVAILABLE').length} attachment(s)</small></td>
        <td><button type="button" onClick={()=>{setSelected(v=>v===r.id?null:r.id);setFile(null);setError('');}}> {selected===r.id?'Close':'Open request'} </button></td>
      </tr>)}
      {data.data.length===0&&<tr><td colSpan={6}>No investigations found for these filters or your assigned facilities.</td></tr>}
      </tbody></table></div>
      <div className="iw-pagination"><button disabled={page===1} onClick={()=>{setPage(p=>p-1);setSelected(null);}}>Previous</button><button disabled={page>=data.meta.totalPages} onClick={()=>{setPage(p=>p+1);setSelected(null);}}>Next</button></div>
    </>}
    {row&&<section className="iw-details" aria-label="Investigation details">
      <header><div><h2>{row.content.name}</h2><p>{row.kind} · {row.status} · {row.encounter.number} · {row.encounter.patient.medicalRecordNumber}</p></div><Link to={`/encounters?encounterId=${encodeURIComponent(row.encounterId)}`}>Open full encounter</Link></header>
      <p><strong>Clinical indication:</strong> {row.content.indication||'Not provided'} </p><p><strong>Instructions:</strong> {row.content.instructions||'None'}</p>
      <h3>Attached reports</h3>
      {row.reports.filter(r=>r.status==='AVAILABLE').length===0?<p>No reports attached.</p>:<ul>{row.reports.filter(r=>r.status==='AVAILABLE').map(report=><li key={report.id}>{report.name} · {formatDate(report.createdAt)} · {report.uploadedBy} <button type="button" onClick={()=>void downloadReport(careBase,row.id,report).catch(e=>setError(careError(e)))}>Download</button></li>)}</ul>}
      {row.status==='ISSUED'&&canUpload&&<form onSubmit={e=>void upload(e)}><label>Upload PDF / PNG / JPEG report (max 8 MiB)<input type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><button type="submit" disabled={busy||!file}>{busy?'Uploading…':'Upload report'}</button></form>}
      {row.status==='ISSUED'&&<StructuredResults key={row.id} base={careBase} orderId={row.id} orderStatus={row.status} canEnter={canUpload} canReview={canReview&&['IN_PROGRESS','COMPLETED'].includes(row.encounter.status)}/>}
      {row.status!=='ISSUED'&&<p>This request must be issued by the doctor before reporting.</p>}
      <p className="iw-tip">After saving or finalizing results, select Refresh to update the worklist status. Clinical review follows existing encounter permissions.</p>
    </section>}
  </main>;
}
