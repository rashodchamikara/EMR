import { ConflictException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { covers } from './availability-time';
import type { Interval } from './availability-time';
export async function assertPractitionerAvailable(tx:Prisma.TransactionClient,org:string,facilityId:string,practitionerId:string,times:Interval){
  const rows=await tx.availabilityEntry.findMany({where:{deletedAt:null,calendar:{organizationId:org,facilityId,practitionerId},startsAt:{lt:times.endsAt},endsAt:{gt:times.startsAt}},select:{kind:true,startsAt:true,endsAt:true}});
  if(!covers(rows,times))throw new ConflictException('Practitioner is not available for the full appointment at this facility. Select a published available time.');
}
