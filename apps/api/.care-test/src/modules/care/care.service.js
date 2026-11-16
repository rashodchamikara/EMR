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
exports.CareService = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const client_1 = require("../../generated/prisma/client");
const encounters_repository_1 = require("../encounters/encounters.repository");
const care_rules_1 = require("./care-rules");
const reportSelect = {
    id: true,
    name: true,
    mime: true,
    size: true,
    status: true,
    uploadedBy: true,
    createdAt: true,
    sha256: true,
};
const orderInclude = {
    reports: { select: reportSelect, orderBy: { createdAt: "desc" } },
    events: { orderBy: { version: "desc" } },
};
const name = (actor) => `${actor.firstName} ${actor.lastName}`.slice(0, 201);
const json = (data) => JSON.parse(JSON.stringify(data));
let CareService = class CareService {
    repo;
    constructor(repo) {
        this.repo = repo;
    }
    async scope(tx, org, id, actor, mode = "read") {
        const e = await tx.encounter.findFirst({
            where: { id, organizationId: org },
            include: { participants: true },
        });
        if (!e)
            throw new common_1.NotFoundException("Encounter not found.");
        if (mode === "write" || mode === "allergy") {
            if (!actor.permissions.includes("care.write"))
                throw new common_1.ForbiddenException("Care writing permission required.");
            const administrator = actor.roles.includes("SYSTEM_ADMIN") ||
                (mode === "allergy" && actor.roles.includes("ORG_ADMIN"));
            if (!administrator) {
                const clinician = await tx.practitioner.findFirst({
                    where: {
                        id: {
                            in: [
                                e.practitionerId,
                                ...e.participants.map((p) => p.practitionerId),
                            ],
                        },
                        organizationId: org,
                        status: "ACTIVE",
                        membership: {
                            organizationId: org,
                            userId: actor.userId,
                            status: "ACTIVE",
                            user: { status: "ACTIVE" },
                            facilityAssignments: {
                                some: {
                                    organizationId: org,
                                    facilityId: e.facilityId,
                                    status: "ACTIVE",
                                    endedAt: null,
                                },
                            },
                        },
                    },
                    select: { id: true },
                });
                if (!clinician)
                    throw new common_1.ForbiddenException("An active practitioner on this encounter care team is required.");
            }
            const allowed = mode === "allergy" && administrator
                ? ["OPEN", "IN_PROGRESS", "COMPLETED"] : ["IN_PROGRESS", "COMPLETED"];
            if (!allowed.includes(e.status))
                throw new common_1.ConflictException("Start the encounter first. Cancelled encounters are read-only.");
        }
        if (mode === "report") {
            if (!actor.permissions.includes("care.reports.upload"))
                throw new common_1.ForbiddenException("Report upload permission required.");
            if (e.status === "CANCELLED")
                throw new common_1.ConflictException("Cancelled encounters are read-only.");
            if (!actor.roles.some((r) => ["SYSTEM_ADMIN", "ORG_ADMIN"].includes(r))) {
                const member = await tx.organizationMembership.findFirst({
                    where: {
                        organizationId: org,
                        userId: actor.userId,
                        status: "ACTIVE",
                        user: { status: "ACTIVE" },
                        facilityAssignments: {
                            some: {
                                organizationId: org,
                                facilityId: e.facilityId,
                                status: "ACTIVE",
                                endedAt: null,
                            },
                        },
                    },
                    select: { id: true },
                });
                if (!member)
                    throw new common_1.ForbiddenException("Active facility assignment required to attach reports.");
            }
        }
        return e;
    }
    async scopeForAi(org, id, actor) {
        return this.scope(this.repo.db, org, id, actor, "write");
    }
    async list(org, id, actor) {
        await this.scope(this.repo.db, org, id, actor);
        return this.repo.db.careOrder.findMany({
            where: { encounterId: id },
            include: orderInclude,
            orderBy: { createdAt: "asc" },
        });
    }
    async order(tx, id, orderId) {
        const o = await tx.careOrder.findFirst({
            where: { id: orderId, encounterId: id },
        });
        if (!o)
            throw new common_1.NotFoundException("Order not found.");
        return o;
    }
    async audit(tx, orderId, actor, action, extra = {}) {
        const row = await tx.careOrder.findUniqueOrThrow({
            where: { id: orderId },
        });
        await tx.careOrderEvent.create({
            data: {
                orderId,
                version: row.version,
                action,
                actorUserId: actor.userId,
                actorName: name(actor),
                snapshot: json({
                    kind: row.kind,
                    status: row.status,
                    content: row.content,
                    ...extra,
                }),
            },
        });
        return tx.careOrder.findUniqueOrThrow({
            where: { id: orderId },
            include: orderInclude,
        });
    }
    save(org, id, orderId, dto, actor) {
        const data = (0, care_rules_1.content)(dto);
        return this.repo.transaction(org, async (tx) => {
            await this.scope(tx, org, id, actor, "write");
            if (!orderId) {
                const prior = await tx.careOrder.findUnique({
                    where: { requestId: dto.requestId },
                    include: orderInclude,
                });
                if (prior) {
                    if (prior.encounterId === id &&
                        prior.kind === dto.kind &&
                        (0, care_rules_1.canonical)(prior.content) === (0, care_rules_1.canonical)(data))
                        return prior;
                    throw new common_1.ConflictException("Request identifier already used. Reload before retrying.");
                }
                (0, care_rules_1.version)(0, dto.expectedVersion);
                if ((await tx.careOrder.count({ where: { encounterId: id } })) >= 100)
                    throw new common_1.ConflictException("Maximum 100 orders per encounter.");
                const row = await tx.careOrder.create({
                    data: {
                        encounterId: id,
                        kind: dto.kind,
                        requestId: dto.requestId,
                        content: json(data),
                    },
                });
                return this.audit(tx, row.id, actor, "DRAFT_CREATED");
            }
            const row = await this.order(tx, id, orderId);
            (0, care_rules_1.version)(row.version, dto.expectedVersion);
            if (row.status !== "DRAFT")
                throw new common_1.ConflictException("Issued orders are immutable. Cancel and create a replacement.");
            if (row.kind !== dto.kind || row.requestId !== dto.requestId)
                throw new common_1.BadRequestException("Order kind and request identifier cannot change.");
            await tx.careOrder.update({
                where: { id: row.id },
                data: { content: json(data), version: { increment: 1 } },
            });
            return this.audit(tx, row.id, actor, "DRAFT_UPDATED");
        });
    }
    action(org, id, orderId, dto, actor) {
        return this.repo.transaction(org, async (tx) => {
            await this.scope(tx, org, id, actor, "write");
            const row = await this.order(tx, id, orderId);
            (0, care_rules_1.version)(row.version, dto.expectedVersion);
            if (dto.action === "ISSUE") {
                if (row.status !== "DRAFT")
                    throw new common_1.ConflictException("Only draft orders can be issued.");
                (0, care_rules_1.validateIssue)(row.kind, row.content, dto.reviewed);
            }
            else {
                if (row.status === "CANCELLED")
                    throw new common_1.ConflictException("Already cancelled.");
                if (dto.reason.trim().length < 5)
                    throw new common_1.BadRequestException("Cancellation needs a reason of at least 5 characters.");
            }
            await tx.careOrder.update({
                where: { id: row.id },
                data: {
                    status: dto.action === "ISSUE" ? "ISSUED" : "CANCELLED",
                    version: { increment: 1 },
                },
            });
            return this.audit(tx, row.id, actor, dto.action === "ISSUE" ? "ISSUED" : "CANCELLED", { reason: dto.reason, allergiesReviewed: dto.reviewed });
        });
    }
    async upload(org, id, orderId, dto, file, actor) {
        const type = (0, care_rules_1.reportType)(file), f = file, sha256 = (0, node_crypto_1.createHash)("sha256").update(f.buffer).digest("hex");
        return this.repo.transaction(org, async (tx) => {
            await this.scope(tx, org, id, actor, "report");
            const row = await this.order(tx, id, orderId);
            const previous = await tx.careReport.findUnique({
                where: { requestId: dto.requestId },
                select: { orderId: true, sha256: true },
            });
            if (previous) {
                if (previous.orderId === row.id && previous.sha256 === sha256)
                    return tx.careOrder.findUniqueOrThrow({
                        where: { id: row.id },
                        include: orderInclude,
                    });
                throw new common_1.ConflictException("Upload request identifier already used.");
            }
            (0, care_rules_1.version)(row.version, dto.expectedVersion);
            if (row.kind === "MEDICATION" || row.status !== "ISSUED")
                throw new common_1.ConflictException("Reports require an issued investigation.");
            if ((await tx.careReport.count({ where: { orderId: row.id } })) >= 30)
                throw new common_1.ConflictException("Maximum 30 reports per investigation.");
            const report = await tx.careReport.create({
                data: {
                    orderId: row.id,
                    requestId: dto.requestId,
                    name: (0, care_rules_1.safeName)(f.originalname, type.ext),
                    mime: type.mime,
                    size: f.buffer.length,
                    bytes: new Uint8Array(f.buffer),
                    sha256,
                    uploadedBy: name(actor),
                },
            });
            await tx.careOrder.update({
                where: { id: row.id },
                data: { version: { increment: 1 } },
            });
            return this.audit(tx, row.id, actor, "REPORT_ATTACHED", {
                reportId: report.id,
                name: report.name,
                sha256,
            });
        });
    }
    reportError(org, id, orderId, reportId, dto, actor) {
        return this.repo.transaction(org, async (tx) => {
            await this.scope(tx, org, id, actor, "report");
            const row = await this.order(tx, id, orderId);
            (0, care_rules_1.version)(row.version, dto.expectedVersion);
            const report = await tx.careReport.findFirst({
                where: { id: reportId, orderId: row.id },
                select: { id: true, status: true },
            });
            if (!report)
                throw new common_1.NotFoundException("Report not found.");
            if (report.status !== "AVAILABLE")
                throw new common_1.ConflictException("Report already marked in error.");
            await tx.careReport.update({
                where: { id: reportId },
                data: { status: "ENTERED_IN_ERROR" },
            });
            await tx.careOrder.update({
                where: { id: row.id },
                data: { version: { increment: 1 } },
            });
            return this.audit(tx, row.id, actor, "REPORT_ENTERED_IN_ERROR", {
                reportId,
                reason: dto.reason,
            });
        });
    }
    async download(org, id, orderId, reportId, actor) {
        await this.scope(this.repo.db, org, id, actor);
        await this.order(this.repo.db, id, orderId);
        const report = await this.repo.db.careReport.findFirst({
            where: { id: reportId, orderId },
        });
        if (!report)
            throw new common_1.NotFoundException("Report not found.");
        if (report.status !== "AVAILABLE")
            throw new common_1.ConflictException("This report was entered in error.");
        return report;
    }
    async history(org, id, page, actor) {
        const e = await this.scope(this.repo.db, org, id, actor);
        return this.repo.db.$transaction(async (tx) => {
            const where = {
                organizationId: org,
                patientId: e.patientId,
                id: { not: id },
            };
            const visits = await tx.encounter.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip: (page - 1) * 10,
                take: 10,
                select: {
                    id: true,
                    number: true,
                    status: true,
                    reason: true,
                    createdAt: true,
                    facility: { select: { name: true } },
                    practitioner: {
                        select: {
                            membership: {
                                select: {
                                    user: { select: { firstName: true, lastName: true } },
                                },
                            },
                        },
                    },
                    clinicalDocument: true,
                    careOrders: {
                        include: { reports: { select: reportSelect } },
                        orderBy: { createdAt: "asc" },
                    },
                },
            });
            const total = await tx.encounter.count({ where });
            const allergies = await tx.careAllergyProfile.findUnique({
                where: { patientId: e.patientId },
                include: { events: { orderBy: { version: "desc" } } },
            });
            return { visits, total, page, allergies };
        }, { isolationLevel: client_1.Prisma.TransactionIsolationLevel.RepeatableRead });
    }
    allergies(org, id, dto, actor) {
        (0, care_rules_1.validateAllergies)(dto);
        return this.repo.transaction(org, async (tx) => {
            const e = await this.scope(tx, org, id, actor, "allergy");
            const old = await tx.careAllergyProfile.findUnique({
                where: { patientId: e.patientId },
            });
            (0, care_rules_1.version)(old?.version ?? 0, dto.expectedVersion);
            const profile = await tx.careAllergyProfile.upsert({
                where: { patientId: e.patientId },
                create: {
                    patientId: e.patientId,
                    status: dto.status,
                    entries: json(dto.entries),
                },
                update: {
                    status: dto.status,
                    entries: json(dto.entries),
                    version: { increment: 1 },
                },
            });
            await tx.careAllergyEvent.create({
                data: {
                    profileId: profile.id,
                    version: profile.version,
                    actorUserId: actor.userId,
                    actorName: name(actor),
                    snapshot: json({
                        status: dto.status,
                        entries: dto.entries,
                        reason: dto.reason,
                        encounterId: id,
                    }),
                },
            });
            return tx.careAllergyProfile.findUniqueOrThrow({
                where: { id: profile.id },
                include: { events: { orderBy: { version: "desc" } } },
            });
        });
    }
};
exports.CareService = CareService;
exports.CareService = CareService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [encounters_repository_1.EncountersRepository])
], CareService);
