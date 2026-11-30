import { useEffect, useRef, useState } from 'react';
import { apiJson } from '../api/api-client';
import { useAuth } from '../auth/useAuth';
export type Page<T>={items:T[];total:number;page:number};
export const message=(e:unknown)=>e instanceof Error?e.message:'Request failed.';
export const units=(n:number)=>n/1000;
export const date=(s:string|null)=>s?s.slice(0,10):'—';
export const status=(s:string)=>s.replaceAll('_',' ');
export function useResource<T>(path:string,revision=0){
 const [result,setResult]=useState<{key:string;data?:T;error?:string}|null>(null);
 const key=`${path}|${revision}`;
 useEffect(()=>{
  if(!path)return;const c=new AbortController();
  apiJson<T>(path,{signal:c.signal}).then(data=>{if(!c.signal.aborted)setResult({key,data});}).catch(e=>{if(!c.signal.aborted)setResult({key,error:message(e)});});
  return()=>c.abort();
 },[path,key]);
 const current=result?.key===key?result:null;
 return {data:current?.data,error:current?.error??'',loading:!!path&&!current};
}
export function useDebounced(value:string,ms=400){const [stable,setStable]=useState(value);useEffect(()=>{const id=setTimeout(()=>setStable(value),ms);return()=>clearTimeout(id);},[value,ms]);return stable;}
export function usePharmacyMutation(onSuccess:()=>void){
 const {user}=useAuth();
 const requests=useRef(new Map<string,string>()),locked=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function mutate(path:string,body:Record<string,unknown>){
  if(locked.current)return false;
  locked.current=true;setBusy(true);setError('');setNotice('');
  const key=(user?.userId??'')+'|'+path+'|'+JSON.stringify(body);let storageKey='',requestId=requests.current.get(key)??crypto.randomUUID();
  try{const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));storageKey='emr-pharmacy-op-'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');requestId=sessionStorage.getItem(storageKey)??requestId;sessionStorage.setItem(storageKey,requestId);}catch{/* Storage may be disabled; retain in-memory fallback. */}
  requests.current.set(key,requestId);
  try{await apiJson(path,{method:'POST',body:JSON.stringify({...body,requestId})});requests.current.delete(key);try{if(storageKey)sessionStorage.removeItem(storageKey);}catch{/* ignore */}setNotice('Saved successfully.');onSuccess();return true;}
  catch(e){setError(message(e)+' Refresh and verify before changing an uncertain transaction. Retrying identical input reuses the request ID in this browser tab when storage is available.');return false;}
  finally{locked.current=false;setBusy(false);}
 }
 return {mutate,busy,error,notice};
}
