import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ClinicalDocument, Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EncountersRepository } from '../encounters/encounters.repository';
import { ClinicalAmendmentDto, ClinicalContentDto, ClinicalReasonDto, ClinicalVersionDto } from './clinical.dto';
import { assertClinicalAction, validateClinicalContent } from './clinical-rules';
const full={revisions:{orderBy:{version:'desc' as const}}};
@Injectable()
export class ClinicalService {
  constructor(private readonly repo:EncountersRepository){}
  private async encounter(tx:Prisma.TransactionClient,org:string,id:string){
    const row=await tx.encounter.findFirst({where:{id,organizationId:org},include:{participants:true}});
    if(!row)throw new NotFoundException('Encounter not found.');return row;
  }
  async read(org:string,id:string){
    await this.encounter(this.repo.db,org,id);
    return this.repo.db.clinicalDocument.findUnique({where:{encounterId:id},include:full});
  }
  private content(dto:ClinicalContentDto){return {subjective:dto.subjective.trim(),objective:dto.objective.trim(),assessment:dto.assessment.trim(),plan:dto.plan.trim(),diagnoses:dto.diagnoses.map(d=>({description:d.description.trim(),code:d.code.trim().toUpperCase(),system:d.system,certainty:d.certainty,primary:d.primary}))};}
  private async audit(tx:Prisma.TransactionClient,row:ClinicalDocument,actor:AuthenticatedUser,action:string,reason?:string){
    await tx.clinicalRevision.create({data:{documentId:row.id,version:row.version,action,actorUserId:actor.userId,actorName:`${actor.firstName} ${actor.lastName}`.slice(0,201),reason:reason??null,snapshot:{status:row.status,subjective:row.subjective,objective:row.objective,assessment:row.assessment,plan:row.plan,diagnoses:row.diagnoses,signedAt:row.signedAt?.toISOString()??null,signedByUserId:row.signedByUserId,signedByName:row.signedByName}}});
    return tx.clinicalDocument.findUniqueOrThrow({where:{id:row.id},include:full});
  }
  private async signer(tx:Prisma.TransactionClient,org:string,encounter:Awaited<ReturnType<ClinicalService['encounter']>>,actor:AuthenticatedUser){
    // Explicit test-only override. Never impersonate a practitioner or enable in production.
    const allowAdminTestSigning =
      process.env.NODE_ENV !== 'production' &&
      process.env.CLINICAL_ALLOW_ADMIN_TEST_SIGNING === 'true' &&
      actor.roles.includes('SYSTEM_ADMIN') &&
      actor.organizationId === org &&
      actor.permissions.includes('clinical.sign');
    if (allowAdminTestSigning) {
      return {
        signedByUserId: actor.userId,
        signedByName: `${actor.firstName} ${actor.lastName}`.slice(0,201),
        signedAt: new Date(),
      };
    }
    const ids=[encounter.practitionerId,...encounter.participants.map(p=>p.practitionerId)];
    const clinician=await tx.practitioner.findFirst({where:{id:{in:ids},organizationId:org,status:'ACTIVE',membership:{organizationId:org,userId:actor.userId,status:'ACTIVE',user:{status:'ACTIVE'},facilityAssignments:{some:{organizationId:org,facilityId:encounter.facilityId,status:'ACTIVE',endedAt:null}}}},select:{id:true}});
    if(!clinician)throw new ForbiddenException('Signing requires your own active practitioner profile on this encounter care team and an active assignment to its facility.');
    return {signedByUserId:actor.userId,signedByName:`${actor.firstName} ${actor.lastName}`.slice(0,201),signedAt:new Date()};
  }
  save(org:string,id:string,dto:ClinicalContentDto,actor:AuthenticatedUser){
    validateClinicalContent(dto);
    return this.repo.transaction(org,async tx=>{
      const e=await this.encounter(tx,org,id);
      if(e.status==='CANCELLED')throw new ConflictException('Cancelled visits are read-only.');
      const current=await tx.clinicalDocument.findUnique({where:{encounterId:id}});
      assertClinicalAction(current?.status,'SAVE',current?.version??0,dto.expectedVersion);
      const content=this.content(dto);
      const row=current?await tx.clinicalDocument.update({where:{id:current.id},data:{...content,version:{increment:1}}}):await tx.clinicalDocument.create({data:{encounterId:id,...content}});
      return this.audit(tx,row,actor,current?'DRAFT_UPDATED':'DRAFT_CREATED');
    });
  }
  sign(org:string,id:string,dto:ClinicalVersionDto,actor:AuthenticatedUser){
    return this.repo.transaction(org,async tx=>{
      const e=await this.encounter(tx,org,id);
      if(!['IN_PROGRESS','COMPLETED'].includes(e.status))throw new ConflictException('Start the visit before signing.');
      const current=await tx.clinicalDocument.findUnique({where:{encounterId:id}});
      assertClinicalAction(current?.status,'SIGN',current?.version??0,dto.expectedVersion);
      validateClinicalContent({...current!,expectedVersion:dto.expectedVersion,diagnoses:current!.diagnoses as unknown as ClinicalContentDto['diagnoses']},true);
      const signature=await this.signer(tx,org,e,actor);
      const row=await tx.clinicalDocument.update({where:{id:current!.id},data:{status:'SIGNED',...signature,version:{increment:1}}});
      return this.audit(tx,row,actor,'SIGNED');
    });
  }
  amend(org:string,id:string,dto:ClinicalAmendmentDto,actor:AuthenticatedUser){
    validateClinicalContent(dto,true);
    return this.repo.transaction(org,async tx=>{
      const e=await this.encounter(tx,org,id);
      if(!['IN_PROGRESS','COMPLETED'].includes(e.status))throw new ConflictException('This visit cannot be amended.');
      const current=await tx.clinicalDocument.findUnique({where:{encounterId:id}});
      assertClinicalAction(current?.status,'AMEND',current?.version??0,dto.expectedVersion);
      const signature=await this.signer(tx,org,e,actor);
      const row=await tx.clinicalDocument.update({where:{id:current!.id},data:{...this.content(dto),...signature,status:'AMENDED',version:{increment:1}}});
      return this.audit(tx,row,actor,'AMENDED',dto.reason.trim());
    });
  }
  error(org:string,id:string,dto:ClinicalReasonDto,actor:AuthenticatedUser){
    return this.repo.transaction(org,async tx=>{
      await this.encounter(tx,org,id);
      const current=await tx.clinicalDocument.findUnique({where:{encounterId:id}});
      assertClinicalAction(current?.status,'ERROR',current?.version??0,dto.expectedVersion);
      const row=await tx.clinicalDocument.update({where:{id:current!.id},data:{status:'ENTERED_IN_ERROR',version:{increment:1}}});
      return this.audit(tx,row,actor,'ENTERED_IN_ERROR',dto.reason.trim());
    });
  }
}
