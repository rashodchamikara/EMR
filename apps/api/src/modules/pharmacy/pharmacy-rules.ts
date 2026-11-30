import { BadRequestException } from '@nestjs/common';
export function milli(value: number, allowZero = false): number {
  const n = Math.round(value * 1000);
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(n / 1000 - value) > 1e-9 || n < (allowZero ? 0 : 1) || n > 100000000)
    throw new BadRequestException('Quantity must be within 0.001–100000 units (up to 3 decimals).');
  return n;
}
export function localDay(timezone: string, now = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:timezone, year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get = (k:string) => Number(parts.find(p=>p.type===k)?.value);
  return new Date(Date.UTC(get('year'),get('month')-1,get('day')));
}
export function expiryDate(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new BadRequestException('Use YYYY-MM-DD expiry date.');
  const d = new Date(s+'T00:00:00Z');
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==s) throw new BadRequestException('Invalid expiry date.');
  return d;
}
export function usable(b:{status:string;expiry:Date|null;remainingMilli:number}, day:Date) {
  return b.status==='AVAILABLE' && b.remainingMilli>0 && (!b.expiry || b.expiry>=day);
}
export function fefo<T extends {expiry:Date|null;createdAt:Date;id:string}>(batches:T[]):T[] {
  return [...batches].sort((a,b)=>(a.expiry?.getTime()??Infinity)-(b.expiry?.getTime()??Infinity) || a.createdAt.getTime()-b.createdAt.getTime() || a.id.localeCompare(b.id));
}
export const norm = (s:unknown) => typeof s==='string' ? s.trim().replace(/\s+/g,' ').toLowerCase() : '';
export function identityMatches(p:{name:string;strength:string;form:string;unit:string}, m:Record<string,unknown>) {
  return ['name','strength','form'].every(k=>norm(p[k as 'name'|'strength'|'form'])===norm(m[k])) && norm(p.unit)===norm(m.quantityUnit);
}
