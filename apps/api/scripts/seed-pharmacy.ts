import { prisma } from './care-db';
async function main(){await prisma.$transaction(async tx=>{
 const p=await tx.permission.upsert({where:{code:'pharmacy.manage'},create:{code:'pharmacy.manage',name:'Manage pharmacy'},update:{name:'Manage pharmacy'}});
 for(const code of ['SYSTEM_ADMIN','PHARMACIST']){
  const role=await tx.role.findUniqueOrThrow({where:{code}});
  await tx.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:p.id}},create:{roleId:role.id,permissionId:p.id},update:{}});
 }
});console.log('Pharmacy permission assigned. Sign out and back in.');}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
