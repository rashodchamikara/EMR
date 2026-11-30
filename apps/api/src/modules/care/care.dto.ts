import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;
export class VersionDto {
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedVersion!: number;
}
export class MedicationDto {
  @IsOptional() @IsUUID() pharmacyProductId?: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @Transform(trim) @IsString() @MaxLength(100) strength!: string;
  @Transform(trim) @IsString() @MaxLength(100) form!: string;
  @Transform(trim) @IsString() @MaxLength(100) dose!: string;
  @Transform(trim) @IsString() @MaxLength(100) route!: string;
  @Transform(trim) @IsString() @MaxLength(100) frequency!: string;
  @Transform(trim) @IsString() @MaxLength(100) duration!: string;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100000)
  quantity?: number;
  @Transform(trim) @IsString() @MaxLength(60) quantityUnit!: string;
  @Transform(trim) @IsString() @MaxLength(1000) instructions!: string;
}
export class InvestigationDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @Transform(trim) @IsString() @MaxLength(500) indication!: string;
  @IsIn(["ROUTINE", "URGENT"]) priority!: "ROUTINE" | "URGENT";
  @Transform(trim) @IsString() @MaxLength(1000) instructions!: string;
}
export class OrderDto extends VersionDto {
  @IsUUID() requestId!: string;
  @IsIn(["MEDICATION", "LAB", "IMAGING", "OTHER"]) kind!: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => MedicationDto)
  medication?: MedicationDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => InvestigationDto)
  investigation?: InvestigationDto;
}
export class OrderActionDto extends VersionDto {
  @IsIn(["ISSUE", "CANCEL"]) action!: "ISSUE" | "CANCEL";
  @Transform(trim) @IsString() @MaxLength(500) reason!: string;
  @IsBoolean() reviewed!: boolean;
}
export class ReportUploadDto extends VersionDto {
  @IsUUID() requestId!: string;
}
export class ReasonDto extends VersionDto {
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}
export class AllergyEntryDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(200) substance!: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(500) reaction!: string;
  @IsIn(["UNKNOWN", "MILD", "MODERATE", "SEVERE"]) severity!: string;
}
export class AllergyDto extends VersionDto {
  @IsIn(["UNKNOWN", "NONE_KNOWN", "RECORDED"]) status!: string;
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AllergyEntryDto)
  entries!: AllergyEntryDto[];
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}
export class HistoryDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) page: number = 1;
}
export class SuggestDto {
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(100) query!: string;
}

export class SummaryDto { @Transform(trim) @IsString() @MinLength(1) @MaxLength(10000) text!:string; }
