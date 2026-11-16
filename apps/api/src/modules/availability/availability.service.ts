import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EncountersRepository } from '../encounters/encounters.repository';
import { AddAvailabilityDto, AvailableSlotsDto, CalendarIdentityDto, CalendarQueryDto, CalendarVersionDto } from './availability.dto';
import { addDays, availableSlots, covers, dateValue, formatLocal, overlaps, wallTime } from './availability-time';
import type { Interval } from './availability-time';
@Injectable()
export class AvailabilityService {
  constructor(private readonly db:PrismaService,private readonly repo:EncountersRepository){}
  private ownOnly(actor:AuthenticatedUser){return !actor.permissions.includes('availability.manage')&&actor.permissions.includes('availability.self');}
  async options(org:string,actor:AuthenticatedUser,facilityId?:string){
    const own=this.ownOnly(actor);
    const facilities=await this.db.facility.findMany({where:{organizationId:org,status:'ACTIVE',...(own?{staffAssignments:{some:{status:'ACTIVE',endedAt:null,membership:{userId:actor.userId,status:'ACTIVE'}}}}:{})},select:{id:true,name:true,timezone:true},orderBy:{name:'asc'}});
    if(facilityId&&!facilities.some(f=>f.id===facilityId))throw new NotFoundException('Facility not found or not assigned.');
    const practitioners=facilityId?await this.db.practitioner.findMany({where:{organizationId:org,status:'ACTIVE',membership:{status:'ACTIVE',user:{status:'ACTIVE'},...(own?{userId:actor.userId}:{}),facilityAssignments:{some:{organizationId:org,facilityId,status:'ACTIVE',endedAt:null}}}},select:{id:true,membership:{select:{user:{select:{firstName:true,lastName:true}}}}},orderBy:{id:'asc'}}):[];
    return {facilities,practitioners};
  }
  private async scope(tx:Prisma.TransactionClient,org:string,q:CalendarIdentityDto,actor?:AuthenticatedUser,write=false){
    const facility=await tx.facility.findFirst({where:{id:q.facilityId,organizationId:org,status:'ACTIVE'},select:{id:true,name:true,timezone:true}});
    const p=await tx.practitioner.findFirst({where:{id:q.practitionerId,organizationId:org,status:'ACTIVE',membership:{organizationId:org,status:'ACTIVE',user:{status:'ACTIVE'},facilityAssignments:{some:{organizationId:org,facilityId:q.facilityId,status:'ACTIVE',endedAt:null}}}},select:{id:true,membership:{select:{userId:true}}}});
    if(!facility||!p)throw new NotFoundException('Choose an active practitioner assigned to an active facility in this organization.');
    if(actor&&this.ownOnly(actor)&&p.membership.userId!==actor.userId)throw new ForbiddenException('You can manage only your own availability.');
    if(write&&actor&&!actor.permissions.includes('availability.manage')&&!(actor.permissions.includes('availability.self')&&p.membership.userId===actor.userId))throw new ForbiddenException('Availability management permission is required.');
    return facility;
  }
  private range(from:string,to:string,timezone:string,max=32){
    const days=(dateValue(to)-dateValue(from))/86400000;
    if(days<1||days>max)throw new BadRequestException(`Use a range of 1–${max} days; to is exclusive.`);
    return {startsAt:wallTime(from,'00:00',timezone),endsAt:wallTime(to,'00:00',timezone)};
  }
  async calendar(org:string,q:CalendarQueryDto,actor:AuthenticatedUser){
    return this.db.$transaction(async tx=>{
      const facility=await this.scope(tx,org,q,actor),range=this.range(q.from,q.to,facility.timezone);
      const calendar=await tx.availabilityCalendar.findUnique({where:{organizationId_practitionerId_facilityId:{organizationId:org,practitionerId:q.practitionerId,facilityId:q.facilityId}}});
      const entries=calendar?await tx.availabilityEntry.findMany({where:{calendarId:calendar.id,deletedAt:null,startsAt:{lt:range.endsAt},endsAt:{gt:range.startsAt}},orderBy:{startsAt:'asc'},take:2001}):[];
      if(entries.length>2000)throw new BadRequestException('Too many entries; choose a shorter date range.');
      const bookings=await tx.appointment.findMany({where:{organizationId:org,practitionerId:q.practitionerId,facilityId:q.facilityId,startsAt:{lt:range.endsAt},endsAt:{gt:range.startsAt},status:{notIn:['CANCELLED','NO_SHOW']}},select:{id:true,number:true,startsAt:true,endsAt:true,status:true},orderBy:{startsAt:'asc'},take:1001});
      // Fetch the full spanning window for boundary bookings; do not mislabel overnight bookings.
      const auditRows=bookings.length?await tx.availabilityEntry.findMany({where:{deletedAt:null,calendar:{organizationId:org,facilityId:q.facilityId,practitionerId:q.practitionerId},startsAt:{lt:new Date(Math.max(+range.endsAt,...bookings.map(a=>+a.endsAt)))},endsAt:{gt:new Date(Math.min(+range.startsAt,...bookings.map(a=>+a.startsAt)))}}}):entries;
      return {version:calendar?.version??0,facility,entries:entries.map(e=>({...e,localStart:formatLocal(e.startsAt,facility.timezone).slice(0,16),localEnd:formatLocal(e.endsAt,facility.timezone).slice(0,16)})),bookings:bookings.slice(0,1000).map(a=>({...a,covered:covers(auditRows,a)})),bookingsTruncated:bookings.length>1000};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
  }
  private makeEntries(dto:AddAvailabilityDto,zone:string){
    const from=dateValue(dto.date),until=dateValue(dto.repeatUntil??dto.date);
    if(until<from||(until-from)/86400000>92)throw new BadRequestException('Repeat range must be at most 93 days.');
    if(Boolean(dto.repeatUntil)!==Boolean(dto.weekdays))throw new BadRequestException('Provide repeatUntil and weekdays together.');
    if(dto.endTime<=dto.startTime)throw new BadRequestException('End must be after start on the selected day. Split overnight sessions at midnight.');
    const rows=[];
    for(let n=from;n<=until;n+=86400000){
      if(dto.weekdays&&!dto.weekdays.includes(new Date(n).getUTCDay()))continue;
      const date=new Date(n).toISOString().slice(0,10);
      const startsAt=wallTime(date,dto.startTime,zone),endsAt=dto.endTime==='24:00'?wallTime(addDays(date,1),'00:00',zone):wallTime(date,dto.endTime,zone);
      if(startsAt>=endsAt)throw new BadRequestException('Invalid availability duration.');
      if(endsAt<=new Date())throw new BadRequestException('Cannot publish a period that has already ended.');
      rows.push({kind:dto.kind,startsAt,endsAt,note:dto.note.trim()});
    }
    if(!rows.length)throw new BadRequestException('No dates match the selected weekdays.');
    return rows;
  }
  change(org:string,dto:CalendarVersionDto,actor:AuthenticatedUser,action:'ADD'|'UPDATE'|'REMOVE',entryId?:string){
    return this.repo.transaction(org,async tx=>{
      const facility=await this.scope(tx,org,dto,actor,true);
      const key={organizationId:org,practitionerId:dto.practitionerId,facilityId:dto.facilityId};
      const calendar=await tx.availabilityCalendar.upsert({where:{organizationId_practitionerId_facilityId:key},create:key,update:{}});
      if(calendar.version!==dto.expectedVersion)throw new ConflictException('Calendar changed. Reload before saving; your form is preserved.');
      const old=entryId?await tx.availabilityEntry.findFirst({where:{id:entryId,calendarId:calendar.id,deletedAt:null}}):null;
      if(action!=='ADD'&&!old)throw new NotFoundException('Availability entry not found in this calendar.');
      const next=action==='REMOVE'?[]:this.makeEntries(dto as AddAvailabilityDto,facility.timezone);
      if(action==='UPDATE'&&next.length!==1)throw new BadRequestException('Edit one dated entry at a time.');
      // Reduce queries to affected spans; serialize with booking on the same organization lock.
      const all=[...(old?[old]:[]),...next];
      const range={startsAt:new Date(Math.min(...all.map(r=>+r.startsAt))),endsAt:new Date(Math.max(...all.map(r=>+r.endsAt)))};
      const existing=await tx.availabilityEntry.findMany({where:{calendarId:calendar.id,deletedAt:null,startsAt:{lt:range.endsAt},endsAt:{gt:range.startsAt}}});
      if(next.some(n=>existing.some(e=>e.id!==old?.id&&e.kind===n.kind&&+e.startsAt===+n.startsAt&&+e.endsAt===+n.endsAt)))throw new ConflictException('An identical dated availability entry already exists. Nothing was changed.');
      const risk:Interval[]=[...(old?.kind==='AVAILABLE'?[old]:[]),...next.filter(r=>r.kind==='UNAVAILABLE')];
      if(risk.length){
        const bookings=await tx.appointment.findMany({where:{organizationId:org,practitionerId:dto.practitionerId,facilityId:dto.facilityId,status:{in:['SCHEDULED','CONFIRMED','CHECKED_IN','IN_PROGRESS']},endsAt:{gt:new Date()},OR:risk.map(r=>({startsAt:{lt:r.endsAt},endsAt:{gt:r.startsAt}}))},select:{number:true,startsAt:true,endsAt:true}});
        if(bookings.length){
          const spanning=await tx.availabilityEntry.findMany({where:{calendarId:calendar.id,deletedAt:null,startsAt:{lt:new Date(Math.max(...bookings.map(a=>+a.endsAt)))},endsAt:{gt:new Date(Math.min(...bookings.map(a=>+a.startsAt)))}}});
          const after=[...spanning.filter(e=>e.id!==old?.id),...next];
          const affected=bookings.filter(a=>risk.some(r=>overlaps(r,a))&&!covers(after,a));
          if(affected.length)throw new ConflictException(`Reschedule or cancel ${affected.length} affected appointment(s) first: ${affected.slice(0,10).map(a=>a.number).join(', ')}. No calendar changes were saved.`);
        }
      }
      if(action==='REMOVE')await tx.availabilityEntry.update({where:{id:old!.id},data:{deletedAt:new Date()}});
      else if(action==='UPDATE')await tx.availabilityEntry.update({where:{id:old!.id},data:next[0]});
      else await tx.availabilityEntry.createMany({data:next.map(n=>({...n,calendarId:calendar.id}))});
      const updated=await tx.availabilityCalendar.update({where:{id:calendar.id},data:{version:{increment:1}}});
      const snapshot=(r:{kind:string;startsAt:Date;endsAt:Date;note:string})=>({kind:r.kind,startsAt:r.startsAt.toISOString(),endsAt:r.endsAt.toISOString(),note:r.note});
      await tx.availabilityEvent.create({data:{calendarId:calendar.id,version:updated.version,action,actorUserId:actor.userId,actorName:`${actor.firstName} ${actor.lastName}`.slice(0,201),snapshot:{entryId:old?.id??null,timezone:facility.timezone,before:old?snapshot(old):null,after:next.map(snapshot)}}});
      return {version:updated.version,changed:action==='ADD'?next.length:1};
    });
  }
  async slots(org:string,q:AvailableSlotsDto){
    return this.db.$transaction(async tx=>{
      const facility=await this.scope(tx,org,q);
      const range=this.range(q.date,addDays(q.date,1),facility.timezone,1);
      const lookupEnd=new Date(+range.endsAt+q.durationMinutes*60000);
      if(q.patientId&&!await tx.patient.findFirst({where:{id:q.patientId,organizationId:org,status:'ACTIVE'},select:{id:true}}))throw new NotFoundException('Patient not found.');
      if(q.roomId&&!await tx.room.findFirst({where:{id:q.roomId,facilityId:q.facilityId,organizationId:org,status:'ACTIVE'},select:{id:true}}))throw new NotFoundException('Room not found.');
      if(q.excludeAppointmentId&&!await tx.appointment.findFirst({where:{id:q.excludeAppointmentId,organizationId:org},select:{id:true}}))throw new NotFoundException('Appointment not found.');
      const entries=await tx.availabilityEntry.findMany({where:{deletedAt:null,calendar:{organizationId:org,facilityId:q.facilityId,practitionerId:q.practitionerId},startsAt:{lt:lookupEnd},endsAt:{gt:range.startsAt}},select:{kind:true,startsAt:true,endsAt:true}});
      const busy=await tx.appointment.findMany({where:{organizationId:org,...(q.excludeAppointmentId?{id:{not:q.excludeAppointmentId}}:{}),status:{notIn:['CANCELLED','NO_SHOW']},startsAt:{lt:lookupEnd},endsAt:{gt:range.startsAt},OR:[{practitionerId:q.practitionerId},...(q.patientId?[{patientId:q.patientId}]:[]),...(q.roomId?[{roomId:q.roomId}]:[])]},select:{startsAt:true,endsAt:true}});
      const label=(d:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone:facility.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'shortOffset'}).format(d);
      return {timezone:facility.timezone,slots:availableSlots(entries,busy,range,q.durationMinutes).map(s=>({startsAt:s.startsAt.toISOString(),endsAt:s.endsAt.toISOString(),label:`${label(s.startsAt)} – ${label(s.endsAt)}${formatLocal(s.endsAt,facility.timezone).slice(0,10)!==q.date?' (next day)':''}`}))};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
  }
}
