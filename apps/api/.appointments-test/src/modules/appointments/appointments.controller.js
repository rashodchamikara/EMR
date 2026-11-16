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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentsController = void 0;
const availability_service_1 = require("../availability/availability.service");
const availability_dto_1 = require("../availability/availability.dto");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const require_permissions_decorator_1 = require("../auth/decorators/require-permissions.decorator");
const organization_context_guard_1 = require("../auth/guards/organization-context.guard");
const appointment_dto_1 = require("./dto/appointment.dto");
const appointments_service_1 = require("./appointments.service");
let AppointmentsController = class AppointmentsController {
    service;
    availability;
    constructor(service, availability) {
        this.service = service;
        this.availability = availability;
    }
    slots(org, q) { return this.availability.slots(org, q); }
    facilities(org) { return this.service.facilities(org); }
    resources(org, q) { return this.service.resources(org, q.facilityId); }
    patients(org, q) { return this.service.patients(org, q.search, q.page); }
    queue(org, q) { return this.service.queue(org, q.facilityId); }
    list(org, q) { return this.service.list(org, q); }
    one(org, id) { return this.service.one(org, id); }
    create(org, dto, actor) { return this.service.create(org, dto, actor); }
    update(org, id, dto, actor) { return this.service.update(org, id, dto, actor); }
    status(org, id, dto, actor) { return this.service.status(org, id, dto, actor); }
};
exports.AppointmentsController = AppointmentsController;
__decorate([
    (0, common_1.Get)('available-slots'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, availability_dto_1.AvailableSlotsDto]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "slots", null);
__decorate([
    (0, common_1.Get)('facilities'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "facilities", null);
__decorate([
    (0, common_1.Get)('resources'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, appointment_dto_1.FacilityQueryDto]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "resources", null);
__decorate([
    (0, common_1.Get)('patient-options'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, appointment_dto_1.PatientLookupDto]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "patients", null);
__decorate([
    (0, common_1.Get)('queue'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    (0, swagger_1.ApiOperation)({ summary: 'Facility waiting queue ordered by check-in, including unfinished prior-day visits' }),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, appointment_dto_1.FacilityQueryDto]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "queue", null);
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, appointment_dto_1.AppointmentQueryDto]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "one", null);
__decorate([
    (0, common_1.Post)(),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read', 'appointments.create'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, appointment_dto_1.CreateAppointmentDto, Object]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "create", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read', 'appointments.update'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, appointment_dto_1.UpdateAppointmentDto, Object]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "update", null);
__decorate([
    (0, common_1.Patch)(':id/status'),
    (0, require_permissions_decorator_1.RequirePermissions)('appointments.read', 'appointments.update'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, appointment_dto_1.AppointmentStatusDto, Object]),
    __metadata("design:returntype", void 0)
], AppointmentsController.prototype, "status", null);
exports.AppointmentsController = AppointmentsController = __decorate([
    (0, swagger_1.ApiTags)('Appointments'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('organizations/:organizationId/appointments'),
    (0, common_1.UseGuards)(organization_context_guard_1.OrganizationContextGuard),
    __metadata("design:paramtypes", [appointments_service_1.AppointmentsService, availability_service_1.AvailabilityService])
], AppointmentsController);
