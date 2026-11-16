import { prisma } from "./care-db";
const names = [
  "care_orders",
  "care_order_events",
  "care_reports",
  "care_allergy_profiles",
  "care_allergy_events",
];
async function main() {
  const tables = await prisma.$queryRaw<
    Array<{ TABLE_NAME: string }>
  >`SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()`;
  const present = new Set(tables.map((r) => r.TABLE_NAME));
  for (const name of [
    "encounters",
    "clinical_documents",
    "availability_calendars",
    "patients",
    "appointment_number_sequences",
    "_prisma_migrations",
  ])
    if (!present.has(name))
      throw new Error(
        `Missing baseline table ${name}; finish prior sprints first.`,
      );
  const failed = await prisma.$queryRaw<
    Array<{ migration_name: string }>
  >`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL`;
  if (failed.length)
    throw new Error(
      "Unresolved failed migration: " +
        failed.map((x) => x.migration_name).join(", "),
    );
  const applied = await prisma.$queryRaw<
    Array<{ migration_name: string }>
  >`SELECT migration_name FROM _prisma_migrations WHERE migration_name='20261112060000_encounter_workspace' AND finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const count = names.filter((n) => present.has(n)).length;
  const packet = await prisma.$queryRaw<
    Array<{ packet: bigint }>
  >`SELECT @@max_allowed_packet AS packet`;
  if (Number(packet[0].packet) < 32 * 1024 * 1024)
    throw new Error(
      "Set MySQL max_allowed_packet to at least 32 MiB and reconnect before accepting 8 MiB report uploads.",
    );
  if (count === 0 && applied.length === 0) {
    console.log(
      "READY_TO_MIGRATE: baseline tables present, no workspace tables. Review prisma migrate status before deployment.",
    );
    return;
  }
  if (count !== 5 || applied.length !== 1)
    throw new Error(
      "Partial/mismatched migration state. Stop; do not reset or resolve blindly.",
    );
  const columns = await prisma.$queryRaw<
    Array<{ COLUMN_NAME: string; DATA_TYPE: string }>
  >`SELECT COLUMN_NAME,DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='care_reports'`;
  if (
    !columns.some(
      (c) => c.COLUMN_NAME === "bytes" && c.DATA_TYPE === "mediumblob",
    )
  )
    throw new Error("Report bytes column mismatch.");
  console.log(
    "READY: five tables and migration record present; report storage and packet limit checked. This is not a complete schema drift audit.",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
