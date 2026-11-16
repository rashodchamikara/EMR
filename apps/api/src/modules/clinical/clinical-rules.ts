import { BadRequestException, ConflictException } from '@nestjs/common';
import type { ClinicalContentDto } from './clinical.dto';
export function validateClinicalContent(dto:ClinicalContentDto, signing=false) {
  const primary=dto.diagnoses.filter(d=>d.primary);
  if(primary.length>1)throw new BadRequestException('Only one primary diagnosis is allowed.');
  if(primary.some(d=>d.certainty==='RULED_OUT'))throw new BadRequestException('A ruled-out diagnosis cannot be primary.');
  const keys=new Set<string>();
  for(const d of dto.diagnoses){
    if(d.system==='ICD10'&&!d.code.trim())throw new BadRequestException('Enter a code for ICD10 diagnoses.');
    if(d.system==='FREE_TEXT'&&d.code.trim())throw new BadRequestException('Free-text diagnoses must have an empty code.');
    const key=d.system==='ICD10'?`code:${d.code.trim().toUpperCase()}`:`text:${d.description.trim().toLowerCase()}`;
    if(keys.has(key))throw new BadRequestException('Duplicate diagnosis.');keys.add(key);
  }
  if(signing&&(!dto.assessment.trim()||!dto.plan.trim()))throw new BadRequestException('Assessment and plan are required before signing.');
  if(signing&&dto.diagnoses.some(d=>d.certainty!=='RULED_OUT')&&primary.length!==1)throw new BadRequestException('Select one primary diagnosis before signing.');
}
export function assertClinicalAction(status:string|undefined, action:'SAVE'|'SIGN'|'AMEND'|'ERROR', version:number, expected:number){
  if(version!==expected)throw new ConflictException('Clinical record changed. Your draft is preserved; reload the record before retrying.');
  if(action==='SAVE'&&status&&status!=='DRAFT')throw new ConflictException('Signed notes cannot be edited. Use an amendment.');
  if(action==='SIGN'&&status!=='DRAFT')throw new ConflictException('Only a saved draft can be signed.');
  if(action==='AMEND'&&!['SIGNED','AMENDED'].includes(status??''))throw new ConflictException('Only a signed record can be amended.');
  if(action==='ERROR'&&(!status||status==='ENTERED_IN_ERROR'))throw new ConflictException('This record cannot be marked in error.');
}
