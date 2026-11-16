import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CreateEncounterDto, EncounterDetailsDto, EncounterStatusDto, QueryEncountersDto, UpdateEncounterDto } from './dto/encounter.dto';
import { encounterInclude, EncountersRepository, publicEncounter } from './encounters.repository';
import { assertEncounterTransition } from './encounter-rules';
type Row=Prisma.EncounterGetPayload<{include:typeof encounterInclude}>;
@Injectable()
export class EncountersService {
  constructor(private readonly repo:EncountersRepository){}
  facilities(org:string){return this.repo.db.facility.findMany({where:{organizationId:org},select:{id:true,name:true,status:true},orderBy:{name:'asc'}});}
  async resources(org:string,facilityId:string){
    if(!await this.repo.db.facility.findFirst({where:{id:facilityId,organizationId:org},select:{id:true}}))throw new NotFoundException('Facility not found.');
    const [departments,practitioners]=await Promise.all([
      this.repo.db.department.findMany({where:{organizationId:org,facilityId,status:'ACTIVE'},select:{id:true,name:true},orderBy:{name:'asc'}}),
      this.repo.db.practitioner.findMany({where:this.eligible(org,facilityId),select:{id:true,membership:{select:{user:{select:{firstName:true,lastName:true}}}}},orderBy:{id:'asc'}}),
    ]);return {departments,practitioners};
  }
  async appointmentContext(org:string,id:string){
    const row=await this.repo.db.appointment.findFirst({
      where:{id,organizationId:org},
      select:{
        id:true,number:true,facilityId:true,patientId:true,practitionerId:true,reason:true,status:true,startsAt:true,
        encounter:{select:{id:true}},
        patient:{select:{id:true,firstName:true,lastName:true,medicalRecordNumber:true}},
        practitioner:{select:{id:true,membership:{select:{user:{select:{firstName:true,lastName:true}}}}}},
      },
    });
    if(!row)throw new NotFoundException('Appointment not found.');return row;
  }
  private eligible(org:string,facilityId:string):Prisma.PractitionerWhereInput{return {organizationId:org,status:'ACTIVE',membership:{organizationId:org,status:'ACTIVE',user:{status:'ACTIVE'},facilityAssignments:{some:{organizationId:org,facilityId,status:'ACTIVE',endedAt:null}}}};}
  async patients(org:string,search:string,page:number){
    const where:Prisma.PatientWhereInput={organizationId:org,status:'ACTIVE',OR:[{firstName:{contains:search}},{lastName:{contains:search}},{medicalRecordNumber:{contains:search}}]};
    const [data,total]=await this.repo.db.$transaction([this.repo.db.patient.findMany({where,select:{id:true,firstName:true,lastName:true,medicalRecordNumber:true},orderBy:[{lastName:'asc'},{id:'asc'}],skip:(page-1)*20,take:20}),this.repo.db.patient.count({where})]);return {data,meta:{page,total,totalPages:Math.ceil(total/20)}};
  }
  async appointments(org:string,facilityId:string,page:number,search?:string){
    if(!await this.repo.db.facility.findFirst({where:{id:facilityId,organizationId:org},select:{id:true}}))throw new NotFoundException('Facility not found.');
    const where:Prisma.AppointmentWhereInput={organizationId:org,facilityId,status:{in:['CHECKED_IN','IN_PROGRESS']},encounter:{is:null},...(search?{OR:[{number:{contains:search}},{patient:{firstName:{contains:search}}},{patient:{lastName:{contains:search}}},{patient:{medicalRecordNumber:{contains:search}}}]}:{})};
    const [data,total]=await this.repo.db.$transaction([this.repo.db.appointment.findMany({where,select:{id:true,number:true,facilityId:true,patientId:true,practitionerId:true,reason:true,status:true,startsAt:true,patient:{select:{id:true,firstName:true,lastName:true,medicalRecordNumber:true}},practitioner:{select:{id:true,membership:{select:{user:{select:{firstName:true,lastName:true}}}}}}},orderBy:[{checkedInAt:'asc'},{id:'asc'}],skip:(page-1)*20,take:20}),this.repo.db.appointment.count({where})]);return {data,meta:{page,total,totalPages:Math.ceil(total/20)}};
  }
  list(org:string,q:QueryEncountersDto){
    if(Boolean(q.from)!==Boolean(q.to))throw new BadRequestException('Provide both from and to.');
    if(q.from&&q.to&&(!(new Date(q.from)<new Date(q.to))||Date.parse(q.to)-Date.parse(q.from)>366*86400000))throw new BadRequestException('Use a date range of at most 366 days.');
    return this.repo.list({organizationId:org,facilityId:q.facilityId,patientId:q.patientId,appointmentId:q.appointmentId,status:q.status,...(q.from?{createdAt:{gte:new Date(q.from),lt:new Date(q.to!)}}:{}),...(q.search?{OR:[{number:{contains:q.search}},{patient:{firstName:{contains:q.search}}},{patient:{lastName:{contains:q.search}}},{patient:{medicalRecordNumber:{contains:q.search}}}]}:{})},q.page,q.limit);
  }
  async one(org:string,id:string){const row=await this.repo.one(org,id);if(!row)throw new NotFoundException('Encounter not found.');return publicEncounter(row);}
  private async validate(tx:Prisma.TransactionClient,org:string,identity:{facilityId:string;patientId:string;practitionerId:string},dto:EncounterDetailsDto){
    if(!await tx.facility.findFirst({where:{id:identity.facilityId,organizationId:org,status:'ACTIVE'},select:{id:true}}))throw new BadRequestException('Choose an active facility in this organization.');
    if(!await tx.patient.findFirst({where:{id:identity.patientId,organizationId:org,status:'ACTIVE'},select:{id:true}}))throw new BadRequestException('Choose an active patient in this organization.');
    if(dto.departmentId&&!await tx.department.findFirst({where:{id:dto.departmentId,organizationId:org,facilityId:identity.facilityId,status:'ACTIVE'},select:{id:true}}))throw new BadRequestException('Choose an active department in this facility.');
    if(dto.participantIds.includes(identity.practitionerId))throw new BadRequestException('The lead practitioner must not be repeated as a supporting participant.');
    const ids=[identity.practitionerId,...dto.participantIds];
    const count=await tx.practitioner.count({where:{...this.eligible(org,identity.facilityId),id:{in:ids}}});
    if(count!==ids.length)throw new BadRequestException('Every practitioner needs an active profile, staff membership, user account and assignment to this facility.');
  }
  private event(tx:Prisma.TransactionClient,row:Row,actor:AuthenticatedUser,action:string,note?:string){
    const name=(p:Row['practitioner'])=>`${p.membership.user.firstName} ${p.membership.user.lastName}`;
    return tx.encounterEvent.create({data:{encounterId:row.id,version:row.version,actorUserId:actor.userId,actorName:`${actor.firstName} ${actor.lastName}`.slice(0,201),action,note:note?.trim()||null,snapshot:{status:row.status,type:row.type,reason:row.reason,departmentId:row.departmentId,departmentName:row.department?.name??null,patientId:row.patientId,facilityId:row.facilityId,practitionerId:row.practitionerId,leadName:name(row.practitioner),participants:row.participants.map(p=>({id:p.practitionerId,name:name(p.practitioner)})),startedAt:row.startedAt?.toISOString()??null,endedAt:row.endedAt?.toISOString()??null}}});
  }
  create(org:string,dto:CreateEncounterDto,actor:AuthenticatedUser){
    if(dto.appointmentId&&(dto.patientId!==undefined||dto.facilityId!==undefined||dto.practitionerId!==undefined))throw new BadRequestException('For appointment visits, omit patientId, facilityId and practitionerId; they come from the appointment.');
    if(!dto.appointmentId&&(!dto.patientId||!dto.facilityId||!dto.practitionerId))throw new BadRequestException('Walk-ins require patientId, facilityId and practitionerId.');
    const hash=createHash('sha256').update(JSON.stringify({appointmentId:dto.appointmentId??null,patientId:dto.patientId??null,facilityId:dto.facilityId??null,practitionerId:dto.practitionerId??null,type:dto.type,reason:dto.reason.trim(),departmentId:dto.departmentId??null,participants:[...dto.participantIds].sort()})).digest('hex');
    return this.repo.transaction(org,async tx=>{
      const prior=await tx.encounter.findUnique({where:{organizationId_requestId:{organizationId:org,requestId:dto.requestId}},include:encounterInclude});
      if(prior){if(prior.requestHash!==hash)throw new ConflictException('Request ID already used for a different visit.');return publicEncounter(prior);}
      const appointment=dto.appointmentId?await tx.appointment.findFirst({where:{id:dto.appointmentId,organizationId:org}}):null;
      if(dto.appointmentId&&!appointment)throw new NotFoundException('Appointment not found.');
      if(appointment){
        const existing=await tx.encounter.findFirst({where:{appointmentId:appointment.id,organizationId:org},include:encounterInclude});
        if(existing)return publicEncounter(existing); // Create-or-open: never replace an existing encounter.
        if(!['CHECKED_IN','IN_PROGRESS'].includes(appointment.status))throw new ConflictException('Check in the appointment before opening an encounter. Completed/cancelled/no-show appointments cannot create encounters.');
      }
      const identity=appointment?{patientId:appointment.patientId,facilityId:appointment.facilityId,practitionerId:appointment.practitionerId}:{patientId:dto.patientId!,facilityId:dto.facilityId!,practitionerId:dto.practitionerId!};
      await this.validate(tx,org,identity,dto);
      if(await tx.encounter.findFirst({where:{organizationId:org,patientId:identity.patientId,status:{in:['OPEN','IN_PROGRESS']}},select:{id:true}}))throw new ConflictException('This patient already has an open or in-progress encounter. Finish that visit first.');
      const sequence=await tx.encounterNumberSequence.upsert({where:{organizationId:org},create:{organizationId:org,nextValue:2},update:{nextValue:{increment:1}}});
      const started=appointment?.status==='IN_PROGRESS';
      const row=await tx.encounter.create({data:{organizationId:org,...identity,appointmentId:appointment?.id??null,number:`ENC-${String(sequence.nextValue-1).padStart(8,'0')}`,requestId:dto.requestId,requestHash:hash,type:dto.type,reason:dto.reason.trim(),departmentId:dto.departmentId??null,status:started?'IN_PROGRESS':'OPEN',startedAt:started?new Date():null,participants:{create:dto.participantIds.map(practitionerId=>({practitionerId}))}},include:encounterInclude});
      await this.event(tx,row,actor,'CREATED');return publicEncounter(row);
    });
  }
  update(org:string,id:string,dto:UpdateEncounterDto,actor:AuthenticatedUser){
    return this.repo.transaction(org,async tx=>{
      const current=await tx.encounter.findFirst({where:{id,organizationId:org},include:encounterInclude});
      if(!current)throw new NotFoundException('Encounter not found.');
      if(current.version!==dto.expectedVersion)throw new ConflictException('Encounter changed. Reload before saving.');
      if(!['OPEN','IN_PROGRESS'].includes(current.status))throw new ConflictException('Closed encounters cannot be edited.');
      await this.validate(tx,org,current,dto);
      const row=await tx.encounter.update({where:{id},data:{type:dto.type,reason:dto.reason.trim(),departmentId:dto.departmentId??null,version:{increment:1},participants:{deleteMany:{},create:dto.participantIds.map(practitionerId=>({practitionerId}))}},include:encounterInclude});
      await this.event(tx,row,actor,'UPDATED');return publicEncounter(row);
    });
  }
  status(org:string,id:string,dto:EncounterStatusDto,actor:AuthenticatedUser){
    return this.repo.transaction(org,async tx=>{
      const current=await tx.encounter.findFirst({where:{id,organizationId:org},include:encounterInclude});
      if(!current)throw new NotFoundException('Encounter not found.');
      if(current.version!==dto.expectedVersion)throw new ConflictException('Encounter changed. Reload before saving.');
      assertEncounterTransition(current.status,dto.status,dto.note);
      if(dto.status==='IN_PROGRESS')await this.validate(tx,org,current,{...current,participantIds:current.participants.map(p=>p.practitionerId)});
      const now=new Date();
      if(current.appointmentId){
        const appointment=await tx.appointment.findFirst({where:{id:current.appointmentId,organizationId:org}});
        const expected=current.status==='OPEN'?'CHECKED_IN':'IN_PROGRESS';
        if(!appointment||appointment.status!==expected)throw new ConflictException('Linked appointment status does not match this visit. Reconcile the records before continuing.');
        const next=dto.status==='IN_PROGRESS'?'IN_PROGRESS':dto.status==='COMPLETED'?'COMPLETED':'CANCELLED';
        const a=await tx.appointment.update({where:{id:appointment.id},data:{status:next,version:{increment:1}}});
        await tx.appointmentEvent.create({data:{appointmentId:a.id,actorUserId:actor.userId,actorName:`${actor.firstName} ${actor.lastName}`.slice(0,201),action:'ENCOUNTER_STATUS',note:dto.note?.trim()||null,snapshot:{version:a.version,status:a.status,facilityId:a.facilityId,patientId:a.patientId,practitionerId:a.practitionerId,roomId:a.roomId,startsAt:a.startsAt.toISOString(),endsAt:a.endsAt.toISOString(),type:a.type,reason:a.reason}}});
      }
      const row=await tx.encounter.update({where:{id},data:{status:dto.status,version:{increment:1},...(dto.status==='IN_PROGRESS'?{startedAt:now}:{endedAt:now})},include:encounterInclude});
      await this.event(tx,row,actor,'STATUS_CHANGED',dto.note);return publicEncounter(row);
    });
  }
}
