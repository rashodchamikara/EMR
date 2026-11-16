import { BadRequestException, ConflictException } from '@nestjs/common';
import { AppointmentStatus } from '../../generated/prisma/client';
export const transitions: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ['CONFIRMED','CHECKED_IN','CANCELLED','NO_SHOW'],
  CONFIRMED: ['CHECKED_IN','CANCELLED','NO_SHOW'],
  CHECKED_IN: ['IN_PROGRESS','CANCELLED'],
  IN_PROGRESS: ['COMPLETED'], COMPLETED: [], CANCELLED: [], NO_SHOW: [],
};
export function slot(startsAt: string, duration: number, now = new Date()) {
  const start = new Date(startsAt);
  if (!Number.isFinite(start.getTime()) || start <= now) throw new BadRequestException('Choose a future appointment time.');
  if (!Number.isInteger(duration) || duration < 5 || duration > 480) throw new BadRequestException('Duration must be 5–480 minutes.');
  return { startsAt: start, endsAt: new Date(start.getTime() + duration * 60000) };
}
export function assertTransition(current: AppointmentStatus, next: AppointmentStatus, startsAt: Date, note?: string, now = new Date()) {
  if (!transitions[current].includes(next)) throw new ConflictException(`Cannot change ${current} to ${next}.`);
  if (next === 'NO_SHOW' && startsAt > now) throw new BadRequestException('A future appointment cannot be marked no-show.');
  if (next === 'CANCELLED' && !note?.trim()) throw new BadRequestException('Enter a cancellation reason.');
}
