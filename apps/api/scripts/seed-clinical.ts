import { prisma } from './clinical-db';
async function main(){
  await prisma.$transaction(async tx=>{
    for(const code of ['clinical.read','clinical.write','clinical.sign','clinical.error'])await tx.permission.upsert({where:{code},create:{code,name:code},update:{}});
    for(const roleCode of ['SYSTEM_ADMIN','ORG_ADMIN','DOCTOR']){
      const role=await tx.role.findUnique({where:{code:roleCode}});
      if(!role){if(roleCode==='DOCTOR')continue;throw new Error(`Missing baseline role ${roleCode}.`);}
      const codes=['encounters.read','clinical.read','clinical.write','clinical.sign',...(roleCode==='DOCTOR'?[]:['clinical.error'])];
      for(const code of codes){
        const permission=await tx.permission.findUnique({where:{code}});
        if(!permission)throw new Error(`Missing ${code}; run Sprint 8 seed first.`);
        await tx.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:permission.id}},create:{roleId:role.id,permissionId:permission.id},update:{}});
      }
    }
  });
  console.log('Clinical permissions seeded. Sign out and in. Signing still requires an active practitioner on the encounter care team.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
