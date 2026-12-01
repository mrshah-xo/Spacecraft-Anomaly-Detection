import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

/**
 * SQLite URL guard.
 *
 * DATABASE_URL must be an absolute file: URL to the SQLite database. A real
 * environment variable overrides any .env file, so sandboxes or shells that
 * export a stale DATABASE_URL would make the client open a SQLite file that
 * does not exist -- surfacing only as Prisma "Error code 14: Unable to open
 * the database file". If the configured file is missing but the canonical
 * <web>/db/custom.db exists, prefer the canonical file and say so loudly.
 */
function resolveSqliteUrl(): string | undefined {
  const configured = process.env.DATABASE_URL;
  const canonical = "file:" + resolve(process.cwd(), "db", "custom.db");

  if (
    configured?.startsWith("file:") &&
    !existsSync(configured.slice("file:".length)) &&
    existsSync(canonical.slice("file:".length))
  ) {
    console.warn(
      `[db] DATABASE_URL (${configured}) points at a missing SQLite file; ` +
        `using ${canonical} instead. Fix the DATABASE_URL environment ` +
        `variable or run \`bun run db:push\`.`
    );
    return canonical;
  }

  // Normal path: let Prisma resolve env("DATABASE_URL") from the schema.
  return undefined;
}

const datasourceUrl = resolveSqliteUrl();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["query"],
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
