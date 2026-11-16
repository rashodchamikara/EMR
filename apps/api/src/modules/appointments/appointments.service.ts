import { assertPractitionerAvailable } from '../availability/availability-check';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type { Appointment } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AppointmentQueryDto, AppointmentStatusDto, CreateAppointmentDto, SaveAppointmentDto, UpdateAppointmentDto } from './dto/appointment.dto';
import { assertTransition, slot } from './appointment-rules';
const patientSelect = { id: true, firstName: true, lastName: true, medicalRecordNumber: true } as const;
const include = {
  encounter: {select: {id:true, number:true, status:true}},
  patient: { select: patientSelect },
  facility: { select: { id: true, name: true, timezone: true } },
  room: { select: { id: true, name: true } },
  practitioner: { select: { id: true, membership: { select: { user: { select: { firstName: true, lastName: true } } } } } },
} satisfies Prisma.AppointmentInclude;
const publicRow = <T extends Appointment>(row: T) => { const {requestId: _id, requestHash: _hash, ...rest} = row; return rest; };
@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}
  private async write<T>(org: string, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt=0; ; attempt++) {
      try {
        return await this.prisma.$transaction(async tx => {
          if (!await tx.organization.findFirst({where: {id: org, status: 'ACTIVE'}, select: {id: true}})) throw new BadRequestException('An active organization is required.');
          // A real UPDATE obtains an exclusive per-organization row lock before reading slots.
          await tx.appointmentNumberSequence.upsert({where: {organizationId: org}, create: {organizationId: org}, update: {nextValue: {increment: 0}}});
          return work(tx);
        }, {isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 15000});
      } catch (error) {
        const code = (error as {code?: string}).code;
        if (attempt < 2 && (code === 'P2034' || code === 'P2002')) continue;
        if (code === 'P2034' || code === 'P2002') throw new ConflictException('Concurrent booking detected. Refresh and retry.');
        throw error;
      }
    }
  }
  facilities(org: string) {
    return this.prisma.facility.findMany({where: {organizationId: org}, select: {id: true, name: true, status: true, timezone: true}, orderBy: {name: 'asc'}});
  }
  async resources(org: string, facilityId: string) {
    if (!await this.prisma.facility.findFirst({where: {id: facilityId, organizationId: org}, select: {id: true}})) throw new NotFoundException('Facility not found.');
    const [rooms, practitioners] = await Promise.all([
      this.prisma.room.findMany({where: {organizationId: org, facilityId, status: 'ACTIVE'}, select: {id: true, name: true}, orderBy: {name: 'asc'}}),
      this.prisma.practitioner.findMany({where: {organizationId: org, status: 'ACTIVE', membership: {organizationId: org, status: 'ACTIVE', user: {status: 'ACTIVE'}, facilityAssignments: {some: {organizationId: org, facilityId, status: 'ACTIVE', endedAt: null}}}}, select: {id: true, consultationDurationMinutes: true, membership: {select: {user: {select: {firstName: true, lastName: true}}}}}, orderBy: {id: 'asc'}}),
    ]);
    return {rooms, practitioners};
  }
  async patients(org: string, search: string, page: number) {
    const where: Prisma.PatientWhereInput = {organizationId: org, status: 'ACTIVE', OR: [{firstName: {contains: search}}, {lastName: {contains: search}}, {medicalRecordNumber: {contains: search}}]};
    const [data,total] = await this.prisma.$transaction([this.prisma.patient.findMany({where, select: patientSelect, orderBy: [{lastName: 'asc'}, {id: 'asc'}], skip: (page-1)*20, take: 20}),this.prisma.patient.count({where})]);
    return {data, meta: {page, total, totalPages: Math.ceil(total/20)}};
  }
  async list(org: string, q: AppointmentQueryDto) {
    const from = new Date(q.from), to = new Date(q.to);
    if (!(from < to) || to.getTime()-from.getTime() > 32*86400000) throw new BadRequestException('Choose a date range of at most 32 days.');
    const where: Prisma.AppointmentWhereInput = {organizationId: org, facilityId: q.facilityId, practitionerId: q.practitionerId, status: q.status, startsAt: {lt: to}, endsAt: {gt: from}, ...(q.search ? {OR: [{number: {contains: q.search}}, {patient: {firstName: {contains: q.search}}}, {patient: {lastName: {contains: q.search}}}, {patient: {medicalRecordNumber: {contains: q.search}}}]} : {})};
    const [data,total] = await this.prisma.$transaction([this.prisma.appointment.findMany({where, include, orderBy: [{startsAt: 'asc'},{id: 'asc'}], skip: (q.page-1)*q.limit, take: q.limit}), this.prisma.appointment.count({where})], {isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead});
    return {data: data.map(publicRow), meta: {page: q.page, limit: q.limit, total, totalPages: Math.ceil(total/q.limit)}};
  }
  async queue(org: string, facilityId: string) {
    if (!await this.prisma.facility.findFirst({where: {id: facilityId, organizationId: org}, select: {id: true}})) throw new NotFoundException('Facility not found.');
    // All checked-in appointments, including an unfinished visit from a prior day.
    const rows = await this.prisma.appointment.findMany({where: {organizationId: org, facilityId, status: {in: ['CHECKED_IN','IN_PROGRESS']}}, include, orderBy: [{checkedInAt: 'asc'},{id: 'asc'}], take: 201});
    return {data: rows.slice(0,200).map(publicRow), truncated: rows.length > 200};
  }
  async one(org: string, id: string) {
    const row = await this.prisma.appointment.findFirst({where: {id, organizationId: org}, include: {...include, events: {orderBy: {createdAt: 'asc'}}}});
    if (!row) throw new NotFoundException('Appointment not found.');
    return publicRow(row);
  }
  private async validate(tx: Prisma.TransactionClient, org: string, dto: SaveAppointmentDto) {
    if (!await tx.facility.findFirst({where: {id: dto.facilityId, organizationId: org, status: 'ACTIVE'}, select: {id: true}})) throw new BadRequestException('Choose an active facility in this organization.');
    if (!await tx.patient.findFirst({where: {id: dto.patientId, organizationId: org, status: 'ACTIVE'}, select: {id: true}})) throw new BadRequestException('Choose an active patient in this organization.');
    if (!await tx.practitioner.findFirst({where: {id: dto.practitionerId, organizationId: org, status: 'ACTIVE', membership: {organizationId: org, status: 'ACTIVE', user: {status: 'ACTIVE'}, facilityAssignments: {some: {organizationId: org, facilityId: dto.facilityId, status: 'ACTIVE', endedAt: null}}}}, select: {id: true}})) throw new BadRequestException('Practitioner needs an active staff membership and assignment to this facility.');
    if (dto.roomId && !await tx.room.findFirst({where: {id: dto.roomId, organizationId: org, facilityId: dto.facilityId, status: 'ACTIVE'}, select: {id: true}})) throw new BadRequestException('Choose an active room in the selected facility.');
  }
  private async checkConflict(tx: Prisma.TransactionClient, org: string, dto: SaveAppointmentDto, times: {startsAt: Date; endsAt: Date}, exclude?: string) {
    const found = await tx.appointment.findFirst({where: {organizationId: org, ...(exclude ? {id: {not: exclude}} : {}), status: {notIn: ['CANCELLED','NO_SHOW']}, startsAt: {lt: times.endsAt}, endsAt: {gt: times.startsAt}, OR: [{patientId: dto.patientId},{practitionerId: dto.practitionerId},...(dto.roomId ? [{roomId: dto.roomId}] : [])]}, select: {id: true}});
    if (found) throw new ConflictException('The patient, practitioner, or room already has an overlapping appointment. Choose another time or resource.');
  }
  private data(dto: SaveAppointmentDto) { return {facilityId: dto.facilityId, patientId: dto.patientId, practitionerId: dto.practitionerId, roomId: dto.roomId || null, type: dto.type, reason: dto.reason?.trim() || null}; }
  private event(tx: Prisma.TransactionClient, row: Appointment, actor: AuthenticatedUser, action: string, note?: string) {
    return tx.appointmentEvent.create({data: {appointmentId: row.id, actorUserId: actor.userId, actorName: `${actor.firstName} ${actor.lastName}`.slice(0,201), action, note: note?.trim() || null, snapshot: {version: row.version, status: row.status, facilityId: row.facilityId, patientId: row.patientId, practitionerId: row.practitionerId, roomId: row.roomId, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString(), type: row.type, reason: row.reason}}});
  }
  create(org: string, dto: CreateAppointmentDto, actor: AuthenticatedUser) {
    const hash = createHash('sha256').update(JSON.stringify({...this.data(dto), startsAt: new Date(dto.startsAt).toISOString(), durationMinutes: dto.durationMinutes})).digest('hex');
    return this.write(org, async tx => {
      const prior = await tx.appointment.findUnique({where: {organizationId_requestId: {organizationId: org, requestId: dto.requestId}}, include});
      if (prior) { if (prior.requestHash !== hash) throw new ConflictException('Request ID was already used for a different booking.'); return publicRow(prior); }
      const times = slot(dto.startsAt, dto.durationMinutes);
      await this.validate(tx, org, dto); await assertPractitionerAvailable(tx,org,dto.facilityId,dto.practitionerId,times); await this.checkConflict(tx, org, dto, times);
      const sequence = await tx.appointmentNumberSequence.update({where: {organizationId: org}, data: {nextValue: {increment: 1}}});
      const row = await tx.appointment.create({data: {...this.data(dto), ...times, organizationId: org, number: `APT-${String(sequence.nextValue-1).padStart(8,'0')}`, requestId: dto.requestId, requestHash: hash}, include});
      await this.event(tx,row,actor,'CREATED'); return publicRow(row);
    });
  }
  update(org: string, id: string, dto: UpdateAppointmentDto, actor: AuthenticatedUser) {
    return this.write(org, async tx => {
      const current = await tx.appointment.findFirst({where: {id, organizationId: org}, include:{encounter:{select:{id:true}}}});
      if (!current) throw new NotFoundException('Appointment not found.');
      if(current.encounter) throw new ConflictException('This appointment has an encounter. Manage its lifecycle in Encounters.');
      if (current.version !== dto.expectedVersion) throw new ConflictException('Appointment changed. Reload its details before saving.');
      if (!['SCHEDULED','CONFIRMED'].includes(current.status)) throw new ConflictException('Only scheduled or confirmed appointments can be rescheduled.');
      if (dto.patientId !== current.patientId) throw new BadRequestException('Patient cannot be changed. Cancel and create a new appointment.');
      const times = slot(dto.startsAt, dto.durationMinutes);
      await this.validate(tx,org,dto); await assertPractitionerAvailable(tx,org,dto.facilityId,dto.practitionerId,times); await this.checkConflict(tx,org,dto,times,id);
      const row = await tx.appointment.update({where: {id}, data: {...this.data(dto), ...times, status: 'SCHEDULED', version: {increment: 1}}, include});
      await this.event(tx,row,actor,'RESCHEDULED'); return publicRow(row);
    });
  }
  status(org: string, id: string, dto: AppointmentStatusDto, actor: AuthenticatedUser) {
    return this.write(org, async tx => {
      const current = await tx.appointment.findFirst({where: {id, organizationId: org}, include:{encounter:{select:{id:true}}}});
      if (!current) throw new NotFoundException('Appointment not found.');
      if(current.encounter) throw new ConflictException('This appointment has an encounter. Manage its lifecycle in Encounters.');
      if (current.version !== dto.expectedVersion) throw new ConflictException('Appointment changed. Reload its details before saving.');
      assertTransition(current.status,dto.status,current.startsAt,dto.note);
      if (['CONFIRMED','CHECKED_IN','IN_PROGRESS'].includes(dto.status)) {
        await this.validate(tx, org, {...current, startsAt: current.startsAt.toISOString(), durationMinutes: 15});
      }
      const row = await tx.appointment.update({where: {id}, data: {status: dto.status, version: {increment: 1}, ...(dto.status === 'CHECKED_IN' ? {checkedInAt: new Date()} : {})}, include});
      await this.event(tx,row,actor,'STATUS_CHANGED',dto.note); return publicRow(row);
    });
  }
}
