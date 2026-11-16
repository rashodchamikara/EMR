"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentsService = void 0;
const availability_check_1 = require("../availability/availability-check");
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const prisma_service_1 = require("../../database/prisma.service");
const client_1 = require("../../generated/prisma/client");
const appointment_rules_1 = require("./appointment-rules");
const patientSelect = { id: true, firstName: true, lastName: true, medicalRecordNumber: true };
const include = {
    encounter: { select: { id: true, number: true, status: true } },
    patient: { select: patientSelect },
    facility: { select: { id: true, name: true, timezone: true } },
    room: { select: { id: true, name: true } },
    practitioner: { select: { id: true, membership: { select: { user: { select: { firstName: true, lastName: true } } } } } },
};
const publicRow = (row) => { const { requestId: _id, requestHash: _hash, ...rest } = row; return rest; };
let AppointmentsService = class AppointmentsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async write(org, work) {
        for (let attempt = 0;; attempt++) {
            try {
                return await this.prisma.$transaction(async (tx) => {
                    if (!await tx.organization.findFirst({ where: { id: org, status: 'ACTIVE' }, select: { id: true } }))
                        throw new common_1.BadRequestException('An active organization is required.');
                    // A real UPDATE obtains an exclusive per-organization row lock before reading slots.
                    await tx.appointmentNumberSequence.upsert({ where: { organizationId: org }, create: { organizationId: org }, update: { nextValue: { increment: 0 } } });
                    return work(tx);
                }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 15000 });
            }
            catch (error) {
                const code = error.code;
                if (attempt < 2 && (code === 'P2034' || code === 'P2002'))
                    continue;
                if (code === 'P2034' || code === 'P2002')
                    throw new common_1.ConflictException('Concurrent booking detected. Refresh and retry.');
                throw error;
            }
        }
    }
    facilities(org) {
        return this.prisma.facility.findMany({ where: { organizationId: org }, select: { id: true, name: true, status: true, timezone: true }, orderBy: { name: 'asc' } });
    }
    async resources(org, facilityId) {
        if (!await this.prisma.facility.findFirst({ where: { id: facilityId, organizationId: org }, select: { id: true } }))
            throw new common_1.NotFoundException('Facility not found.');
        const [rooms, practitioners] = await Promise.all([
            this.prisma.room.findMany({ where: { organizationId: org, facilityId, status: 'ACTIVE' }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
            this.prisma.practitioner.findMany({ where: { organizationId: org, status: 'ACTIVE', membership: { organizationId: org, status: 'ACTIVE', user: { status: 'ACTIVE' }, facilityAssignments: { some: { organizationId: org, facilityId, status: 'ACTIVE', endedAt: null } } } }, select: { id: true, consultationDurationMinutes: true, membership: { select: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { id: 'asc' } }),
        ]);
        return { rooms, practitioners };
    }
    async patients(org, search, page) {
        const where = { organizationId: org, status: 'ACTIVE', OR: [{ firstName: { contains: search } }, { lastName: { contains: search } }, { medicalRecordNumber: { contains: search } }] };
        const [data, total] = await this.prisma.$transaction([this.prisma.patient.findMany({ where, select: patientSelect, orderBy: [{ lastName: 'asc' }, { id: 'asc' }], skip: (page - 1) * 20, take: 20 }), this.prisma.patient.count({ where })]);
        return { data, meta: { page, total, totalPages: Math.ceil(total / 20) } };
    }
    async list(org, q) {
        const from = new Date(q.from), to = new Date(q.to);
        if (!(from < to) || to.getTime() - from.getTime() > 32 * 86400000)
            throw new common_1.BadRequestException('Choose a date range of at most 32 days.');
        const where = { organizationId: org, facilityId: q.facilityId, practitionerId: q.practitionerId, status: q.status, startsAt: { lt: to }, endsAt: { gt: from }, ...(q.search ? { OR: [{ number: { contains: q.search } }, { patient: { firstName: { contains: q.search } } }, { patient: { lastName: { contains: q.search } } }, { patient: { medicalRecordNumber: { contains: q.search } } }] } : {}) };
        const [data, total] = await this.prisma.$transaction([this.prisma.appointment.findMany({ where, include, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], skip: (q.page - 1) * q.limit, take: q.limit }), this.prisma.appointment.count({ where })], { isolationLevel: client_1.Prisma.TransactionIsolationLevel.RepeatableRead });
        return { data: data.map(publicRow), meta: { page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) } };
    }
    async queue(org, facilityId) {
        if (!await this.prisma.facility.findFirst({ where: { id: facilityId, organizationId: org }, select: { id: true } }))
            throw new common_1.NotFoundException('Facility not found.');
        // All checked-in appointments, including an unfinished visit from a prior day.
        const rows = await this.prisma.appointment.findMany({ where: { organizationId: org, facilityId, status: { in: ['CHECKED_IN', 'IN_PROGRESS'] } }, include, orderBy: [{ checkedInAt: 'asc' }, { id: 'asc' }], take: 201 });
        return { data: rows.slice(0, 200).map(publicRow), truncated: rows.length > 200 };
    }
    async one(org, id) {
        const row = await this.prisma.appointment.findFirst({ where: { id, organizationId: org }, include: { ...include, events: { orderBy: { createdAt: 'asc' } } } });
        if (!row)
            throw new common_1.NotFoundException('Appointment not found.');
        return publicRow(row);
    }
    async validate(tx, org, dto) {
        if (!await tx.facility.findFirst({ where: { id: dto.facilityId, organizationId: org, status: 'ACTIVE' }, select: { id: true } }))
            throw new common_1.BadRequestException('Choose an active facility in this organization.');
        if (!await tx.patient.findFirst({ where: { id: dto.patientId, organizationId: org, status: 'ACTIVE' }, select: { id: true } }))
            throw new common_1.BadRequestException('Choose an active patient in this organization.');
        if (!await tx.practitioner.findFirst({ where: { id: dto.practitionerId, organizationId: org, status: 'ACTIVE', membership: { organizationId: org, status: 'ACTIVE', user: { status: 'ACTIVE' }, facilityAssignments: { some: { organizationId: org, facilityId: dto.facilityId, status: 'ACTIVE', endedAt: null } } } }, select: { id: true } }))
            throw new common_1.BadRequestException('Practitioner needs an active staff membership and assignment to this facility.');
        if (dto.roomId && !await tx.room.findFirst({ where: { id: dto.roomId, organizationId: org, facilityId: dto.facilityId, status: 'ACTIVE' }, select: { id: true } }))
            throw new common_1.BadRequestException('Choose an active room in the selected facility.');
    }
    async checkConflict(tx, org, dto, times, exclude) {
        const found = await tx.appointment.findFirst({ where: { organizationId: org, ...(exclude ? { id: { not: exclude } } : {}), status: { notIn: ['CANCELLED', 'NO_SHOW'] }, startsAt: { lt: times.endsAt }, endsAt: { gt: times.startsAt }, OR: [{ patientId: dto.patientId }, { practitionerId: dto.practitionerId }, ...(dto.roomId ? [{ roomId: dto.roomId }] : [])] }, select: { id: true } });
        if (found)
            throw new common_1.ConflictException('The patient, practitioner, or room already has an overlapping appointment. Choose another time or resource.');
    }
    data(dto) { return { facilityId: dto.facilityId, patientId: dto.patientId, practitionerId: dto.practitionerId, roomId: dto.roomId || null, type: dto.type, reason: dto.reason?.trim() || null }; }
    event(tx, row, actor, action, note) {
        return tx.appointmentEvent.create({ data: { appointmentId: row.id, actorUserId: actor.userId, actorName: `${actor.firstName} ${actor.lastName}`.slice(0, 201), action, note: note?.trim() || null, snapshot: { version: row.version, status: row.status, facilityId: row.facilityId, patientId: row.patientId, practitionerId: row.practitionerId, roomId: row.roomId, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString(), type: row.type, reason: row.reason } } });
    }
    create(org, dto, actor) {
        const hash = (0, node_crypto_1.createHash)('sha256').update(JSON.stringify({ ...this.data(dto), startsAt: new Date(dto.startsAt).toISOString(), durationMinutes: dto.durationMinutes })).digest('hex');
        return this.write(org, async (tx) => {
            const prior = await tx.appointment.findUnique({ where: { organizationId_requestId: { organizationId: org, requestId: dto.requestId } }, include });
            if (prior) {
                if (prior.requestHash !== hash)
                    throw new common_1.ConflictException('Request ID was already used for a different booking.');
                return publicRow(prior);
            }
            const times = (0, appointment_rules_1.slot)(dto.startsAt, dto.durationMinutes);
            await this.validate(tx, org, dto);
            await (0, availability_check_1.assertPractitionerAvailable)(tx, org, dto.facilityId, dto.practitionerId, times);
            await this.checkConflict(tx, org, dto, times);
            const sequence = await tx.appointmentNumberSequence.update({ where: { organizationId: org }, data: { nextValue: { increment: 1 } } });
            const row = await tx.appointment.create({ data: { ...this.data(dto), ...times, organizationId: org, number: `APT-${String(sequence.nextValue - 1).padStart(8, '0')}`, requestId: dto.requestId, requestHash: hash }, include });
            await this.event(tx, row, actor, 'CREATED');
            return publicRow(row);
        });
    }
    update(org, id, dto, actor) {
        return this.write(org, async (tx) => {
            const current = await tx.appointment.findFirst({ where: { id, organizationId: org }, include: { encounter: { select: { id: true } } } });
            if (!current)
                throw new common_1.NotFoundException('Appointment not found.');
            if (current.encounter)
                throw new common_1.ConflictException('This appointment has an encounter. Manage its lifecycle in Encounters.');
            if (current.version !== dto.expectedVersion)
                throw new common_1.ConflictException('Appointment changed. Reload its details before saving.');
            if (!['SCHEDULED', 'CONFIRMED'].includes(current.status))
                throw new common_1.ConflictException('Only scheduled or confirmed appointments can be rescheduled.');
            if (dto.patientId !== current.patientId)
                throw new common_1.BadRequestException('Patient cannot be changed. Cancel and create a new appointment.');
            const times = (0, appointment_rules_1.slot)(dto.startsAt, dto.durationMinutes);
            await this.validate(tx, org, dto);
            await (0, availability_check_1.assertPractitionerAvailable)(tx, org, dto.facilityId, dto.practitionerId, times);
            await this.checkConflict(tx, org, dto, times, id);
            const row = await tx.appointment.update({ where: { id }, data: { ...this.data(dto), ...times, status: 'SCHEDULED', version: { increment: 1 } }, include });
            await this.event(tx, row, actor, 'RESCHEDULED');
            return publicRow(row);
        });
    }
    status(org, id, dto, actor) {
        return this.write(org, async (tx) => {
            const current = await tx.appointment.findFirst({ where: { id, organizationId: org }, include: { encounter: { select: { id: true } } } });
            if (!current)
                throw new common_1.NotFoundException('Appointment not found.');
            if (current.encounter)
                throw new common_1.ConflictException('This appointment has an encounter. Manage its lifecycle in Encounters.');
            if (current.version !== dto.expectedVersion)
                throw new common_1.ConflictException('Appointment changed. Reload its details before saving.');
            (0, appointment_rules_1.assertTransition)(current.status, dto.status, current.startsAt, dto.note);
            if (['CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'].includes(dto.status)) {
                await this.validate(tx, org, { ...current, startsAt: current.startsAt.toISOString(), durationMinutes: 15 });
            }
            const row = await tx.appointment.update({ where: { id }, data: { status: dto.status, version: { increment: 1 }, ...(dto.status === 'CHECKED_IN' ? { checkedInAt: new Date() } : {}) }, include });
            await this.event(tx, row, actor, 'STATUS_CHANGED', dto.note);
            return publicRow(row);
        });
    }
};
exports.AppointmentsService = AppointmentsService;
exports.AppointmentsService = AppointmentsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AppointmentsService);
