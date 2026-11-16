import { prisma } from './availability-db';
async function main(){
  await prisma.$transaction(async tx=>{
    for(const code of ['availability.read','availability.manage','availability.self'])await tx.permission.upsert({where:{code},create:{code,name:code},update:{}});
    for(const [roleCode,codes] of Object.entries({SYSTEM_ADMIN:['availability.read','availability.manage'],ORG_ADMIN:['availability.read','availability.manage'],DOCTOR:['availability.read','availability.self']})){
      const role=await tx.role.findUnique({where:{code:roleCode}});
      if(!role){if(roleCode==='DOCTOR')continue;throw new Error(`Missing baseline role ${roleCode}.`);}
      for(const code of codes){const permission=await tx.permission.findUniqueOrThrow({where:{code}});await tx.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:permission.id}},create:{roleId:role.id,permissionId:permission.id},update:{}});}
    }
  });
  console.log('Availability permissions seeded. Sign out/in. Publish each practitioner/facility schedule before making new bookings.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
