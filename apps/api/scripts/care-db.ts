import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
for (const key of ["DB_HOST", "DB_PORT", "DB_USER", "DB_NAME"])
  if (!process.env[key]) throw new Error(`${key} is required.`);
export const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 2,
    connectTimeout: 5000,
    acquireTimeout: 10000,
    allowPublicKeyRetrieval: true,
  }),
});
