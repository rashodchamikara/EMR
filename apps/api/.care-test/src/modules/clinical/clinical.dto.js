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
exports.ClinicalAmendmentDto = exports.ClinicalReasonDto = exports.ClinicalContentDto = exports.ClinicalVersionDto = exports.DiagnosisDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const trim = ({ value }) => typeof value === 'string' ? value.trim() : value;
class DiagnosisDto {
    description;
    code;
    system;
    certainty;
    primary;
}
exports.DiagnosisDto = DiagnosisDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], DiagnosisDto.prototype, "description", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    __metadata("design:type", String)
], DiagnosisDto.prototype, "code", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['FREE_TEXT', 'ICD10']),
    __metadata("design:type", String)
], DiagnosisDto.prototype, "system", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['PROVISIONAL', 'CONFIRMED', 'RULED_OUT']),
    __metadata("design:type", String)
], DiagnosisDto.prototype, "certainty", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], DiagnosisDto.prototype, "primary", void 0);
class ClinicalVersionDto {
    expectedVersion;
}
exports.ClinicalVersionDto = ClinicalVersionDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(2147483646),
    __metadata("design:type", Number)
], ClinicalVersionDto.prototype, "expectedVersion", void 0);
class ClinicalContentDto extends ClinicalVersionDto {
    subjective;
    objective;
    assessment;
    plan;
    diagnoses;
}
exports.ClinicalContentDto = ClinicalContentDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(10000),
    __metadata("design:type", String)
], ClinicalContentDto.prototype, "subjective", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(10000),
    __metadata("design:type", String)
], ClinicalContentDto.prototype, "objective", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(10000),
    __metadata("design:type", String)
], ClinicalContentDto.prototype, "assessment", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(10000),
    __metadata("design:type", String)
], ClinicalContentDto.prototype, "plan", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(30),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => DiagnosisDto),
    __metadata("design:type", Array)
], ClinicalContentDto.prototype, "diagnoses", void 0);
class ClinicalReasonDto extends ClinicalVersionDto {
    reason;
}
exports.ClinicalReasonDto = ClinicalReasonDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(5),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], ClinicalReasonDto.prototype, "reason", void 0);
class ClinicalAmendmentDto extends ClinicalContentDto {
    reason;
}
exports.ClinicalAmendmentDto = ClinicalAmendmentDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(5),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], ClinicalAmendmentDto.prototype, "reason", void 0);
