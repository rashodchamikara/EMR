import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EncountersRepository } from '../encounters/encounters.repository';
import { CareService } from './care.service';
import { ResultActionDto, SaveResultDto } from './care-results.dto';
const include = { events: { orderBy: {version: 'desc' as const} } };
const actorName = (user: AuthenticatedUser) => `${user.firstName} ${user.lastName}`.slice(0,201);
const asJson = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
@Injectable()
export class CareResultsService {
 constructor(private readonly repo: EncountersRepository, private readonly care: CareService) {}
 private async order(tx: Prisma.TransactionClient, org: string, encounterId: string, orderId: string) {
   const encounter = await tx.encounter.findFirst({where: {id: encounterId, organizationId: org},select: {id:true}});
   if (!encounter) throw new NotFoundException('Encounter not found.');
   const order = await tx.careOrder.findFirst({where:{id: orderId, encounterId}});
   if (!order) throw new NotFoundException('Investigation order not found.');
   if (order.kind === 'MEDICATION') throw new BadRequestException('Structured results are not available for prescriptions.');
   return order;
 }
 private async get(tx: Prisma.TransactionClient, orderId: string) {
   return tx.careStructuredResult.findUnique({where:{orderId},include});
 }
 private async audit(tx: Prisma.TransactionClient, resultId: string, actor: AuthenticatedUser, action: string, reason = '') {
   const row = await tx.careStructuredResult.findUniqueOrThrow({where:{id:resultId}});
   await tx.careResultEvent.create({data:{resultId,version:row.version,action,actorUserId:actor.userId,actorName:actorName(actor),snapshot:asJson({status:row.status,measurements:row.measurements,interpretation:row.interpretation,reviewNote:row.reviewNote,finalizedAt:row.finalizedAt,reviewedAt:row.reviewedAt,reason})}});
   return tx.careStructuredResult.findUniqueOrThrow({where:{id:resultId},include});
 }
 async read(org:string, encounterId:string, orderId:string, actor:AuthenticatedUser) {
   await this.care.scope(this.repo.db,org,encounterId,actor,'read');
   await this.order(this.repo.db,org,encounterId,orderId);
   return this.get(this.repo.db,orderId);
 }
 async save(org:string, encounterId:string, orderId:string, dto:SaveResultDto, actor:AuthenticatedUser) {
   return this.repo.transaction(org, async tx => {
     await this.care.scope(tx,org,encounterId,actor,'report');
     const order = await this.order(tx,org,encounterId,orderId);
     if (order.status !== 'ISSUED') throw new ConflictException('Only issued investigations accept results.');
     const previous = await this.get(tx,orderId);
     if ((previous?.version ?? 0) !== dto.expectedVersion) throw new ConflictException('Result changed. Refresh before saving.');
     if (previous && previous.status !== 'DRAFT') throw new ConflictException('Only draft results can be edited. Reopen with a reason first.');
     // Flags and reference ranges are supplied by the reporting lab, never inferred by the EMR.
     const measurements = dto.measurements.map(({name,value,unit,referenceRange,flag})=>({name,value,unit,referenceRange,flag}));
     if (previous) {
       await tx.careStructuredResult.update({where:{id:previous.id},data:{measurements:asJson(measurements),interpretation:dto.interpretation,version:{increment:1}}});
       return this.audit(tx,previous.id,actor,'DRAFT_UPDATED');
     }
     const created = await tx.careStructuredResult.create({
  data: {
    orderId,
    measurements: asJson(measurements),
    interpretation: dto.interpretation,
    reviewNote: '',
    enteredById: actor.userId,
  },
});
     return this.audit(tx,created.id,actor,'DRAFT_CREATED');
   });
 }
 async action(org:string, encounterId:string, orderId:string, dto:ResultActionDto, actor:AuthenticatedUser) {
   return this.repo.transaction(org,async tx=>{
     // Laboratory/report-role may finalize; clinical-role must review or reopen.
     await this.care.scope(tx,org,encounterId,actor,dto.action==='FINALIZE'?'report':'write');
     const order=await this.order(tx,org,encounterId,orderId);
     if(order.status!=='ISSUED') throw new ConflictException('The investigation is not issued.');
     const previous=await this.get(tx,orderId);
     if(!previous) throw new NotFoundException('No structured results recorded.');
     if(previous.version!==dto.expectedVersion) throw new ConflictException('Result changed. Refresh before continuing.');
     const expected = dto.action==='FINALIZE'?'DRAFT':dto.action==='REVIEW'?'FINAL':'FINAL';
     if(dto.action==='REOPEN' && !['FINAL','REVIEWED'].includes(previous.status)) throw new ConflictException('Only finalized or reviewed results can be reopened.');
     if(dto.action!=='REOPEN' && previous.status!==expected) throw new ConflictException(`Result must be ${expected} before ${dto.action.toLowerCase()}.`);
     if(dto.action==='REOPEN' && (dto.note?.trim().length ?? 0)<5) throw new BadRequestException('Correction reason must contain at least 5 characters.');
     const updated=await tx.careStructuredResult.update({where:{id:previous.id},data:{version:{increment:1},status:dto.action==='REOPEN'?'DRAFT':dto.action==='FINALIZE'?'FINAL':'REVIEWED',
       ...(dto.action==='FINALIZE'?{finalizedById:actor.userId,finalizedAt:new Date(),reviewedById:null,reviewedAt:null,reviewNote:''}:{}),
       ...(dto.action==='REVIEW'?{reviewedById:actor.userId,reviewedAt:new Date(),reviewNote:dto.note??''}:{}),
       ...(dto.action==='REOPEN'?{finalizedById:null,finalizedAt:null,reviewedById:null,reviewedAt:null,reviewNote:''}:{}),
     }});
     return this.audit(tx,updated.id,actor,dto.action,dto.note??'');
   });
 }
}
