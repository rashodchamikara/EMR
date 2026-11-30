import { useEffect, useState, type FormEvent } from 'react';
import { apiJson } from '../api/api-client';
import { careError } from './care.types';
import { useCareDirty } from './care-ui';
type Flag = 'NORMAL'|'LOW'|'HIGH'|'CRITICAL'|'UNKNOWN';
type Measurement = {name:string;value:string;unit:string;referenceRange:string;flag:Flag};
type Event = {id:string;version:number;action:string;actorName:string;createdAt:string;snapshot:unknown};
type Result = {id:string;version:number;status:'DRAFT'|'FINAL'|'REVIEWED';measurements:Measurement[];interpretation:string;reviewNote:string;finalizedAt:string|null;reviewedAt:string|null;events:Event[]};
const blank = ():Measurement=>({name:'',value:'',unit:'',referenceRange:'',flag:'UNKNOWN'});
const flags:Flag[]=['UNKNOWN','NORMAL','LOW','HIGH','CRITICAL'];
export function StructuredResults({base,orderId,orderStatus,canEnter,canReview}:{base:string;orderId:string;orderStatus:string;canEnter:boolean;canReview:boolean}) {
 const path=`${base}/orders/${orderId}/structured-result`;
 const [result,setResult]=useState<Result|null>(null);
 const [rows,setRows]=useState<Measurement[]>([blank()]);
 const [interpretation,setInterpretation]=useState('');
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [dirty,setDirty]=useState(false);
 useCareDirty(dirty||busy);
 const adopt=(r:Result|null)=>{setResult(r);setRows(r?.measurements.map(x=>({...x}))??[blank()]);setInterpretation(r?.interpretation??'');setDirty(false);};
 async function reload(){setLoading(true);setError('');try{adopt(await apiJson<Result|null>(path));}catch(e){setError(careError(e));}finally{setLoading(false);}}
 useEffect(()=>{const controller=new AbortController();setLoading(true);setResult(null);apiJson<Result|null>(path,{signal:controller.signal}).then(r=>{if(!controller.signal.aborted)adopt(r);}).catch(e=>{if(!controller.signal.aborted)setError(careError(e));}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return ()=>controller.abort();},[path]);
 const update=(index:number,field:keyof Measurement,value:string)=>{setRows(old=>old.map((r,i)=>i===index?{...r,[field]:value}:r));setDirty(true);};
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setError('');setMessage('');try{const next=await apiJson<Result>(path,{method:'PUT',body:JSON.stringify({expectedVersion:result?.version??0,measurements:rows,interpretation})});adopt(next);setMessage('Draft results saved. Not yet final.');}catch(e){setError(careError(e));}finally{setBusy(false);}}
 async function act(action:'finalize'|'review'|'reopen'){
   if(dirty){setError('Save or discard local edits before changing status.');return;}
   const note=action==='reopen'?window.prompt('Correction reason (at least 5 characters):'):action==='review'?window.prompt('Clinical review note (optional):',''):'';
   if(note===null)return;
   if(action==='reopen' && note.trim().length<5){setError('Enter a correction reason of at least 5 characters.');return;}
   setBusy(true);setError('');setMessage('');try{const next=await apiJson<Result>(`${path}/${action}`,{method:'POST',body:JSON.stringify({expectedVersion:result?.version,action:action.toUpperCase(),note:note??''})});adopt(next);setMessage(action==='review'?'Clinical review recorded.':action==='finalize'?'Results finalized.':'Result reopened. Previous versions preserved.');}catch(e){setError(careError(e));}finally{setBusy(false);}
 }
 const editable=orderStatus==='ISSUED'&&canEnter&&(!result||result.status==='DRAFT');
 return <section className="care-section" aria-label="Structured diagnostic results" style={{marginTop:12,padding:12,border:'1px solid #d4dae2',borderRadius:8}}>
  <header style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><h5>Structured diagnostic results</h5><button type="button" disabled={busy||loading} onClick={()=>{if(!dirty||window.confirm('Discard unsaved result changes?'))void reload();}}>Refresh</button></header>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {loading?<p>Loading results…</p>:<>
  <p>Status: <strong>{result?.status??'NOT ENTERED'}</strong>{result?` · Version ${result.version}`:''}</p>
  {result?.reviewedAt&&<p>Reviewed {new Date(result.reviewedAt).toLocaleString()} · {result.reviewNote||'No note'}</p>}
  {(editable||result)&&<form onSubmit={e=>void save(e)}>
   <div style={{overflowX:'auto'}}><table style={{width:'100%'}}><thead><tr><th>Test / analyte</th><th>Value</th><th>Unit</th><th>Lab reference range</th><th>Flag</th><th></th></tr></thead><tbody>
   {rows.map((m,i)=><tr key={i}>{(['name','value','unit','referenceRange','flag'] as const).map(k=><td key={k}>{k==='flag'?<select disabled={!editable||busy} value={m.flag} aria-label={`Flag ${i+1}`} onChange={e=>update(i,'flag',e.target.value)}>{flags.map(f=><option key={f}>{f}</option>)}</select>:<input disabled={!editable||busy} required={k==='name'||k==='value'} maxLength={k==='name'?120:k==='value'?80:k==='unit'?40:80} style={{width:k==='name'?160:115}} aria-label={`${k} ${i+1}`} value={m[k]} onChange={e=>update(i,k,e.target.value)}/>}</td>)}<td>{editable&&rows.length>1&&<button type="button" disabled={busy} onClick={()=>{setRows(x=>x.filter((_,j)=>j!==i));setDirty(true);}}>Remove</button>}</td></tr>)}
   </tbody></table></div>
   <label>Report interpretation (entered by reporting staff, not AI)<textarea disabled={!editable||busy} maxLength={4000} value={interpretation} onChange={e=>{setInterpretation(e.target.value);setDirty(true);}} rows={3} style={{display:'block',width:'100%'}}/></label>
   {editable&&<div className="care-actions"><button type="button" disabled={busy||rows.length>=60} onClick={()=>{setRows(x=>[...x,blank()]);setDirty(true);}}>Add measurement</button><button type="submit" disabled={busy}>Save draft</button></div>}
  </form>}
  {orderStatus!=='ISSUED'&&<p>Results require an issued, non-cancelled investigation.</p>}
  {canEnter&&result?.status==='DRAFT'&&orderStatus==='ISSUED'&&<button type="button" disabled={busy||dirty} onClick={()=>void act('finalize')}>Finalize results</button>}
  {canReview&&result?.status==='FINAL'&&orderStatus==='ISSUED'&&<button type="button" disabled={busy||dirty} onClick={()=>void act('review')}>Acknowledge clinical review</button>}
  {canReview&&result&&['FINAL','REVIEWED'].includes(result.status)&&orderStatus==='ISSUED'&&<button type="button" disabled={busy||dirty} onClick={()=>void act('reopen')}>Reopen for correction</button>}
  {result&&<details><summary>Result audit history ({result.events.length} events)</summary>{result.events.map(e=><details key={e.id}><summary>v{e.version} · {e.action} · {e.actorName} · {new Date(e.createdAt).toLocaleString()}</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(e.snapshot,null,2)}</pre></details>)}</details>}
  {!result&&!editable&&<p>No structured result recorded.</p>}
  <small>Reference ranges and flags must be verified against the reporting laboratory. Critical results require the facility's separate escalation workflow.</small>
  </>}
 </section>;
}
