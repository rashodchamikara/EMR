import { Transform, Type } from 'class-transformer';
import { Equals, ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested, IsString, IsBoolean, IsUUID, IsNumber, IsOptional, IsIn, IsInt, Min, Max, MinLength, MaxLength } from 'class-validator';
const trim = ({value}:{value:unknown}) => typeof value==='string'?value.trim():value;
export class OperationDto { @IsUUID() requestId!:string; }
export class ProductDto extends OperationDto {
 @IsBoolean() @Equals(true) verified!:boolean;
 @Transform(trim) @IsString() @MaxLength(150) manufacturer!:string;
 @Transform(trim) @IsString() @MaxLength(100) barcode!:string;
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(80) sku!:string;
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(200) name!:string;
 @Transform(trim) @IsString() @MaxLength(200) genericName!:string;
 @Transform(trim) @IsString() @MaxLength(200) brandName!:string;
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(100) strength!:string;
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(100) form!:string;
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(60) unit!:string;
 @IsIn(['MEDICINE','MEDICAL_DEVICE','CONSUMABLE','OTHER']) type!:string;
}
export class ReceiveDto extends OperationDto {
 @IsBoolean() @Equals(true) verified!:boolean;
 @IsUUID() productId!:string;
 @Transform(trim) @IsString() @MinLength(1) @MaxLength(100) lot!:string;
 @IsOptional() @IsString() @MaxLength(10) expiry?:string;
 @IsNumber({maxDecimalPlaces:3}) @Min(.001) @Max(100000) quantity!:number;
 @Transform(trim) @IsString() @MaxLength(200) supplier!:string;
}
export class ReorderDto extends OperationDto {
 @IsUUID() productId!:string;
 @IsNumber({maxDecimalPlaces:3}) @Min(0) @Max(100000) quantity!:number;
}
export class AdjustDto extends OperationDto {
 @IsUUID() batchId!:string;
 @IsNumber({maxDecimalPlaces:3}) @Min(0) @Max(100000) quantity!:number;
 @IsNumber({maxDecimalPlaces:3}) @Min(0) @Max(100000) expectedQuantity!:number;
 @Transform(trim) @IsString() @MinLength(5) @MaxLength(500) reason!:string;
}
export class BatchStatusDto extends OperationDto {
 @IsIn(["AVAILABLE","QUARANTINED","RECALLED","DISPOSED"]) expectedStatus!:string;
 @IsNumber({maxDecimalPlaces:3}) @Min(0) @Max(100000) expectedQuantity!:number;
 @IsUUID() batchId!:string;
 @IsIn(['AVAILABLE','QUARANTINED','RECALLED','DISPOSED']) status!:string;
 @Transform(trim) @IsString() @MinLength(5) @MaxLength(500) reason!:string;
}
export class AllocationDto {
 @IsUUID() batchId!:string;
 @IsNumber({maxDecimalPlaces:3}) @Min(.001) @Max(100000) quantity!:number;
}
export class DispenseDto extends OperationDto {
 @IsInt() @Min(0) expectedAllergyVersion!:number;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>AllocationDto) allocations!:AllocationDto[];
 @IsBoolean() reviewed!:boolean;
 @IsUUID() productId!:string;
 @IsInt() @Min(1) expectedVersion!:number;
 @IsNumber({maxDecimalPlaces:3}) @Min(.001) @Max(100000) quantity!:number;
 @IsNumber({maxDecimalPlaces:3}) @Min(0) @Max(100000) expectedIssued!:number;
}
export class CloseDto extends OperationDto {
 @IsInt() @Min(1) expectedVersion!:number;
 @IsNumber({maxDecimalPlaces:3}) @Min(0) @Max(100000) expectedIssued!:number;
 @Transform(trim) @IsString() @MinLength(5) @MaxLength(500) reason!:string;
}
export class SuggestNamesDto { @Transform(trim) @IsString() @MinLength(3) @MaxLength(100) query!:string; }
export class AvailabilityDto {
 @Transform(trim) @IsString() @MaxLength(200) name!:string;
 @Transform(trim) @IsString() @MaxLength(100) strength!:string;
 @Transform(trim) @IsString() @MaxLength(100) form!:string;
 @Transform(trim) @IsString() @MaxLength(60) quantityUnit!:string;
 @IsOptional() @IsUUID() pharmacyProductId?:string;
 @IsOptional() @IsNumber({maxDecimalPlaces:3}) @Min(.001) @Max(100000) quantity?:number;
}

export class ProductUpdateDto extends OperationDto {
 @IsBoolean() @Equals(true) verified!:boolean;
 @Transform(trim) @IsString() @MaxLength(150) manufacturer!:string;
 @Transform(trim) @IsString() @MaxLength(100) barcode!:string;
 @Transform(trim) @IsString() @MaxLength(200) genericName!:string;
 @Transform(trim) @IsString() @MaxLength(200) brandName!:string;
}
