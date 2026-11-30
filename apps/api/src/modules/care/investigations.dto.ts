import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

const trim = ({value}: {value: unknown}) => typeof value === 'string' ? value.trim() : value;
export class InvestigationWorklistQueryDto {
  @IsOptional() @IsIn(['LAB', 'IMAGING', 'OTHER']) kind?: 'LAB' | 'IMAGING' | 'OTHER';
  @IsOptional() @IsIn(['ISSUED', 'DRAFT', 'CANCELLED']) status?: 'ISSUED' | 'DRAFT' | 'CANCELLED';
  @IsOptional() @IsUUID() facilityId?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit: number = 20;
}
