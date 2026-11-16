import { prisma } from './encounters-db';
async function main(){
  const rows=await prisma.$queryRaw<Array<{name:string}>>`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('appointments','appointment_events','appointment_number_sequences','encounters','encounter_events','encounter_participants','encounter_number_sequences')`;
  const names=new Set(rows.map(r=>r.name));console.log('Found tables:',[...names].join(', '));
  for(const name of ['appointments','appointment_events','appointment_number_sequences'])if(!names.has(name))throw new Error(`Missing Sprint 7 prerequisite ${name}.`);
  const count=['encounters','encounter_events','encounter_participants','encounter_number_sequences'].filter(n=>names.has(n)).length;
  if(count===0)console.log('Encounter tables absent. Review migrate status, then deploy supplied migration.');
  else if(count===4)console.log('Encounter tables present. Confirm migration history; do not blindly baseline or reapply SQL.');
  else throw new Error('Partial encounter schema. Stop and reconcile migration state before proceeding.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
