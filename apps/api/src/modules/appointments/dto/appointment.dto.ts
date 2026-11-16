import { Type, Transform } from 'class-transformer';
import { IsEnum, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentStatus, AppointmentType } from '../../../generated/prisma/client';
const trim = ({value}: {value: unknown}) => typeof value === 'string' ? value.trim() : value;
export class SaveAppointmentDto {
  @ApiProperty() @IsUUID() facilityId!: string;
  @ApiProperty() @IsUUID() patientId!: string;
  @ApiProperty() @IsUUID() practitionerId!: string;
  @ApiPropertyOptional({nullable: true}) @IsOptional() @IsUUID() roomId?: string | null;
  @ApiProperty({example: '2026-10-20T09:00:00+05:30'}) @IsISO8601({strict: true}) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) startsAt!: string;
  @ApiProperty({minimum: 5, maximum: 480}) @IsInt() @Min(5) @Max(480) durationMinutes!: number;
  @ApiProperty({enum: AppointmentType}) @IsEnum(AppointmentType) type!: AppointmentType;
  @ApiPropertyOptional({nullable: true}) @IsOptional() @Transform(trim) @IsString() @MaxLength(500) reason?: string | null;
}
export class CreateAppointmentDto extends SaveAppointmentDto {
  @ApiProperty({description: 'New UUID for each booking; reuse it when retrying the identical request.'}) @IsUUID() requestId!: string;
}
export class UpdateAppointmentDto extends SaveAppointmentDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
}
export class AppointmentStatusDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({enum: AppointmentStatus}) @IsEnum(AppointmentStatus) status!: AppointmentStatus;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) note?: string;
}
export class AppointmentQueryDto {
  @ApiProperty() @IsISO8601({strict: true}) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) from!: string;
  @ApiProperty() @IsISO8601({strict: true}) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) to!: string;
  @ApiPropertyOptional() @ValidateIf((_,v)=>v!==undefined) @IsUUID() facilityId?: string;
  @ApiPropertyOptional() @ValidateIf((_,v)=>v!==undefined) @IsUUID() practitionerId?: string;
  @ApiPropertyOptional({enum: AppointmentStatus}) @ValidateIf((_,v)=>v!==undefined) @IsEnum(AppointmentStatus) status?: AppointmentStatus;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({default: 1}) @Type(()=>Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @ApiPropertyOptional({default: 20}) @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit = 20;
}
export class FacilityQueryDto {
  @ApiProperty() @IsUUID() facilityId!: string;
}
export class PatientLookupDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(100) search!: string;
  @ApiPropertyOptional({default: 1}) @Type(()=>Number) @IsInt() @Min(1) @Max(100000) page = 1;
}
