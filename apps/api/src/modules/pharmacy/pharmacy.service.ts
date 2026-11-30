import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client';
import { EncountersRepository } from '../encounters/encounters.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { canonical } from '../care/care-rules';
import { availability, catalogue, matchProduct } from './pharmacy-stock';
import { expiryDate, fefo, localDay, milli, usable } from './pharmacy-rules';
import type { AdjustDto, BatchStatusDto, CloseDto, DispenseDto, OperationDto, ProductDto, ProductUpdateDto, ReceiveDto, ReorderDto } from './pharmacy.dto';
const json=(v:unknown)=>JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const closed=['DISPENSED','CLOSED_WITH_UNISSUED_ITEMS'];
@Injectable()
export class PharmacyService {
 constructor(private readonly repo:EncountersRepository){}
 private async admin(tx:Prisma.TransactionClient, actor:AuthenticatedUser) {
   return actor.roles.includes('SYSTEM_ADMIN') && !!await tx.userSystemRole.findFirst({where:{userId:actor.userId,role:{code:'SYSTEM_ADMIN',permissions:{some:{permission:{code:'pharmacy.manage'}}}},user:{status:'ACTIVE'}}});
 }
 private async facilityWhere(tx:Prisma.TransactionClient,org:string,actor:AuthenticatedUser):Promise<Prisma.FacilityWhereInput>{
   if(!actor.permissions.includes('pharmacy.manage')) throw new ForbiddenException('Pharmacy permission required.');
   if(await this.admin(tx,actor))return {organizationId:org,status:'ACTIVE',organization:{status:'ACTIVE'}};
   if(actor.organizationId!==org || !actor.roles.includes('PHARMACIST'))throw new ForbiddenException('Pharmacist role required.');
   return {organizationId:org,status:'ACTIVE',organization:{status:'ACTIVE'},staffAssignments:{some:{organizationId:org,status:'ACTIVE',endedAt:null,membership:{organizationId:org,userId:actor.userId,status:'ACTIVE',user:{status:'ACTIVE'},roles:{some:{role:{code:'PHARMACIST',permissions:{some:{permission:{code:'pharmacy.manage'}}}}}}}}}};
 }
 async facilities(org:string,actor:AuthenticatedUser){
   return this.repo.db.facility.findMany({where:await this.facilityWhere(this.repo.db,org,actor),select:{id:true,name:true,code:true},orderBy:{name:'asc'}});
 }
 async scope(tx:Prisma.TransactionClient,org:string,fid:string,actor:AuthenticatedUser){
   const facility=await tx.facility.findFirst({where:{...await this.facilityWhere(tx,org,actor),id:fid}});
   if(!facility)throw new ForbiddenException('Active pharmacy facility assignment required.');
   return facility;
 }
 async authorizeSuggestions(org:string,fid:string,actor:AuthenticatedUser){await this.scope(this.repo.db,org,fid,actor);}
 private async mutation(org:string,fid:string,actor:AuthenticatedUser,action:string,dto:OperationDto,work:(tx:Prisma.TransactionClient,facility:{id:string;timezone:string})=>Promise<unknown>,extra=''){
   return this.repo.transaction(org,async tx=>{
     const facility=await this.scope(tx,org,fid,actor);
     const fingerprint=createHash('sha256').update(canonical({dto,extra,action})).digest('hex');
     const prior=await tx.pharmacyOperation.findUnique({where:{id:dto.requestId}});
     if(prior){if(prior.organizationId!==org||prior.facilityId!==fid||prior.actorId!==actor.userId||prior.action!==action||prior.fingerprint!==fingerprint)throw new ConflictException('Request identifier already used.');return prior.result;}
     const result=json(await work(tx,facility));
     await tx.pharmacyOperation.create({data:{id:dto.requestId,organizationId:org,facilityId:fid,actorId:actor.userId,action,fingerprint,result,input:json({dto,extra})}});
     return result;
   });
 }
 private async product(tx:Prisma.TransactionClient,org:string,id:string){const p=await tx.pharmacyProduct.findFirst({where:{organizationId:org,id,active:true}});if(!p)throw new NotFoundException('Active product not found.');return p;}
 private async inventory(tx:Prisma.TransactionClient,org:string,fid:string,pid:string){await this.product(tx,org,pid);return tx.pharmacyInventory.upsert({where:{facilityId_productId:{facilityId:fid,productId:pid}},create:{facilityId:fid,productId:pid},update:{}});}
 async products(org:string,fid:string,actor:AuthenticatedUser,q:string){
   await this.scope(this.repo.db,org,fid,actor);return (await catalogue(this.repo.db,org,fid,q)).map(({inventories,...p})=>({...p,registered:inventories.length>0}));
 }
 createProduct(org:string,fid:string,actor:AuthenticatedUser,dto:ProductDto){
   return this.mutation(org,fid,actor,'CREATE_PRODUCT',dto,async tx=>{
     const {requestId:_,verified:__,...data}=dto;
     if(await tx.pharmacyProduct.findUnique({where:{organizationId_sku:{organizationId:org,sku:data.sku}}}))throw new ConflictException('SKU already exists in this organization.');
     const p=await tx.pharmacyProduct.create({data:{...data,organizationId:org,createdBy:actor.userId}});
     await tx.pharmacyInventory.create({data:{facilityId:fid,productId:p.id}});return {id:p.id};
   });
 }
 updateProduct(org:string,fid:string,actor:AuthenticatedUser,id:string,dto:ProductUpdateDto){return this.mutation(org,fid,actor,'UPDATE_PRODUCT',dto,async tx=>{
   const p=await this.product(tx,org,id);
   // Catalogue fields are shared by facilities; exact dispensing identity remains immutable.
   await tx.pharmacyProduct.update({where:{id:p.id},data:{brandName:dto.brandName,genericName:dto.genericName,manufacturer:dto.manufacturer,barcode:dto.barcode}});return {id:p.id};
 },id);}
 async stock(org:string,fid:string,actor:AuthenticatedUser,page:number,q:string,alerts=false){
   const f=await this.scope(this.repo.db,org,fid,actor);const day=localDay(f.timezone), soon=new Date(day.getTime()+30*86400000);
   const where={facilityId:fid,product:{organizationId:org,OR:[{name:{contains:q}},{genericName:{contains:q}},{brandName:{contains:q}},{sku:{contains:q}},{barcode:{contains:q}}]}};
   const [rows,total]=await this.repo.db.$transaction([this.repo.db.pharmacyInventory.findMany({where,include:{product:true,batches:{orderBy:{createdAt:'desc'}}},orderBy:[{product:{name:'asc'}},{id:'asc'}],...(!alerts?{skip:(page-1)*25,take:25}:{})}),this.repo.db.pharmacyInventory.count({where})]);
   const items=rows.map(i=>{const available=i.product.active?i.batches.filter(b=>usable(b,day)).reduce((s,b)=>s+b.remainingMilli,0):0;return {...i,availableQuantity:available/1000,lowStock:available<=i.reorderMilli,batches:i.batches.map(b=>({...b,usable:usable(b,day)&&i.product.active,expired:!!b.expiry&&b.expiry<day,expiring:!!b.expiry&&b.expiry>=day&&b.expiry<=soon&&b.remainingMilli>0}))};});
   if(alerts){const flagged=items.filter(i=>i.lowStock||i.batches.some(b=>b.expiring||(b.expired&&b.remainingMilli>0)||(['RECALLED','QUARANTINED'].includes(b.status)&&b.remainingMilli>0)));return {total:flagged.length,page,items:flagged.slice((page-1)*25,page*25)};}
   return {total,page,items};
 }
 async dashboard(org:string,fid:string,actor:AuthenticatedUser){
   const f=await this.scope(this.repo.db,org,fid,actor);const day=localDay(f.timezone),soon=new Date(day.getTime()+30*86400000);
   const rows=await this.repo.db.pharmacyInventory.findMany({where:{facilityId:fid,product:{organizationId:org,active:true}},include:{batches:true}});
   const counts=rows.map(i=>i.batches.filter(b=>usable(b,day)).reduce((s,b)=>s+b.remainingMilli,0));
   const pending=await this.repo.db.careOrder.count({where:this.queueWhere(org,fid,false)});
   return {products:rows.length,pending,low:rows.filter((i,j)=>counts[j]<=i.reorderMilli).length,out:counts.filter(n=>n===0).length,expiring:rows.reduce((s,i)=>s+i.batches.filter(b=>b.expiry&&b.expiry>=day&&b.expiry<=soon&&b.remainingMilli>0).length,0)};
 }
 receive(org:string,fid:string,actor:AuthenticatedUser,dto:ReceiveDto){return this.mutation(org,fid,actor,'RECEIPT',dto,async(tx,f)=>{
   const p=await this.product(tx,org,dto.productId);const expiry=dto.expiry?expiryDate(dto.expiry):null;
   if(p.type==='MEDICINE'&&!expiry)throw new BadRequestException('Medicine expiry date required.');
   if(expiry&&expiry<localDay(f.timezone))throw new BadRequestException('Expired stock cannot be received as usable stock.');
   const inventory=await this.inventory(tx,org,fid,p.id),n=milli(dto.quantity);
   const b=await tx.pharmacyBatch.create({data:{inventoryId:inventory.id,lot:dto.lot,expiry,remainingMilli:n,supplier:dto.supplier}});
   await this.movement(tx,b.id,actor.userId,'RECEIPT',0,n,'Stock received');return {id:b.id};
 });}
 reorder(org:string,fid:string,actor:AuthenticatedUser,dto:ReorderDto){return this.mutation(org,fid,actor,'REORDER',dto,async tx=>{const i=await this.inventory(tx,org,fid,dto.productId);await tx.pharmacyInventory.update({where:{id:i.id},data:{reorderMilli:milli(dto.quantity,true)}});return {id:i.id};});}
 private async batch(tx:Prisma.TransactionClient,org:string,fid:string,id:string){const b=await tx.pharmacyBatch.findFirst({where:{id,inventory:{facilityId:fid,product:{organizationId:org}}}});if(!b)throw new NotFoundException('Batch not found.');return b;}
 private movement(tx:Prisma.TransactionClient,batchId:string,actorId:string,type:string,beforeMilli:number,afterMilli:number,reason:string,orderId?:string){return tx.pharmacyMovement.create({data:{batchId,actorId,type,beforeMilli,afterMilli,deltaMilli:afterMilli-beforeMilli,reason,orderId}});}
 adjust(org:string,fid:string,actor:AuthenticatedUser,dto:AdjustDto){return this.mutation(org,fid,actor,'ADJUST',dto,async tx=>{
   const b=await this.batch(tx,org,fid,dto.batchId);const n=milli(dto.quantity,true);
   if(b.status==='DISPOSED'||b.remainingMilli!==milli(dto.expectedQuantity,true))throw new ConflictException('Batch changed or disposed. Refresh.');
   if(n===b.remainingMilli)throw new BadRequestException('No quantity change.');
   await tx.pharmacyBatch.update({where:{id:b.id},data:{remainingMilli:n}});await this.movement(tx,b.id,actor.userId,'ADJUST',b.remainingMilli,n,dto.reason);return {id:b.id};
 });}
 batchStatus(org:string,fid:string,actor:AuthenticatedUser,dto:BatchStatusDto){return this.mutation(org,fid,actor,'BATCH_STATUS',dto,async(tx,f)=>{
   const b=await this.batch(tx,org,fid,dto.batchId);
   if(b.status!==dto.expectedStatus||b.remainingMilli!==milli(dto.expectedQuantity,true))throw new ConflictException('Batch changed. Refresh.');
   if(b.status==='DISPOSED'||(b.status==='RECALLED'&&dto.status!=='DISPOSED'))throw new ConflictException('Disposed/recalled stock cannot be released.');
   if(dto.status==='AVAILABLE'&&b.expiry&&b.expiry<localDay(f.timezone))throw new ConflictException('Expired stock cannot be released.');
   const n=dto.status==='DISPOSED'?0:b.remainingMilli;
   await tx.pharmacyBatch.update({where:{id:b.id},data:{status:dto.status,remainingMilli:n}});await this.movement(tx,b.id,actor.userId,'STATUS_'+dto.status,b.remainingMilli,n,dto.reason);return {id:b.id};
 });}
 private queueWhere(org:string,fid:string,history:boolean):Prisma.CareOrderWhereInput{return {kind:'MEDICATION',...(history?{OR:[{status:'ISSUED'},{pharmacyFulfillment:{isNot:null}}]}:{status:'ISSUED',OR:[{pharmacyFulfillment:{is:null}},{pharmacyFulfillment:{is:{status:{notIn:closed}}}}]}),encounter:{organizationId:org,facilityId:fid,...(!history?{status:{not:'CANCELLED'}}:{})}};}
 async queue(org:string,fid:string,actor:AuthenticatedUser,page:number,history:boolean,q:string){
   await this.scope(this.repo.db,org,fid,actor);
   const where:Prisma.CareOrderWhereInput={AND:[this.queueWhere(org,fid,history),...(q?[{encounter:{OR:[{number:{contains:q}},{patient:{medicalRecordNumber:{contains:q}}},{patient:{firstName:{contains:q}}},{patient:{lastName:{contains:q}}}]}}]:[])]};
   const [items,total]=await this.repo.db.$transaction([this.repo.db.careOrder.findMany({where,orderBy:[{updatedAt:'desc'},{id:'desc'}],skip:(page-1)*25,take:25,include:{pharmacyFulfillment:true,events:{where:{action:'ISSUED'},select:{actorName:true,createdAt:true},orderBy:{createdAt:'desc'},take:1},encounter:{select:{number:true,status:true,patient:{select:{id:true,firstName:true,lastName:true,medicalRecordNumber:true}},practitioner:{select:{membership:{select:{user:{select:{firstName:true,lastName:true}}}}}}}}}}),this.repo.db.careOrder.count({where})]);return {items,total,page};
 }
 private async order(tx:Prisma.TransactionClient,org:string,fid:string,id:string){const row=await tx.careOrder.findFirst({where:{id,kind:'MEDICATION',encounter:{organizationId:org,facilityId:fid}},include:{pharmacyFulfillment:true,encounter:{select:{status:true,patientId:true,number:true}}}});if(!row)throw new NotFoundException('Prescription not found.');return row;}
 async detail(org:string,fid:string,actor:AuthenticatedUser,id:string){const f=await this.scope(this.repo.db,org,fid,actor);const row=await this.order(this.repo.db,org,fid,id);if(row.status==='DRAFT')throw new NotFoundException('Issued prescription required.');const med:Record<string,unknown>={...row.content as Record<string,unknown>,...(row.pharmacyFulfillment?.productId?{pharmacyProductId:row.pharmacyFulfillment.productId}:{})};
   const outstanding=Math.max(0,Number(med.quantity??0)-(row.pharmacyFulfillment?.issuedMilli??0)/1000);
   const [stock,allergy,movements]=await Promise.all([availability(this.repo.db,org,f,{...med,quantity:outstanding>0?Math.round(outstanding*1000)/1000:undefined}),this.repo.db.careAllergyProfile.findUnique({where:{patientId:row.encounter.patientId},select:{status:true,entries:true,version:true}}),this.repo.db.pharmacyMovement.findMany({where:{orderId:id},include:{batch:{select:{lot:true,expiry:true,inventory:{select:{product:{select:{name:true,sku:true}}}}}}},orderBy:{createdAt:'asc'}})]);const inventory=stock.productId?await this.repo.db.pharmacyInventory.findUnique({where:{facilityId_productId:{facilityId:fid,productId:stock.productId}},include:{batches:true,product:true}}):null;
   const batches=fefo((inventory?.batches??[]).filter(b=>usable(b,localDay(f.timezone)))).map(b=>({id:b.id,lot:b.lot,expiry:b.expiry,remainingMilli:b.remainingMilli}));
   return {row,stock,allergy,movements,batches,product:inventory?{name:inventory.product.name,sku:inventory.product.sku,unit:inventory.product.unit,productId:inventory.productId}:null};}
 private assertOpen(row:Awaited<ReturnType<PharmacyService['order']>>,dto:DispenseDto|CloseDto){
   if(row.status!=='ISSUED'||row.encounter.status==='CANCELLED'||closed.includes(row.pharmacyFulfillment?.status??''))throw new ConflictException('Prescription is not open for dispensing.');
   if(row.version!==dto.expectedVersion||(row.pharmacyFulfillment?.issuedMilli??0)!==milli(dto.expectedIssued,true))throw new ConflictException('Prescription changed. Refresh before retrying.');
 }
 private async finish(tx:Prisma.TransactionClient,id:string,actor:AuthenticatedUser,issuedMilli:number,status:string,reason:string,productId?:string){
   await tx.pharmacyFulfillment.upsert({where:{orderId:id},create:{orderId:id,issuedMilli,status,reason,actorId:actor.userId,productId},update:{issuedMilli,status,reason,actorId:actor.userId,...(productId?{productId}:{})}});
   const row=await tx.careOrder.update({where:{id},data:{version:{increment:1}}});
   await tx.careOrderEvent.create({data:{orderId:id,version:row.version,action:status,actorUserId:actor.userId,actorName:`${actor.firstName} ${actor.lastName}`.slice(0,201),snapshot:json({kind:row.kind,status:row.status,content:row.content,issuedQuantity:issuedMilli/1000,dispensingStatus:status,reason})}});return {id,issuedQuantity:issuedMilli/1000,status,version:row.version};
 }
 dispense(org:string,fid:string,actor:AuthenticatedUser,id:string,dto:DispenseDto){return this.mutation(org,fid,actor,'DISPENSE',dto,async(tx,f)=>{
   if(await this.admin(tx,actor)&&(process.env.NODE_ENV==='production'||process.env.PHARMACY_ALLOW_ADMIN_DISPENSE!=='true'))throw new ForbiddenException('Administrator dispensing is disabled. Use a pharmacist or enable the test override locally.');
   const row=await this.order(tx,org,fid,id);this.assertOpen(row,dto);if(!dto.reviewed)throw new BadRequestException('Confirm prescription, allergy information, identity and stock review.');const med:Record<string,unknown>={...row.content as Record<string,unknown>,...(row.pharmacyFulfillment?.productId?{pharmacyProductId:row.pharmacyFulfillment.productId}:{})};
   const p=await matchProduct(tx,org,med);if(!p||p.id!==dto.productId)throw new ConflictException('No exact linked product. Ask prescriber to clarify; substitution is not automatic.');
   const allergy=await tx.careAllergyProfile.findUnique({where:{patientId:row.encounter.patientId},select:{version:true}});
   if((allergy?.version??0)!==dto.expectedAllergyVersion)throw new ConflictException('Allergy information changed. Refresh and review.');
   const requested=milli(Number(med.quantity)),issued=row.pharmacyFulfillment?.issuedMilli??0,n=milli(dto.quantity);
   if(n>requested-issued)throw new BadRequestException('Quantity exceeds outstanding prescription.');
   const inventory=await tx.pharmacyInventory.findUnique({where:{facilityId_productId:{facilityId:fid,productId:p.id}},include:{batches:true}});
   const batches=fefo((inventory?.batches??[]).filter(b=>usable(b,localDay(f.timezone))));
   if(batches.reduce((s,b)=>s+b.remainingMilli,0)<n)throw new ConflictException('Insufficient usable stock. Refresh.');
   let remaining=n;const plan:{batchId:string;quantity:number}[]=[];for(const b of batches){if(!remaining)break;const amount=Math.min(remaining,b.remainingMilli);plan.push({batchId:b.id,quantity:amount/1000});remaining-=amount;}
   if(canonical(plan)!==canonical(dto.allocations.map(x=>({batchId:x.batchId,quantity:x.quantity}))))throw new ConflictException('Suggested batch allocation changed. Refresh and verify physical batches.');
   let left=n;for(const b of batches){if(!left)break;const take=Math.min(left,b.remainingMilli);
     const change=await tx.pharmacyBatch.updateMany({where:{id:b.id,status:'AVAILABLE',remainingMilli:b.remainingMilli},data:{remainingMilli:{decrement:take}}});if(change.count!==1)throw new ConflictException('Batch changed. Refresh.');
     await this.movement(tx,b.id,actor.userId,'DISPENSE',b.remainingMilli,b.remainingMilli-take,'Prescription dispensing',id);left-=take;
   }
   return this.finish(tx,id,actor,issued+n,issued+n===requested?'DISPENSED':'PARTIALLY_DISPENSED','',p.id);
 },id);}
 close(org:string,fid:string,actor:AuthenticatedUser,id:string,dto:CloseDto){return this.mutation(org,fid,actor,'CLOSE',dto,async tx=>{
   if(await this.admin(tx,actor)&&(process.env.NODE_ENV==='production'||process.env.PHARMACY_ALLOW_ADMIN_DISPENSE!=='true'))throw new ForbiddenException('Administrator dispensing is disabled.');
   const row=await this.order(tx,org,fid,id);this.assertOpen(row,dto);return this.finish(tx,id,actor,row.pharmacyFulfillment?.issuedMilli??0,'CLOSED_WITH_UNISSUED_ITEMS',dto.reason);
 },id);}
 async activity(org:string,fid:string,actor:AuthenticatedUser,page:number){await this.scope(this.repo.db,org,fid,actor);const where={organizationId:org,facilityId:fid};const [items,total]=await this.repo.db.$transaction([this.repo.db.pharmacyOperation.findMany({where,orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*25,take:25,select:{id:true,actorId:true,action:true,input:true,result:true,createdAt:true}}),this.repo.db.pharmacyOperation.count({where})]);return {items,total,page};}
 async movements(org:string,fid:string,actor:AuthenticatedUser,page:number){await this.scope(this.repo.db,org,fid,actor);const where={batch:{inventory:{facilityId:fid,product:{organizationId:org}}}};const [items,total]=await this.repo.db.$transaction([this.repo.db.pharmacyMovement.findMany({where,orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*25,take:25,include:{batch:{select:{lot:true,inventory:{select:{product:{select:{name:true,sku:true,unit:true}}}}}}}}),this.repo.db.pharmacyMovement.count({where})]);return {items,total,page};}
}
