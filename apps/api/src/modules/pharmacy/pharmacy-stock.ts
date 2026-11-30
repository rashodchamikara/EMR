import type { Prisma } from '../../generated/prisma/client';
import { identityMatches, localDay, milli, usable } from './pharmacy-rules';
export async function catalogue(tx:Prisma.TransactionClient, org:string, facilityId:string, q:string) {
  return tx.pharmacyProduct.findMany({where:{organizationId:org,active:true,OR:[{name:{contains:q}},{genericName:{contains:q}},{brandName:{contains:q}},{sku:{contains:q}},{barcode:{contains:q}}]},orderBy:[{name:'asc'},{id:'asc'}],take:30,include:{inventories:{where:{facilityId},include:{batches:true}}}});
}
export async function matchProduct(tx:Prisma.TransactionClient,org:string,med:Record<string,unknown>) {
  const name=typeof med.name==='string'?med.name:'';
  if (!name.trim()) return null;
  const id=typeof med.pharmacyProductId==='string'?med.pharmacyProductId:null;
  const rows=await tx.pharmacyProduct.findMany({where:{organizationId:org,active:true,...(id?{id}:{name:{equals:name}})},take:101});
  const matches=rows.filter(p=>identityMatches(p,med));
  return matches.length===1 && rows.length<=100 ? matches[0] : null;
}
export function stockSummary(batches:{status:string;expiry:Date|null;remainingMilli:number}[],reorderMilli:number,day:Date,requested=1){
  const available=batches.filter(b=>usable(b,day)).reduce((s,b)=>s+b.remainingMilli,0);
  return {status:available===0?'OUT_OF_STOCK':available<requested?'INSUFFICIENT':'AVAILABLE',availableQuantity:available/1000,lowStock:available<=reorderMilli};
}
export async function availability(tx:Prisma.TransactionClient,org:string,facility:{id:string;timezone:string}, med:Record<string,unknown>) {
  const product=await matchProduct(tx,org,med);
  if(!product) return {status:'NOT_CATALOGUED',availableQuantity:null,productId:null,lowStock:false};
  const inventory=await tx.pharmacyInventory.findUnique({where:{facilityId_productId:{facilityId:facility.id,productId:product.id}},include:{batches:true}});
  const day=localDay(facility.timezone);
  const requested=typeof med.quantity==='number'?milli(med.quantity):1;
  return {...stockSummary(inventory?.batches??[],inventory?.reorderMilli??0,day,requested),productId:product.id};
}
