import { prisma } from './appointments-db';
async function main() {
  await prisma.$transaction(async tx => {
    for (const roleCode of ['SYSTEM_ADMIN','ORG_ADMIN']) {
      const role = await tx.role.findUnique({where: {code: roleCode}});
      if (!role) throw new Error(`Missing ${roleCode}. Finish the existing baseline seed first.`);
      for (const action of ['read','create','update']) {
        const code = `appointments.${action}`;
        const permission = await tx.permission.upsert({where: {code}, create: {code, name: `${action} appointments`}, update: {name: `${action} appointments`}});
        await tx.rolePermission.upsert({where: {roleId_permissionId: {roleId: role.id, permissionId: permission.id}}, create: {roleId: role.id, permissionId: permission.id}, update: {}});
      }
    }
  });
  console.log('Appointment permissions added to SYSTEM_ADMIN and ORG_ADMIN. Sign out and sign in again. No users or passwords changed.');
}
main().catch(e=>{console.error(e); process.exitCode=1;}).finally(()=>prisma.$disconnect());
