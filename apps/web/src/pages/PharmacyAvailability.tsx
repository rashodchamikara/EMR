import { useEffect, useState } from 'react';
import { apiJson } from '../api/api-client';
import type { Medication } from './care.types';
export type PharmacyStock={status:'AVAILABLE'|'INSUFFICIENT'|'OUT_OF_STOCK'|'NOT_CATALOGUED';availableQuantity:number|null;productId:string|null;lowStock:boolean};
export type PharmacyChoice={id:string;name:string;strength:string;form:string;unit:string;sku:string;type:string;stock:PharmacyStock};
export function stockLabel(s:PharmacyStock){
  if(s.status==='NOT_CATALOGUED')return 'Not matched to a pharmacy product — availability unknown';
  if(s.status==='OUT_OF_STOCK')return 'Out of stock at this facility';
  if(s.status==='INSUFFICIENT')return 'Insufficient stock for this prescription';
  return s.lowStock?'Available — low stock':'Available at this facility';
}
export function PharmacyCataloguePicker({base,query,onSelect,selectedId}:{base:string;query:string;selectedId?:string;onSelect:(p:PharmacyChoice)=>void}){
 const [state,setState]=useState<{key:string;items:PharmacyChoice[];error:string}|null>(null);
 const term=query.trim(),key=base+'|'+term;
 useEffect(()=>{
   if(term.length<2||selectedId)return;
   const c=new AbortController();const t=setTimeout(()=>{
     apiJson<PharmacyChoice[]>(`${base}/pharmacy-catalogue?q=${encodeURIComponent(term)}`,{signal:c.signal}).then(items=>{if(!c.signal.aborted)setState({key,items,error:''});}).catch(e=>{if(!c.signal.aborted)setState({key,items:[],error:e instanceof Error?e.message:'Catalogue lookup failed.'});});
   },400);return()=>{clearTimeout(t);c.abort();};
 },[base,term,key,selectedId]);
 if(term.length<2||selectedId)return null;
 const current=state?.key===key?state:null;
 return <div className="care-lookup" aria-label="Facility pharmacy catalogue"><strong>Facility pharmacy catalogue</strong>
   <p>Choose an exact product. Similar names are not medication alternatives.</p>
   {!current?<p role="status">Checking catalogue…</p>:current.error?<p role="alert">{current.error} Manual prescribing remains available.</p>:current.items.length===0?<p>No catalogue matches. Continue manually if appropriate.</p>:current.items.map(p=><article key={p.id}>
    <strong>{p.name} · {p.strength} · {p.form} · {p.type.replaceAll("_"," ")}</strong><p>SKU {p.sku} · {stockLabel(p.stock)} {p.stock.availableQuantity!==null&&`(${p.stock.availableQuantity} ${p.unit})`}</p>
    <button type="button" onClick={()=>onSelect(p)}>Select exact product</button>
   </article>)}
 </div>;
}
export function PharmacyAvailability({base,med}:{base:string;med:Medication}){
 const [state,setState]=useState<{key:string;stock?:PharmacyStock;error?:string}|null>(null);
 const request={name:med.name,strength:med.strength,form:med.form,quantityUnit:med.quantityUnit,pharmacyProductId:med.pharmacyProductId,quantity:med.quantity};
 const payload=JSON.stringify(request),key=base+'|'+payload;
 const ready=!!(med.name.trim()&&med.strength.trim()&&med.form.trim()&&med.quantityUnit.trim())&&(med.quantity===undefined||(Number.isFinite(med.quantity)&&med.quantity>0&&med.quantity<=100000));
 useEffect(()=>{
   if(!ready)return;
   const c=new AbortController();const t=setTimeout(()=>{
     apiJson<PharmacyStock>(`${base}/pharmacy-availability`,{method:'POST',body:payload,signal:c.signal}).then(stock=>{if(!c.signal.aborted)setState({key,stock});}).catch(e=>{if(!c.signal.aborted)setState({key,error:e instanceof Error?e.message:'Stock check failed.'});});
   },350);return()=>{clearTimeout(t);c.abort();};
 },[base,key,payload,ready]);
 if(!ready)return <p className="ph-availability">Enter medicine identity, strength, form and dispensing unit to check facility stock.</p>;
 const current=state?.key===key?state:null;
 if(!current)return <p className="ph-availability" role="status">Checking facility stock…</p>;
 if(!current.stock)return <p className="ph-availability ph-warning" role="status">Stock check unavailable: {current.error}. Prescribing is not blocked.</p>;
 const s=current.stock;
 return <div className={`ph-availability ${s.status==='AVAILABLE'&&!s.lowStock?'ph-good':'ph-warning'}`} role="status"><strong>{stockLabel(s)}</strong>
 {s.availableQuantity!==null&&<p>{s.availableQuantity} {med.quantityUnit} currently usable. {med.quantity!==undefined?`Requested: ${med.quantity}.`:''}</p>}
 {s.status!=='AVAILABLE'&&<p>Continue prescribing if clinically appropriate, or choose a different clinically appropriate product yourself.</p>}
 <small>Availability is advisory, not reserved; the pharmacy rechecks stock when dispensing.</small></div>;
}
