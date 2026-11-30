import { Type, Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
export class MeasurementDto {
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(120) name!: string;
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(80) value!: string;
 @Transform(trim) @IsString() @MaxLength(40) unit!: string;
 @Transform(trim) @IsString() @MaxLength(80) referenceRange!: string;
 @IsIn(['NORMAL','LOW','HIGH','CRITICAL','UNKNOWN']) flag!: 'NORMAL'|'LOW'|'HIGH'|'CRITICAL'|'UNKNOWN';
}
export class SaveResultDto {
 @IsInt() @Min(0) @Max(2147483646) expectedVersion!: number;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @ValidateNested({each:true}) @Type(() => MeasurementDto) measurements!: MeasurementDto[];
 @Transform(trim) @IsString() @MaxLength(4000) interpretation!: string;
 @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) correctionReason?: string;
}
export class ResultActionDto {
 @IsInt() @Min(1) @Max(2147483646) expectedVersion!: number;
 @IsIn(['FINALIZE','REVIEW','REOPEN']) action!: 'FINALIZE'|'REVIEW'|'REOPEN';
 @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) note?: string;
}
