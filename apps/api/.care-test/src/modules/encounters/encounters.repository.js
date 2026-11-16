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
exports.EncountersRepository = exports.publicEncounter = exports.encounterInclude = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const client_1 = require("../../generated/prisma/client");
exports.encounterInclude = {
    patient: { select: { id: true, firstName: true, lastName: true, medicalRecordNumber: true } },
    facility: { select: { id: true, name: true } }, department: { select: { id: true, name: true } },
    practitioner: { select: { id: true, membership: { select: { user: { select: { firstName: true, lastName: true } } } } } },
    appointment: { select: { id: true, number: true, status: true, startsAt: true } },
    participants: { include: { practitioner: { select: { id: true, membership: { select: { user: { select: { firstName: true, lastName: true } } } } } } } },
};
const publicEncounter = (row) => { const { requestId: _id, requestHash: _hash, ...rest } = row; return rest; };
exports.publicEncounter = publicEncounter;
let EncountersRepository = class EncountersRepository {
    db;
    constructor(db) {
        this.db = db;
    }
    async transaction(org, work) {
        for (let attempt = 0;; attempt++)
            try {
                return await this.db.$transaction(async (tx) => {
                    if (!await tx.organization.findFirst({ where: { id: org, status: 'ACTIVE' }, select: { id: true } }))
                        throw new common_1.BadRequestException('An active organization is required.');
                    // Same locking row as Sprint 7: appointment and encounter mutations share one lock order.
                    await tx.appointmentNumberSequence.upsert({ where: { organizationId: org }, create: { organizationId: org }, update: { nextValue: { increment: 0 } } });
                    return work(tx);
                }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 15000 });
            }
            catch (error) {
                const code = error.code;
                if (attempt < 2 && (code === 'P2034' || code === 'P2002'))
                    continue;
                if (code === 'P2034' || code === 'P2002')
                    throw new common_1.ConflictException('Concurrent visit change. Refresh and retry.');
                throw error;
            }
    }
    async list(where, page, limit) {
        const [rows, total] = await this.db.$transaction([this.db.encounter.findMany({ where, include: exports.encounterInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }), this.db.encounter.count({ where })], { isolationLevel: client_1.Prisma.TransactionIsolationLevel.RepeatableRead });
        return { data: rows.map(exports.publicEncounter), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    }
    one(org, id) { return this.db.encounter.findFirst({ where: { id, organizationId: org }, include: { ...exports.encounterInclude, events: { orderBy: { version: 'asc' } } } }); }
};
exports.EncountersRepository = EncountersRepository;
exports.EncountersRepository = EncountersRepository = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], EncountersRepository);
