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
exports.AvailabilityController = void 0;
const common_1 = require("@nestjs/common");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const require_permissions_decorator_1 = require("../auth/decorators/require-permissions.decorator");
const organization_context_guard_1 = require("../auth/guards/organization-context.guard");
const availability_dto_1 = require("./availability.dto");
const availability_service_1 = require("./availability.service");
let AvailabilityController = class AvailabilityController {
    service;
    constructor(service) {
        this.service = service;
    }
    options(org, q, actor) { return this.service.options(org, actor, q.facilityId); }
    calendar(org, q, actor) { return this.service.calendar(org, q, actor); }
    add(org, dto, actor) { return this.service.change(org, dto, actor, 'ADD'); }
    update(org, id, dto, actor) { return this.service.change(org, dto, actor, 'UPDATE', id); }
    remove(org, id, dto, actor) { return this.service.change(org, dto, actor, 'REMOVE', id); }
};
exports.AvailabilityController = AvailabilityController;
__decorate([
    (0, common_1.Get)('options'),
    (0, require_permissions_decorator_1.RequirePermissions)('availability.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, availability_dto_1.AvailabilityOptionsDto, Object]),
    __metadata("design:returntype", void 0)
], AvailabilityController.prototype, "options", null);
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)('availability.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, availability_dto_1.CalendarQueryDto, Object]),
    __metadata("design:returntype", void 0)
], AvailabilityController.prototype, "calendar", null);
__decorate([
    (0, common_1.Post)(),
    (0, require_permissions_decorator_1.RequirePermissions)('availability.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, availability_dto_1.AddAvailabilityDto, Object]),
    __metadata("design:returntype", void 0)
], AvailabilityController.prototype, "add", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, require_permissions_decorator_1.RequirePermissions)('availability.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, availability_dto_1.SaveAvailabilityDto, Object]),
    __metadata("design:returntype", void 0)
], AvailabilityController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/remove'),
    (0, require_permissions_decorator_1.RequirePermissions)('availability.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, availability_dto_1.CalendarVersionDto, Object]),
    __metadata("design:returntype", void 0)
], AvailabilityController.prototype, "remove", null);
exports.AvailabilityController = AvailabilityController = __decorate([
    (0, common_1.Controller)('organizations/:organizationId/availability'),
    (0, common_1.UseGuards)(organization_context_guard_1.OrganizationContextGuard),
    __metadata("design:paramtypes", [availability_service_1.AvailabilityService])
], AvailabilityController);
