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
exports.ClinicalService = void 0;
const common_1 = require("@nestjs/common");
const encounters_repository_1 = require("../encounters/encounters.repository");
const clinical_rules_1 = require("./clinical-rules");
const full = { revisions: { orderBy: { version: 'desc' } } };
let ClinicalService = class ClinicalService {
    repo;
    constructor(repo) {
        this.repo = repo;
    }
    async encounter(tx, org, id) {
        const row = await tx.encounter.findFirst({ where: { id, organizationId: org }, include: { participants: true } });
        if (!row)
            throw new common_1.NotFoundException('Encounter not found.');
        return row;
    }
    async read(org, id) {
        await this.encounter(this.repo.db, org, id);
        return this.repo.db.clinicalDocument.findUnique({ where: { encounterId: id }, include: full });
    }
    content(dto) { return { subjective: dto.subjective.trim(), objective: dto.objective.trim(), assessment: dto.assessment.trim(), plan: dto.plan.trim(), diagnoses: dto.diagnoses.map(d => ({ description: d.description.trim(), code: d.code.trim().toUpperCase(), system: d.system, certainty: d.certainty, primary: d.primary })) }; }
    async audit(tx, row, actor, action, reason) {
        await tx.clinicalRevision.create({ data: { documentId: row.id, version: row.version, action, actorUserId: actor.userId, actorName: `${actor.firstName} ${actor.lastName}`.slice(0, 201), reason: reason ?? null, snapshot: { status: row.status, subjective: row.subjective, objective: row.objective, assessment: row.assessment, plan: row.plan, diagnoses: row.diagnoses, signedAt: row.signedAt?.toISOString() ?? null, signedByUserId: row.signedByUserId, signedByName: row.signedByName } } });
        return tx.clinicalDocument.findUniqueOrThrow({ where: { id: row.id }, include: full });
    }
    async signer(tx, org, encounter, actor) {
        const ids = [encounter.practitionerId, ...encounter.participants.map(p => p.practitionerId)];
        const clinician = await tx.practitioner.findFirst({ where: { id: { in: ids }, organizationId: org, status: 'ACTIVE', membership: { organizationId: org, userId: actor.userId, status: 'ACTIVE', user: { status: 'ACTIVE' }, facilityAssignments: { some: { organizationId: org, facilityId: encounter.facilityId, status: 'ACTIVE', endedAt: null } } } }, select: { id: true } });
        if (!clinician)
            throw new common_1.ForbiddenException('Signing requires your own active practitioner profile on this encounter care team and an active assignment to its facility.');
        return { signedByUserId: actor.userId, signedByName: `${actor.firstName} ${actor.lastName}`.slice(0, 201), signedAt: new Date() };
    }
    save(org, id, dto, actor) {
        (0, clinical_rules_1.validateClinicalContent)(dto);
        return this.repo.transaction(org, async (tx) => {
            const e = await this.encounter(tx, org, id);
            if (e.status === 'CANCELLED')
                throw new common_1.ConflictException('Cancelled visits are read-only.');
            const current = await tx.clinicalDocument.findUnique({ where: { encounterId: id } });
            (0, clinical_rules_1.assertClinicalAction)(current?.status, 'SAVE', current?.version ?? 0, dto.expectedVersion);
            const content = this.content(dto);
            const row = current ? await tx.clinicalDocument.update({ where: { id: current.id }, data: { ...content, version: { increment: 1 } } }) : await tx.clinicalDocument.create({ data: { encounterId: id, ...content } });
            return this.audit(tx, row, actor, current ? 'DRAFT_UPDATED' : 'DRAFT_CREATED');
        });
    }
    sign(org, id, dto, actor) {
        return this.repo.transaction(org, async (tx) => {
            const e = await this.encounter(tx, org, id);
            if (!['IN_PROGRESS', 'COMPLETED'].includes(e.status))
                throw new common_1.ConflictException('Start the visit before signing.');
            const current = await tx.clinicalDocument.findUnique({ where: { encounterId: id } });
            (0, clinical_rules_1.assertClinicalAction)(current?.status, 'SIGN', current?.version ?? 0, dto.expectedVersion);
            (0, clinical_rules_1.validateClinicalContent)({ ...current, expectedVersion: dto.expectedVersion, diagnoses: current.diagnoses }, true);
            const signature = await this.signer(tx, org, e, actor);
            const row = await tx.clinicalDocument.update({ where: { id: current.id }, data: { status: 'SIGNED', ...signature, version: { increment: 1 } } });
            return this.audit(tx, row, actor, 'SIGNED');
        });
    }
    amend(org, id, dto, actor) {
        (0, clinical_rules_1.validateClinicalContent)(dto, true);
        return this.repo.transaction(org, async (tx) => {
            const e = await this.encounter(tx, org, id);
            if (!['IN_PROGRESS', 'COMPLETED'].includes(e.status))
                throw new common_1.ConflictException('This visit cannot be amended.');
            const current = await tx.clinicalDocument.findUnique({ where: { encounterId: id } });
            (0, clinical_rules_1.assertClinicalAction)(current?.status, 'AMEND', current?.version ?? 0, dto.expectedVersion);
            const signature = await this.signer(tx, org, e, actor);
            const row = await tx.clinicalDocument.update({ where: { id: current.id }, data: { ...this.content(dto), ...signature, status: 'AMENDED', version: { increment: 1 } } });
            return this.audit(tx, row, actor, 'AMENDED', dto.reason.trim());
        });
    }
    error(org, id, dto, actor) {
        return this.repo.transaction(org, async (tx) => {
            await this.encounter(tx, org, id);
            const current = await tx.clinicalDocument.findUnique({ where: { encounterId: id } });
            (0, clinical_rules_1.assertClinicalAction)(current?.status, 'ERROR', current?.version ?? 0, dto.expectedVersion);
            const row = await tx.clinicalDocument.update({ where: { id: current.id }, data: { status: 'ENTERED_IN_ERROR', version: { increment: 1 } } });
            return this.audit(tx, row, actor, 'ENTERED_IN_ERROR', dto.reason.trim());
        });
    }
};
exports.ClinicalService = ClinicalService;
exports.ClinicalService = ClinicalService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [encounters_repository_1.EncountersRepository])
], ClinicalService);
