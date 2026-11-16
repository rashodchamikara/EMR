import { prisma } from './appointments-db';
async function main() {
  const rows = await prisma.$queryRaw<Array<{name: string}>>`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('appointments','appointment_events','appointment_number_sequences','patients','practitioners','staff_facility_assignments')`;
  const names = new Set(rows.map(r=>r.name));
  console.log('Connected to configured database. Tables found:', [...names].join(', '));
  for (const name of ['patients','practitioners','staff_facility_assignments']) if (!names.has(name)) throw new Error(`Missing prerequisite: ${name}. Finish prior sprints before deploying.`);
  const count = ['appointments','appointment_events','appointment_number_sequences'].filter(n=>names.has(n)).length;
  if (count === 0) console.log('New appointment tables absent: apply the supplied migration with migrate deploy.');
  else if (count === 3) console.log('All appointment tables exist. Check migrate status; do not blindly baseline or re-run SQL.');
  else throw new Error('Partial appointment schema detected. Stop and reconcile the failed migration before deploying.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
