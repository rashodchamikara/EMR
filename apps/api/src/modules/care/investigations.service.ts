import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EncountersRepository } from '../encounters/encounters.repository';
import { InvestigationWorklistQueryDto } from './investigations.dto';

@Injectable()
export class InvestigationsService {
  constructor(private readonly repo: EncountersRepository) {}

  async list(org: string, actor: AuthenticatedUser, query: InvestigationWorklistQueryDto) {
    const isAdmin = actor.roles.some(role => role === 'SYSTEM_ADMIN' || role === 'ORG_ADMIN');
    // A staff member may see requests only at facilities to which they have an active assignment.
    // Administrators retain their existing organization-wide reporting overview.
    let facilityIds: string[] | undefined;
    if (!isAdmin) {
      const assignments = await this.repo.db.staffFacilityAssignment.findMany({
        where: {
          organizationId: org,
          status: 'ACTIVE',
          endedAt: null,
          membership: {
            organizationId: org,
            userId: actor.userId,
            status: 'ACTIVE',
            user: {status: 'ACTIVE'},
          },
        },
        select: { facilityId: true },
      });
      facilityIds = [...new Set(assignments.map(row => row.facilityId))];
      if (facilityIds.length === 0) {
        // An empty list is not a reason to reveal cross-facility patient information.
        return {data: [], meta: {page: query.page, limit: query.limit, total: 0, totalPages: 0}};
      }
      if (query.facilityId && !facilityIds.includes(query.facilityId)) {
        throw new ForbiddenException('No active assignment to the selected facility.');
      }
    }

    const search = query.search?.trim();
    const encounter: Prisma.EncounterWhereInput = {
      organizationId: org,
      ...(query.facilityId ? {facilityId: query.facilityId} : facilityIds ? {facilityId: {in: facilityIds}} : {}),
      ...(search ? {
        OR: [
          {number: {contains: search}},
          {patient: {is: {medicalRecordNumber: {contains: search}}}},
          {patient: {is: {firstName: {contains: search}}}},
          {patient: {is: {lastName: {contains: search}}}},
        ],
      } : {}),
    };
    const where: Prisma.CareOrderWhereInput = {
      kind: query.kind ? query.kind : {in: ['LAB', 'IMAGING', 'OTHER']},
      status: query.status ?? 'ISSUED',
      encounter: {is: encounter},
    };
    const [rows, total] = await this.repo.db.$transaction([
      this.repo.db.careOrder.findMany({
        where,
        orderBy: [{updatedAt:'desc'}, {id:'desc'}],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        select: {
          id:true, encounterId:true,kind:true,status:true,version:true,content:true,createdAt:true,updatedAt:true,
          encounter: {select: {number:true,status:true,facilityId:true,
            facility:{select:{name:true}},
            patient:{select:{id:true,firstName:true,lastName:true,medicalRecordNumber:true}}
          }},
          reports: {select:{id:true,name:true,mime:true,size:true,status:true,uploadedBy:true,createdAt:true}, orderBy:{createdAt:'desc'}},
          structuredResult: {select:{id:true,status:true,version:true,updatedAt:true,reviewedAt:true}},
        },
      }),
      this.repo.db.careOrder.count({where}),
    ]);
    return {data:rows,meta:{page:query.page,limit:query.limit,total,totalPages:Math.ceil(total/query.limit)}};
  }
}
