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
exports.CareController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const throttler_1 = require("@nestjs/throttler");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const require_permissions_decorator_1 = require("../auth/decorators/require-permissions.decorator");
const organization_context_guard_1 = require("../auth/guards/organization-context.guard");
const care_service_1 = require("./care.service");
const care_ai_service_1 = require("./care-ai.service");
const care_dto_1 = require("./care.dto");
const uploadOptions = {
    limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 4, parts: 5 },
};
let CareController = class CareController {
    care;
    ai;
    constructor(care, ai) {
        this.care = care;
        this.ai = ai;
    }
    list(org, id, actor) {
        return this.care.list(org, id, actor);
    }
    create(org, id, dto, actor) {
        return this.care.save(org, id, null, dto, actor);
    }
    update(org, id, oid, dto, actor) {
        return this.care.save(org, id, oid, dto, actor);
    }
    action(org, id, oid, dto, actor) {
        return this.care.action(org, id, oid, dto, actor);
    }
    upload(org, id, oid, dto, file, actor) {
        return this.care.upload(org, id, oid, dto, file, actor);
    }
    reportError(org, id, oid, rid, dto, actor) {
        return this.care.reportError(org, id, oid, rid, dto, actor);
    }
    history(org, id, dto, actor) {
        return this.care.history(org, id, dto.page, actor);
    }
    allergies(org, id, dto, actor) {
        return this.care.allergies(org, id, dto, actor);
    }
    transcribe(org, id, file, actor) {
        return this.ai.transcribe(org, id, file, actor);
    }
    suggest(org, id, dto, actor) {
        return this.ai.suggest(org, id, dto.query, actor);
    }
    summarize(org, id, dto, actor) { return this.ai.summarize(org, id, dto.text, actor); }
    async download(org, id, oid, rid, actor, res) {
        const file = await this.care.download(org, id, oid, rid, actor);
        res
            .set({
            "Content-Type": file.mime,
            "Content-Disposition": `attachment; filename="${file.name}"`,
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        })
            .send(Buffer.from(file.bytes));
    }
};
exports.CareController = CareController;
__decorate([
    (0, common_1.Get)("orders"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.read"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "list", null);
__decorate([
    (0, common_1.Post)("orders"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.write"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, care_dto_1.OrderDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "create", null);
__decorate([
    (0, common_1.Put)("orders/:orderId"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.write"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)("orderId", common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Body)()),
    __param(4, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, care_dto_1.OrderDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "update", null);
__decorate([
    (0, common_1.Post)("orders/:orderId/action"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.write"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)("orderId", common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Body)()),
    __param(4, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, care_dto_1.OrderActionDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "action", null);
__decorate([
    (0, common_1.Post)("orders/:orderId/reports"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.reports.upload"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)("file", uploadOptions)),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)("orderId", common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Body)()),
    __param(4, (0, common_1.UploadedFile)()),
    __param(5, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, care_dto_1.ReportUploadDto, Object, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "upload", null);
__decorate([
    (0, common_1.Post)("orders/:orderId/reports/:reportId/entered-in-error"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.reports.upload"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)("orderId", common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Param)("reportId", common_1.ParseUUIDPipe)),
    __param(4, (0, common_1.Body)()),
    __param(5, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, care_dto_1.ReasonDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "reportError", null);
__decorate([
    (0, common_1.Get)("history"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "clinical.read", "care.read"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Query)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, care_dto_1.HistoryDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "history", null);
__decorate([
    (0, common_1.Put)("allergies"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.write"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, care_dto_1.AllergyDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "allergies", null);
__decorate([
    (0, common_1.Post)("transcribe"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.ai", "care.write"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)("file", uploadOptions)),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.UploadedFile)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "transcribe", null);
__decorate([
    (0, common_1.Post)("medication-suggestions"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read", "care.ai", "care.write"),
    (0, common_1.Header)("Cache-Control", "no-store"),
    (0, throttler_1.Throttle)({ default: { limit: 6, ttl: 60000 } }),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, care_dto_1.SuggestDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "suggest", null);
__decorate([
    (0, common_1.Post)('summarize'),
    (0, require_permissions_decorator_1.RequirePermissions)('encounters.read', 'clinical.write', 'care.read', 'care.ai', 'care.write'),
    (0, common_1.Header)('Cache-Control', 'no-store'),
    (0, throttler_1.Throttle)({ default: { limit: 6, ttl: 60000 } }),
    __param(0, (0, common_1.Param)('organizationId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('encounterId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, care_dto_1.SummaryDto, Object]),
    __metadata("design:returntype", void 0)
], CareController.prototype, "summarize", null);
__decorate([
    (0, common_1.Get)("orders/:orderId/reports/:reportId"),
    (0, require_permissions_decorator_1.RequirePermissions)("encounters.read", "care.read"),
    __param(0, (0, common_1.Param)("organizationId", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)("encounterId", common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)("orderId", common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Param)("reportId", common_1.ParseUUIDPipe)),
    __param(4, (0, current_user_decorator_1.CurrentUser)()),
    __param(5, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], CareController.prototype, "download", null);
exports.CareController = CareController = __decorate([
    (0, common_1.Controller)("organizations/:organizationId/encounters/:encounterId/care"),
    (0, common_1.UseGuards)(organization_context_guard_1.OrganizationContextGuard),
    __metadata("design:paramtypes", [care_service_1.CareService,
        care_ai_service_1.CareAiService])
], CareController);
