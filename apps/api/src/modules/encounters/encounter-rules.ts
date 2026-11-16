import { BadRequestException, ConflictException } from '@nestjs/common';
import { EncounterStatus } from '../../generated/prisma/client';
export function assertEncounterTransition(current: EncounterStatus, next: EncounterStatus, note?: string) {
  const allowed: Record<EncounterStatus,EncounterStatus[]>={OPEN:['IN_PROGRESS','CANCELLED'],IN_PROGRESS:['COMPLETED'],COMPLETED:[],CANCELLED:[]};
  if(!allowed[current].includes(next))throw new ConflictException(`Cannot change ${current} to ${next}.`);
  if(next==='CANCELLED'&&!note?.trim())throw new BadRequestException('Enter a cancellation reason.');
}
