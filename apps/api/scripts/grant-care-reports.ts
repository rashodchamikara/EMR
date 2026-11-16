import { prisma } from "./care-db";
// Explicit role selection only. Grants no clinical-note access and creates no account.
async function main() {
  const code = process.argv[2];
  if (!code)
    throw new Error(
      "Usage: npx tsx scripts/grant-care-reports.ts EXISTING_ROLE_CODE",
    );
  await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { code } });
    if (!role) throw new Error("Existing role not found.");
    for (const code of [
      "encounters.read",
      "care.read",
      "care.reports.upload",
    ]) {
      const permission = await tx.permission.findUniqueOrThrow({
        where: { code },
      });
      await tx.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: permission.id },
        },
        create: { roleId: role.id, permissionId: permission.id },
        update: {},
      });
    }
  });
  console.log(
    "Report permissions granted to " +
      code +
      ". Assign staff to the facility and sign out/in. care.read exposes organization-wide orders/reports; use a dedicated trusted role.",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
