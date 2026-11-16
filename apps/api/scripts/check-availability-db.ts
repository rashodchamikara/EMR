import { prisma } from './availability-db';
async function main(){
  const rows=await prisma.$queryRaw<Array<{name:string}>>`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()`;
  const tables=new Set(rows.map(r=>r.name));
  for(const name of ['appointments','appointment_number_sequences','practitioners','staff_facility_assignments','clinical_documents','clinical_revisions','_prisma_migrations'])if(!tables.has(name))throw new Error(`PREREQUISITE_MISSING: ${name}. This package is based on Sprint 9; finish its deployment first.`);
  const migrations=await prisma.$queryRaw<Array<{migration_name:string;finished_at:Date|null;rolled_back_at:Date|null}>>`SELECT migration_name,finished_at,rolled_back_at FROM _prisma_migrations`;
  if(migrations.some(m=>!m.finished_at&&!m.rolled_back_at))throw new Error('FAILED_MIGRATION: stop and reconcile existing migration first.');
  const applied=migrations.some(m=>m.migration_name==='20261027060000_practitioner_availability'&&m.finished_at&&!m.rolled_back_at);
  const count=['availability_calendars','availability_entries','availability_events'].filter(t=>tables.has(t)).length;
  if(count===0&&!applied){console.log('READY_TO_MIGRATE: no availability tables yet. Review migrate status, then deploy. New bookings will require published sessions.');return;}
  if(count!==3||!applied)throw new Error(`SCHEMA_HISTORY_MISMATCH: ${count}/3 tables; applied=${applied}. Stop; do not reset or mark applied blindly.`);
  await prisma.availabilityCalendar.findFirst({select:{id:true,organizationId:true,practitionerId:true,facilityId:true,version:true}});
  await prisma.availabilityEntry.findFirst({select:{id:true,calendarId:true,kind:true,startsAt:true,endsAt:true,note:true,createdAt:true,updatedAt:true,deletedAt:true}});
  await prisma.availabilityEvent.findFirst({select:{id:true,calendarId:true,version:true,actorUserId:true,actorName:true,action:true,snapshot:true,createdAt:true}});
  console.log('AVAILABILITY_SCHEMA_READY: tables/columns and migration entry present. Seed permissions and publish schedules. Existing appointments have not been changed.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
