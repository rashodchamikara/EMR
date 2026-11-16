import { prisma } from "./care-db";
async function main() {
  await prisma.$transaction(async (tx) => {
    for (const code of [
      "care.read",
      "care.write",
      "care.reports.upload",
      "care.ai",
    ])
      await tx.permission.upsert({
        where: { code },
        create: { code, name: code },
        update: {},
      });
    for (const code of ["SYSTEM_ADMIN", "ORG_ADMIN", "DOCTOR"]) {
      const role = await tx.role.findUnique({ where: { code } });
      if (!role) continue;
      for (const permissionCode of [
        "care.read",
        "care.write",
        "care.reports.upload",
        "care.ai",
      ]) {
        const permission = await tx.permission.findUniqueOrThrow({
          where: { code: permissionCode },
        });
        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permission.id,
            },
          },
          create: { roleId: role.id, permissionId: permission.id },
          update: {},
        });
      }
    }
  });
  console.log(
    "Care permissions seeded. Sign out/in. Writing/issuing/AI still require an active care-team practitioner, including for administrators.",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
