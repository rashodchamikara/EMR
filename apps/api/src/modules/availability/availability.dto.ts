import { Type, Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
export class CalendarIdentityDto {
  @IsUUID() facilityId!:string;
  @IsUUID() practitionerId!:string;
}
export class CalendarQueryDto extends CalendarIdentityDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!:string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!:string;
}
export class CalendarVersionDto extends CalendarIdentityDto {
  @IsInt() @Min(0) @Max(2147483646) expectedVersion!:number;
}
export class SaveAvailabilityDto extends CalendarVersionDto {
  @IsIn(['AVAILABLE','UNAVAILABLE']) kind!:'AVAILABLE'|'UNAVAILABLE';
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!:string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime!:string;
  // 24:00 means next local midnight. Supports full-day absence, without excluding the final minute.
  @Matches(/^(?:([01]\d|2[0-3]):[0-5]\d|24:00)$/) endTime!:string;
  @Transform(({value}:{value:unknown})=>typeof value==='string'?value.trim():value) @IsString() @MaxLength(200) note!:string;
}
export class AddAvailabilityDto extends SaveAvailabilityDto {
  @ValidateIf((_,v)=>v!==undefined) @Matches(/^\d{4}-\d{2}-\d{2}$/) repeatUntil?:string;
  @ValidateIf((_,v)=>v!==undefined) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(7) @ArrayUnique() @IsInt({each:true}) @Min(0,{each:true}) @Max(6,{each:true}) weekdays?:number[];
}
export class AvailabilityOptionsDto {
  @ValidateIf((_,v)=>v!==undefined) @IsUUID() facilityId?:string;
}
export class AvailableSlotsDto extends CalendarIdentityDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!:string;
  @Type(()=>Number) @IsInt() @Min(5) @Max(480) durationMinutes!:number;
  @ValidateIf((_,v)=>v!==undefined) @IsUUID() patientId?:string;
  @ValidateIf((_,v)=>v!==undefined) @IsUUID() roomId?:string;
  @ValidateIf((_,v)=>v!==undefined) @IsUUID() excludeAppointmentId?:string;
}
