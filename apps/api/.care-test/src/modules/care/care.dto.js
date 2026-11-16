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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SummaryDto = exports.SuggestDto = exports.HistoryDto = exports.AllergyDto = exports.AllergyEntryDto = exports.ReasonDto = exports.ReportUploadDto = exports.OrderActionDto = exports.OrderDto = exports.InvestigationDto = exports.MedicationDto = exports.VersionDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const trim = ({ value }) => typeof value === "string" ? value.trim() : value;
class VersionDto {
    expectedVersion;
}
exports.VersionDto = VersionDto;
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(2147483646),
    __metadata("design:type", Number)
], VersionDto.prototype, "expectedVersion", void 0);
class MedicationDto {
    name;
    strength;
    form;
    dose;
    route;
    frequency;
    duration;
    quantity;
    quantityUnit;
    instructions;
}
exports.MedicationDto = MedicationDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], MedicationDto.prototype, "name", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], MedicationDto.prototype, "strength", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], MedicationDto.prototype, "form", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], MedicationDto.prototype, "dose", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], MedicationDto.prototype, "route", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], MedicationDto.prototype, "frequency", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], MedicationDto.prototype, "duration", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)({ maxDecimalPlaces: 3 }),
    (0, class_validator_1.Min)(0.001),
    (0, class_validator_1.Max)(100000),
    __metadata("design:type", Number)
], MedicationDto.prototype, "quantity", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(60),
    __metadata("design:type", String)
], MedicationDto.prototype, "quantityUnit", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], MedicationDto.prototype, "instructions", void 0);
class InvestigationDto {
    name;
    indication;
    priority;
    instructions;
}
exports.InvestigationDto = InvestigationDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], InvestigationDto.prototype, "name", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], InvestigationDto.prototype, "indication", void 0);
__decorate([
    (0, class_validator_1.IsIn)(["ROUTINE", "URGENT"]),
    __metadata("design:type", String)
], InvestigationDto.prototype, "priority", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], InvestigationDto.prototype, "instructions", void 0);
class OrderDto extends VersionDto {
    requestId;
    kind;
    medication;
    investigation;
}
exports.OrderDto = OrderDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], OrderDto.prototype, "requestId", void 0);
__decorate([
    (0, class_validator_1.IsIn)(["MEDICATION", "LAB", "IMAGING", "OTHER"]),
    __metadata("design:type", String)
], OrderDto.prototype, "kind", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => MedicationDto),
    __metadata("design:type", MedicationDto)
], OrderDto.prototype, "medication", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => InvestigationDto),
    __metadata("design:type", InvestigationDto)
], OrderDto.prototype, "investigation", void 0);
class OrderActionDto extends VersionDto {
    action;
    reason;
    reviewed;
}
exports.OrderActionDto = OrderActionDto;
__decorate([
    (0, class_validator_1.IsIn)(["ISSUE", "CANCEL"]),
    __metadata("design:type", String)
], OrderActionDto.prototype, "action", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], OrderActionDto.prototype, "reason", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], OrderActionDto.prototype, "reviewed", void 0);
class ReportUploadDto extends VersionDto {
    requestId;
}
exports.ReportUploadDto = ReportUploadDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], ReportUploadDto.prototype, "requestId", void 0);
class ReasonDto extends VersionDto {
    reason;
}
exports.ReasonDto = ReasonDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(5),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], ReasonDto.prototype, "reason", void 0);
class AllergyEntryDto {
    substance;
    reaction;
    severity;
}
exports.AllergyEntryDto = AllergyEntryDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], AllergyEntryDto.prototype, "substance", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], AllergyEntryDto.prototype, "reaction", void 0);
__decorate([
    (0, class_validator_1.IsIn)(["UNKNOWN", "MILD", "MODERATE", "SEVERE"]),
    __metadata("design:type", String)
], AllergyEntryDto.prototype, "severity", void 0);
class AllergyDto extends VersionDto {
    status;
    entries;
    reason;
}
exports.AllergyDto = AllergyDto;
__decorate([
    (0, class_validator_1.IsIn)(["UNKNOWN", "NONE_KNOWN", "RECORDED"]),
    __metadata("design:type", String)
], AllergyDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => AllergyEntryDto),
    __metadata("design:type", Array)
], AllergyDto.prototype, "entries", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(5),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], AllergyDto.prototype, "reason", void 0);
class HistoryDto {
    page = 1;
}
exports.HistoryDto = HistoryDto;
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(100000),
    __metadata("design:type", Number)
], HistoryDto.prototype, "page", void 0);
class SuggestDto {
    query;
}
exports.SuggestDto = SuggestDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(3),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], SuggestDto.prototype, "query", void 0);
class SummaryDto {
    text;
}
exports.SummaryDto = SummaryDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(10000),
    __metadata("design:type", String)
], SummaryDto.prototype, "text", void 0);
