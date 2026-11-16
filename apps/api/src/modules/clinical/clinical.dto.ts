import { Type, Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
const trim = ({value}:{value:unknown}) => typeof value === 'string' ? value.trim() : value;
export class DiagnosisDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(200) description!: string;
  @Transform(trim) @IsString() @MaxLength(40) code!: string;
  @IsIn(['FREE_TEXT','ICD10']) system!: 'FREE_TEXT'|'ICD10';
  @IsIn(['PROVISIONAL','CONFIRMED','RULED_OUT']) certainty!: 'PROVISIONAL'|'CONFIRMED'|'RULED_OUT';
  @IsBoolean() primary!: boolean;
}
export class ClinicalVersionDto {
  @IsInt() @Min(0) @Max(2147483646) expectedVersion!: number;
}
export class ClinicalContentDto extends ClinicalVersionDto {
  @Transform(trim) @IsString() @MaxLength(10000) subjective!: string;
  @Transform(trim) @IsString() @MaxLength(10000) objective!: string;
  @Transform(trim) @IsString() @MaxLength(10000) assessment!: string;
  @Transform(trim) @IsString() @MaxLength(10000) plan!: string;
  @IsArray() @ArrayMaxSize(30) @ValidateNested({each:true}) @Type(()=>DiagnosisDto) diagnoses!: DiagnosisDto[];
}
export class ClinicalReasonDto extends ClinicalVersionDto {
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}
export class ClinicalAmendmentDto extends ClinicalContentDto {
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}
