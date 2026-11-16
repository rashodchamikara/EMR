import { useEffect, useRef, useState } from 'react';
import { apiJson } from '../api/api-client';
import { careError } from './care.types';
import { useCareDirty } from './care-ui';
export function NoteSummary({base,text,onApply}:{base:string;text:string;onApply:(text:string)=>void}){
 const [draft,setDraft]=useState(''),[source,setSource]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const abort=useRef<AbortController|null>(null);useEffect(()=>()=>abort.current?.abort(),[]);useCareDirty(busy||!!draft);
 async function summarize(){const c=new AbortController();abort.current?.abort();abort.current=c;setBusy(true);setError('');setDraft('');setSource(text);
 try{const result=await apiJson<{text:string}>(`${base}/summarize`,{method:'POST',body:JSON.stringify({text}),signal:c.signal});if(!c.signal.aborted)setDraft(result.text);}catch(e){if(!c.signal.aborted)setError(careError(e));}finally{if(!c.signal.aborted)setBusy(false);}}
 return <div className="care-voice"><button type="button" disabled={busy||!text.trim()} onClick={()=>void summarize()}>{busy?'Drafting summary…':'Draft AI summary'}</button><small>Sends only this notes field to OpenAI. Review the draft before replacing your note; nothing is saved automatically.</small>{error&&<p role="alert">{error}</p>}{draft&&<div><label>Review AI summary<textarea maxLength={10000} value={draft} onChange={e=>setDraft(e.target.value)}/></label>{source!==text&&<p>Your note changed. Generate a new summary before applying it.</p>}<button type="button" disabled={source!==text} onClick={()=>{if(window.confirm('Replace the notes field with this reviewed summary?')){onApply(draft);setDraft('');}}}>Use reviewed summary</button><button type="button" onClick={()=>setDraft('')}>Discard summary</button></div>}</div>;
}
