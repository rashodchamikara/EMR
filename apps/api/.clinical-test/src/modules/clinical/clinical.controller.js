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
exports.ClinicalController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const require_permissions_decorator_1 = require("../auth/decorators/require-permissions.decorator");
const organization_context_guard_1 = require("../auth/guards/organization-context.guard");
const clinical_dto_1 = require("./clinical.dto");
const clinical_service_1 = require("./clinical.service");
let ClinicalController = class ClinicalController {
    service;
    constructor(service) {
        this.service = service;
    }
    read(org, id, response) { return this.service.read(org, id).then(row => response.json(row ?? null)); }
    save(org, id, dto, actor) { return this.service.save(org, id, dto, actor); }
    sign(org, id, dto, actor) { return this.service.sign(org, id, dto, actor); }
    amend(org, id, dto, actor) { return this.service.amend(org, id, dto, actor); }
    error(org, id, dto, actor) { return this.service.error(org, id, dto, actor); }
};
exports.ClinicalController = ClinicalController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)('encounters.read', 'clinical.read'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('encounterId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", void 0)
], ClinicalController.prototype, "read", null);
__decorate([
    (0, common_1.Put)(),
    (0, require_permissions_decorator_1.RequirePermissions)('encounters.read', 'clinical.read', 'clinical.write'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('encounterId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, clinical_dto_1.ClinicalContentDto, Object]),
    __metadata("design:returntype", void 0)
], ClinicalController.prototype, "save", null);
__decorate([
    (0, common_1.Post)('sign'),
    (0, require_permissions_decorator_1.RequirePermissions)('encounters.read', 'clinical.read', 'clinical.sign'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('encounterId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, clinical_dto_1.ClinicalVersionDto, Object]),
    __metadata("design:returntype", void 0)
], ClinicalController.prototype, "sign", null);
__decorate([
    (0, common_1.Post)('amend'),
    (0, require_permissions_decorator_1.RequirePermissions)('encounters.read', 'clinical.read', 'clinical.sign'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('encounterId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, clinical_dto_1.ClinicalAmendmentDto, Object]),
    __metadata("design:returntype", void 0)
], ClinicalController.prototype, "amend", null);
__decorate([
    (0, common_1.Post)('entered-in-error'),
    (0, require_permissions_decorator_1.RequirePermissions)('encounters.read', 'clinical.read', 'clinical.error'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('encounterId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, clinical_dto_1.ClinicalReasonDto, Object]),
    __metadata("design:returntype", void 0)
], ClinicalController.prototype, "error", null);
exports.ClinicalController = ClinicalController = __decorate([
    (0, swagger_1.ApiTags)('Clinical documentation'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('organizations/:organizationId/encounters/:encounterId/clinical'),
    (0, common_1.UseGuards)(organization_context_guard_1.OrganizationContextGuard),
    __metadata("design:paramtypes", [clinical_service_1.ClinicalService])
], ClinicalController);
