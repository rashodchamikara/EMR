import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { availability, catalogue, matchProduct, stockSummary } from "../pharmacy/pharmacy-stock";
import { localDay } from "../pharmacy/pharmacy-rules";
import type { AvailabilityDto } from "../pharmacy/pharmacy.dto";
import { createHash } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import { EncountersRepository } from "../encounters/encounters.repository";
import type { AuthenticatedUser } from "../auth/auth.types";
import {
  AllergyDto,
  OrderActionDto,
  OrderDto,
  ReasonDto,
  ReportUploadDto,
} from "./care.dto";
import {
  canonical,
  content,
  IncomingFile,
  reportType,
  safeName,
  validateAllergies,
  validateIssue,
  version,
} from "./care-rules";
const reportSelect = {
  id: true,
  name: true,
  mime: true,
  size: true,
  status: true,
  uploadedBy: true,
  createdAt: true,
  sha256: true,
} as const;
const orderInclude = {
  pharmacyFulfillment: true,
  reports: { select: reportSelect, orderBy: { createdAt: "desc" as const } },
  events: { orderBy: { version: "desc" as const } },
};
const name = (actor: AuthenticatedUser) =>
  `${actor.firstName} ${actor.lastName}`.slice(0, 201);
const json = (data: unknown) =>
  JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue;
@Injectable()
export class CareService {
  constructor(private readonly repo: EncountersRepository) {}
  async scope(
    tx: Prisma.TransactionClient,
    org: string,
    id: string,
    actor: AuthenticatedUser,
    mode: "read" | "write" | "report" | "allergy" = "read",
  ) {
    const e = await tx.encounter.findFirst({
      where: { id, organizationId: org },
      include: { participants: true },
    });
    if (!e) throw new NotFoundException("Encounter not found.");
    if (mode === "write" || mode === "allergy") {
      if (!actor.permissions.includes("care.write"))
        throw new ForbiddenException("Care writing permission required.");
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
        throw new ForbiddenException(
          "An active practitioner on this encounter care team is required.",
        );
      }
      const allowed = mode === "allergy" && administrator
        ? ["OPEN", "IN_PROGRESS", "COMPLETED"] : ["IN_PROGRESS", "COMPLETED"];
      if (!allowed.includes(e.status))
        throw new ConflictException(
          "Start the encounter first. Cancelled encounters are read-only.",
        );
    }
    if (mode === "report") {
      if (!actor.permissions.includes("care.reports.upload"))
        throw new ForbiddenException("Report upload permission required.");
      if (e.status === "CANCELLED")
        throw new ConflictException("Cancelled encounters are read-only.");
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
          throw new ForbiddenException(
            "Active facility assignment required to attach reports.",
          );
      }
    }
    return e;
  }
  async scopeForAi(org: string, id: string, actor: AuthenticatedUser) {
    return this.scope(this.repo.db, org, id, actor, "write");
  }
  async pharmacyAvailability(org:string,id:string,dto:AvailabilityDto,actor:AuthenticatedUser){
    const e=await this.scope(this.repo.db,org,id,actor,'write');
    const facility=await this.repo.db.facility.findFirstOrThrow({where:{id:e.facilityId,organizationId:org,status:'ACTIVE'}});
    return availability(this.repo.db,org,facility,{...dto});
  }
  async pharmacyCatalogue(org:string,id:string,q:string,actor:AuthenticatedUser){
    const e=await this.scope(this.repo.db,org,id,actor,'write');
    const facility=await this.repo.db.facility.findFirstOrThrow({where:{id:e.facilityId,organizationId:org,status:'ACTIVE'}});
    const products=await catalogue(this.repo.db,org,facility.id,q);
    const day=localDay(facility.timezone);
    return products.map(p=>({id:p.id,name:p.name,strength:p.strength,form:p.form,unit:p.unit,sku:p.sku,type:p.type,stock:{...stockSummary(p.inventories[0]?.batches??[],p.inventories[0]?.reorderMilli??0,day),productId:p.id}}));
  }
  async list(org: string, id: string, actor: AuthenticatedUser) {
    await this.scope(this.repo.db, org, id, actor);
    return this.repo.db.careOrder.findMany({
      where: { encounterId: id },
      include: orderInclude,
      orderBy: { createdAt: "asc" },
    });
  }
  async order(tx: Prisma.TransactionClient, id: string, orderId: string) {
    const o = await tx.careOrder.findFirst({
      where: { id: orderId, encounterId: id },
    });
    if (!o) throw new NotFoundException("Order not found.");
    return o;
  }
  async audit(
    tx: Prisma.TransactionClient,
    orderId: string,
    actor: AuthenticatedUser,
    action: string,
    extra: Record<string, unknown> = {},
  ) {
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
  save(
    org: string,
    id: string,
    orderId: string | null,
    dto: OrderDto,
    actor: AuthenticatedUser,
  ) {
    const data = content(dto);
    return this.repo.transaction(org, async (tx) => {
      await this.scope(tx, org, id, actor, "write");
      if (dto.kind === 'MEDICATION' && dto.medication?.pharmacyProductId && !await matchProduct(tx, org, data as Record<string,unknown>)) throw new BadRequestException('Selected pharmacy product no longer matches medicine name, strength, form or unit. Clear selection or choose again.');
      if (!orderId) {
        const prior = await tx.careOrder.findUnique({
          where: { requestId: dto.requestId },
          include: orderInclude,
        });
        if (prior) {
          if (
            prior.encounterId === id &&
            prior.kind === dto.kind &&
            canonical(prior.content) === canonical(data)
          )
            return prior;
          throw new ConflictException(
            "Request identifier already used. Reload before retrying.",
          );
        }
        version(0, dto.expectedVersion);
        if ((await tx.careOrder.count({ where: { encounterId: id } })) >= 100)
          throw new ConflictException("Maximum 100 orders per encounter.");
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
      version(row.version, dto.expectedVersion);
      if (row.status !== "DRAFT")
        throw new ConflictException(
          "Issued orders are immutable. Cancel and create a replacement.",
        );
      if (row.kind !== dto.kind || row.requestId !== dto.requestId)
        throw new BadRequestException(
          "Order kind and request identifier cannot change.",
        );
      await tx.careOrder.update({
        where: { id: row.id },
        data: { content: json(data), version: { increment: 1 } },
      });
      return this.audit(tx, row.id, actor, "DRAFT_UPDATED");
    });
  }
  action(
    org: string,
    id: string,
    orderId: string,
    dto: OrderActionDto,
    actor: AuthenticatedUser,
  ) {
    return this.repo.transaction(org, async (tx) => {
      await this.scope(tx, org, id, actor, "write");
      const row = await this.order(tx, id, orderId);
      version(row.version, dto.expectedVersion);
      if (dto.action === "ISSUE") {
        if (row.status !== "DRAFT")
          throw new ConflictException("Only draft orders can be issued.");
        validateIssue(
          row.kind,
          row.content as Record<string, unknown>,
          dto.reviewed,
        );
      } else {
        const fulfillment=await tx.pharmacyFulfillment.findUnique({where:{orderId:row.id}});
        if(fulfillment?.status==='DISPENSED')throw new ConflictException('Already fully dispensed. Do not cancel the original record; use a documented clinical correction and pharmacy reconciliation.');
        if (row.status === "CANCELLED")
          throw new ConflictException("Already cancelled.");
        if (dto.reason.trim().length < 5)
          throw new BadRequestException(
            "Cancellation needs a reason of at least 5 characters.",
          );
      }
      await tx.careOrder.update({
        where: { id: row.id },
        data: {
          status: dto.action === "ISSUE" ? "ISSUED" : "CANCELLED",
          version: { increment: 1 },
        },
      });
      return this.audit(
        tx,
        row.id,
        actor,
        dto.action === "ISSUE" ? "ISSUED" : "CANCELLED",
        { reason: dto.reason, allergiesReviewed: dto.reviewed },
      );
    });
  }
  async upload(
    org: string,
    id: string,
    orderId: string,
    dto: ReportUploadDto,
    file: IncomingFile | undefined,
    actor: AuthenticatedUser,
  ) {
    const type = reportType(file),
      f = file!,
      sha256 = createHash("sha256").update(f.buffer).digest("hex");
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
        throw new ConflictException("Upload request identifier already used.");
      }
      version(row.version, dto.expectedVersion);
      if (row.kind === "MEDICATION" || row.status !== "ISSUED")
        throw new ConflictException("Reports require an issued investigation.");
      if ((await tx.careReport.count({ where: { orderId: row.id } })) >= 30)
        throw new ConflictException("Maximum 30 reports per investigation.");
      const report = await tx.careReport.create({
        data: {
          orderId: row.id,
          requestId: dto.requestId,
          name: safeName(f.originalname, type.ext),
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
  reportError(
    org: string,
    id: string,
    orderId: string,
    reportId: string,
    dto: ReasonDto,
    actor: AuthenticatedUser,
  ) {
    return this.repo.transaction(org, async (tx) => {
      await this.scope(tx, org, id, actor, "report");
      const row = await this.order(tx, id, orderId);
      version(row.version, dto.expectedVersion);
      const report = await tx.careReport.findFirst({
        where: { id: reportId, orderId: row.id },
        select: { id: true, status: true },
      });
      if (!report) throw new NotFoundException("Report not found.");
      if (report.status !== "AVAILABLE")
        throw new ConflictException("Report already marked in error.");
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
  async download(
    org: string,
    id: string,
    orderId: string,
    reportId: string,
    actor: AuthenticatedUser,
  ) {
    await this.scope(this.repo.db, org, id, actor);
    await this.order(this.repo.db, id, orderId);
    const report = await this.repo.db.careReport.findFirst({
      where: { id: reportId, orderId },
    });
    if (!report) throw new NotFoundException("Report not found.");
    if (report.status !== "AVAILABLE")
      throw new ConflictException("This report was entered in error.");
    return report;
  }
  async history(
    org: string,
    id: string,
    page: number,
    actor: AuthenticatedUser,
  ) {
    const e = await this.scope(this.repo.db, org, id, actor);
    return this.repo.db.$transaction(
      async (tx) => {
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
              include: { reports: { select: reportSelect }, pharmacyFulfillment:true },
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
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  allergies(
    org: string,
    id: string,
    dto: AllergyDto,
    actor: AuthenticatedUser,
  ) {
    validateAllergies(dto);
    return this.repo.transaction(org, async (tx) => {
      const e = await this.scope(tx, org, id, actor, "allergy");
      const old = await tx.careAllergyProfile.findUnique({
        where: { patientId: e.patientId },
      });
      version(old?.version ?? 0, dto.expectedVersion);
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
}
