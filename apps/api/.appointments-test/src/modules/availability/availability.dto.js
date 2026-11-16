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
exports.AvailableSlotsDto = exports.AvailabilityOptionsDto = exports.AddAvailabilityDto = exports.SaveAvailabilityDto = exports.CalendarVersionDto = exports.CalendarQueryDto = exports.CalendarIdentityDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
class CalendarIdentityDto {
    facilityId;
    practitionerId;
}
exports.CalendarIdentityDto = CalendarIdentityDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CalendarIdentityDto.prototype, "facilityId", void 0);
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CalendarIdentityDto.prototype, "practitionerId", void 0);
class CalendarQueryDto extends CalendarIdentityDto {
    from;
    to;
}
exports.CalendarQueryDto = CalendarQueryDto;
__decorate([
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], CalendarQueryDto.prototype, "from", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], CalendarQueryDto.prototype, "to", void 0);
class CalendarVersionDto extends CalendarIdentityDto {
    expectedVersion;
}
exports.CalendarVersionDto = CalendarVersionDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(2147483646),
    __metadata("design:type", Number)
], CalendarVersionDto.prototype, "expectedVersion", void 0);
class SaveAvailabilityDto extends CalendarVersionDto {
    kind;
    date;
    startTime;
    // 24:00 means next local midnight. Supports full-day absence, without excluding the final minute.
    endTime;
    note;
}
exports.SaveAvailabilityDto = SaveAvailabilityDto;
__decorate([
    (0, class_validator_1.IsIn)(['AVAILABLE', 'UNAVAILABLE']),
    __metadata("design:type", String)
], SaveAvailabilityDto.prototype, "kind", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], SaveAvailabilityDto.prototype, "date", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^([01]\d|2[0-3]):[0-5]\d$/),
    __metadata("design:type", String)
], SaveAvailabilityDto.prototype, "startTime", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^(?:([01]\d|2[0-3]):[0-5]\d|24:00)$/),
    __metadata("design:type", String)
], SaveAvailabilityDto.prototype, "endTime", void 0);
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim() : value),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], SaveAvailabilityDto.prototype, "note", void 0);
class AddAvailabilityDto extends SaveAvailabilityDto {
    repeatUntil;
    weekdays;
}
exports.AddAvailabilityDto = AddAvailabilityDto;
__decorate([
    (0, class_validator_1.ValidateIf)((_, v) => v !== undefined),
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], AddAvailabilityDto.prototype, "repeatUntil", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((_, v) => v !== undefined),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(7),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(0, { each: true }),
    (0, class_validator_1.Max)(6, { each: true }),
    __metadata("design:type", Array)
], AddAvailabilityDto.prototype, "weekdays", void 0);
class AvailabilityOptionsDto {
    facilityId;
}
exports.AvailabilityOptionsDto = AvailabilityOptionsDto;
__decorate([
    (0, class_validator_1.ValidateIf)((_, v) => v !== undefined),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AvailabilityOptionsDto.prototype, "facilityId", void 0);
class AvailableSlotsDto extends CalendarIdentityDto {
    date;
    durationMinutes;
    patientId;
    roomId;
    excludeAppointmentId;
}
exports.AvailableSlotsDto = AvailableSlotsDto;
__decorate([
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], AvailableSlotsDto.prototype, "date", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(5),
    (0, class_validator_1.Max)(480),
    __metadata("design:type", Number)
], AvailableSlotsDto.prototype, "durationMinutes", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((_, v) => v !== undefined),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AvailableSlotsDto.prototype, "patientId", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((_, v) => v !== undefined),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AvailableSlotsDto.prototype, "roomId", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((_, v) => v !== undefined),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AvailableSlotsDto.prototype, "excludeAppointmentId", void 0);
