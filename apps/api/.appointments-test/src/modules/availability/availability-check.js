"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertPractitionerAvailable = assertPractitionerAvailable;
const common_1 = require("@nestjs/common");
const availability_time_1 = require("./availability-time");
async function assertPractitionerAvailable(tx, org, facilityId, practitionerId, times) {
    const rows = await tx.availabilityEntry.findMany({ where: { deletedAt: null, calendar: { organizationId: org, facilityId, practitionerId }, startsAt: { lt: times.endsAt }, endsAt: { gt: times.startsAt } }, select: { kind: true, startsAt: true, endsAt: true } });
    if (!(0, availability_time_1.covers)(rows, times))
        throw new common_1.ConflictException('Practitioner is not available for the full appointment at this facility. Select a published available time.');
}
