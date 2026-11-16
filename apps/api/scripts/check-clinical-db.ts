import { prisma } from './clinical-db';
async function main(){
  const rows=await prisma.$queryRaw<Array<{name:string}>>`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()`;
  const tables=new Set(rows.map(r=>r.name));
  const required=['patients','appointments','appointment_number_sequences','encounters','encounter_participants','encounter_events','encounter_number_sequences'];
  const missing=required.filter(t=>!tables.has(t));
  if(missing.length)throw new Error(`PREREQUISITE_MISSING: ${missing.join(', ')}. Complete Sprint 8 first; see DEPLOY-WINDOWS.md.`);
  if(!tables.has('_prisma_migrations'))throw new Error('Migration history missing. Stop and reconcile the database history.');
  const migrations=await prisma.$queryRaw<Array<{migration_name:string;finished_at:Date|null;rolled_back_at:Date|null}>>`SELECT migration_name,finished_at,rolled_back_at FROM _prisma_migrations`;
  if(migrations.some(m=>!m.finished_at&&!m.rolled_back_at))throw new Error('FAILED_MIGRATION: reconcile existing failed migration before continuing.');
  const applied=migrations.some(m=>m.migration_name==='20261019060000_clinical_documentation'&&m.finished_at&&!m.rolled_back_at);
  const count=['clinical_documents','clinical_revisions'].filter(t=>tables.has(t)).length;
  if(count===0&&!applied){console.log('READY_TO_MIGRATE: encounter prerequisites exist; both clinical tables absent. Review migrate status then deploy.');return;}
  if(count===2&&applied){
    await prisma.clinicalDocument.findFirst({select:{id:true,encounterId:true,status:true,version:true,subjective:true,objective:true,assessment:true,plan:true,diagnoses:true,signedAt:true,signedByUserId:true,signedByName:true,createdAt:true,updatedAt:true}});
    await prisma.clinicalRevision.findFirst({select:{id:true,documentId:true,version:true,action:true,actorUserId:true,actorName:true,reason:true,snapshot:true,createdAt:true}});
    console.log('CLINICAL_SCHEMA_READY: tables, columns and migration entry present. Run permission seed.');return;
  }
  throw new Error(`SCHEMA_HISTORY_MISMATCH: ${count}/2 tables; migration applied=${applied}. Stop; do not reset, rerun creation SQL, or mark applied blindly.`);
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
