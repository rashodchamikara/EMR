import { prisma } from './care-db';
async function main(){await prisma.$transaction(async tx=>{
 const codes=['encounters.read','clinical.read','clinical.write','care.read','care.write','care.reports.upload','care.ai'];
 for(const code of codes)await tx.permission.upsert({where:{code},create:{code,name:code},update:{}});
 for(const code of ['SYSTEM_ADMIN','ORG_ADMIN','DOCTOR']){
 const role=await tx.role.findUnique({where:{code}});if(!role)continue;
 for(const permissionCode of codes){const permission=await tx.permission.findUniqueOrThrow({where:{code:permissionCode}});await tx.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:permission.id}},create:{roleId:role.id,permissionId:permission.id},update:{}});}
 }
});console.log('Encounter editing permissions refreshed. Sign out and sign in. Clinical signing still requires a care-team practitioner.');}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
