"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.transitions = void 0;
exports.slot = slot;
exports.assertTransition = assertTransition;
const common_1 = require("@nestjs/common");
exports.transitions = {
    SCHEDULED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
    CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
    CHECKED_IN: ['IN_PROGRESS', 'CANCELLED'],
    IN_PROGRESS: ['COMPLETED'], COMPLETED: [], CANCELLED: [], NO_SHOW: [],
};
function slot(startsAt, duration, now = new Date()) {
    const start = new Date(startsAt);
    if (!Number.isFinite(start.getTime()) || start <= now)
        throw new common_1.BadRequestException('Choose a future appointment time.');
    if (!Number.isInteger(duration) || duration < 5 || duration > 480)
        throw new common_1.BadRequestException('Duration must be 5–480 minutes.');
    return { startsAt: start, endsAt: new Date(start.getTime() + duration * 60000) };
}
function assertTransition(current, next, startsAt, note, now = new Date()) {
    if (!exports.transitions[current].includes(next))
        throw new common_1.ConflictException(`Cannot change ${current} to ${next}.`);
    if (next === 'NO_SHOW' && startsAt > now)
        throw new common_1.BadRequestException('A future appointment cannot be marked no-show.');
    if (next === 'CANCELLED' && !note?.trim())
        throw new common_1.BadRequestException('Enter a cancellation reason.');
}
