import { Type, Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsEnum, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EncounterStatus, EncounterType } from '../../../generated/prisma/client';
const trim=({value}:{value:unknown})=>typeof value==='string'?value.trim():value;
export class EncounterDetailsDto {
  @ApiProperty({enum:EncounterType}) @IsEnum(EncounterType) type!: EncounterType;
  @ApiProperty() @Transform(trim) @IsString() @MinLength(1) @MaxLength(500) reason!: string;
  @ApiPropertyOptional({nullable:true}) @IsOptional() @IsUUID() departmentId?: string|null;
  @ApiProperty({type:[String],description:'Supporting practitioner UUIDs, excluding lead; empty array permitted.'}) @IsArray() @ArrayUnique() @ArrayMaxSize(20) @IsUUID('all',{each:true}) participantIds!: string[];
}
export class CreateEncounterDto extends EncounterDetailsDto {
  @ApiProperty() @IsUUID() requestId!: string;
  @ApiPropertyOptional({nullable:true}) @IsOptional() @IsUUID() appointmentId?: string|null;
  @ApiPropertyOptional({description:'Required for walk-ins; omit for appointment-linked visits.'}) @ValidateIf((_,v)=>v!==undefined) @IsUUID() patientId?: string;
  @ApiPropertyOptional() @ValidateIf((_,v)=>v!==undefined) @IsUUID() facilityId?: string;
  @ApiPropertyOptional() @ValidateIf((_,v)=>v!==undefined) @IsUUID() practitionerId?: string;
}
export class UpdateEncounterDto extends EncounterDetailsDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
}
export class EncounterStatusDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({enum:EncounterStatus}) @IsEnum(EncounterStatus) status!: EncounterStatus;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) note?: string;
}
export class QueryEncountersDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() facilityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() patientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() appointmentId?: string;
  @ApiPropertyOptional({enum:EncounterStatus}) @IsOptional() @IsEnum(EncounterStatus) status?: EncounterStatus;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601({strict:true}) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601({strict:true}) @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/) to?: string;
  @ApiPropertyOptional({default:1}) @Type(()=>Number) @IsInt() @Min(1) @Max(100000) page=1;
  @ApiPropertyOptional({default:20}) @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit=20;
}
export class EncounterFacilityQueryDto {
  @ApiProperty() @IsUUID() facilityId!: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({default:1}) @Type(()=>Number) @IsInt() @Min(1) @Max(100000) page=1;
}
export class EncounterPatientQueryDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(100) search!: string;
  @ApiPropertyOptional({default:1}) @Type(()=>Number) @IsInt() @Min(1) @Max(100000) page=1;
}
