import { BadRequestException } from '@nestjs/common';
export function dateValue(value:string):number {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new BadRequestException('Use a YYYY-MM-DD date.');
  const n=Date.parse(value+'T00:00:00Z');
  if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==value||value<'2000-01-01'||value>'2100-12-31')throw new BadRequestException('Invalid calendar date (supported years 2000–2100).');
  return n;
}
export function addDays(value:string,days:number){return new Date(dateValue(value)+days*86400000).toISOString().slice(0,10);}
export function formatLocal(instant:Date,zone:string):string{
  let formatter:Intl.DateTimeFormat;
  try{formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}catch{throw new BadRequestException('Facility timezone is invalid. Correct the facility settings.');}
  const p=Object.fromEntries(formatter.formatToParts(instant).map(v=>[v.type,v.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
// Use facility wall-clock time, never the API host timezone. Reject ambiguous and missing DST times.
export function wallTime(date:string,time:string,zone:string):Date{
  dateValue(date);
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new BadRequestException('Time must be HH:mm (00:00–23:59).');
  const target=`${date}T${time}:00`,utc=Date.parse(target+'Z');
  const offsets=new Set<number>();
  for(let h=-48;h<=48;h+=6){const sample=utc+h*3600000;offsets.add(Date.parse(formatLocal(new Date(sample),zone)+'Z')-sample);}
  const choices=[...offsets].map(offset=>new Date(utc-offset)).filter(d=>formatLocal(d,zone)===target);
  if(choices.length!==1)throw new BadRequestException(`Time ${date} ${time} is ${choices.length?'ambiguous':'nonexistent'} in ${zone}. Choose a time outside the daylight-saving transition.`);
  return choices[0];
}
export type Interval={startsAt:Date;endsAt:Date};
export type AvailabilityInterval=Interval&{kind:string};
export const overlaps=(a:Interval,b:Interval)=>a.startsAt<b.endsAt&&a.endsAt>b.startsAt;
export function mergedAvailability(rows:AvailabilityInterval[]):Interval[]{
  const sorted=rows.filter(r=>r.kind==='AVAILABLE').map(r=>({startsAt:new Date(r.startsAt),endsAt:new Date(r.endsAt)})).sort((a,b)=>+a.startsAt-+b.startsAt);
  const result:Interval[]=[];
  for(const r of sorted){const last=result.at(-1);if(last&&r.startsAt<=last.endsAt){if(r.endsAt>last.endsAt)last.endsAt=r.endsAt;}else result.push(r);}
  return result;
}
export function covers(rows:AvailabilityInterval[],times:Interval):boolean{
  return times.startsAt<times.endsAt&&!rows.some(r=>r.kind==='UNAVAILABLE'&&overlaps(r,times))&&mergedAvailability(rows).some(r=>r.startsAt<=times.startsAt&&r.endsAt>=times.endsAt);
}
export function availableSlots(rows:AvailabilityInterval[],busy:Interval[],range:Interval,duration:number,now=new Date()):Interval[]{
  const result:Interval[]=[];const seen=new Set<number>();
  for(const window of mergedAvailability(rows)){
    // Five-minute increments anchored to each published session; the full visit must fit.
    const start=Math.max(+window.startsAt,+range.startsAt);
    for(let n=start;n<+range.endsAt&&n+duration*60000<=+window.endsAt;n+=300000){
      const slot={startsAt:new Date(n),endsAt:new Date(n+duration*60000)};
      if(n<=+now||seen.has(n)||!covers(rows,slot)||busy.some(b=>overlaps(b,slot)))continue;
      seen.add(n);result.push(slot);
    }
  }
  return result.sort((a,b)=>+a.startsAt-+b.startsAt);
}
