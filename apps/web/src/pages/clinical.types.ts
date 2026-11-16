export type Diagnosis={description:string;system:'FREE_TEXT'|'ICD10';code:string;certainty:'PROVISIONAL'|'CONFIRMED'|'RULED_OUT';primary:boolean};
export type ClinicalContent={subjective:string;objective:string;assessment:string;plan:string;diagnoses:Diagnosis[]};
export type ClinicalSnapshot=ClinicalContent&{status:'DRAFT'|'SIGNED'|'AMENDED'|'ENTERED_IN_ERROR';signedAt:string|null;signedByName:string|null;signedByUserId:string|null};
export type ClinicalDocument=ClinicalSnapshot&{id:string;version:number;updatedAt:string;revisions:{id:string;version:number;action:string;actorName:string;reason:string|null;createdAt:string;snapshot:ClinicalSnapshot}[]};
export const blankClinical=():ClinicalContent=>({subjective:'',objective:'',assessment:'',plan:'',diagnoses:[]});
export const clinicalContent=(d:ClinicalContent):ClinicalContent=>({subjective:d.subjective,objective:d.objective,assessment:d.assessment,plan:d.plan,diagnoses:d.diagnoses.map(v=>({...v}))});
