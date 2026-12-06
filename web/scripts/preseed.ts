/**
 * One-shot database seeder for container restarts.
 *
 * The sandbox wipes node_modules, the dataset and the SQLite file on reboot;
 * dev.sh restores the schema via db:push and the app self-seeds lazily via
 * ensureSeeded() on the first API call. This script does the same work ahead
 * of a deploy so the first request after a container restart finds a warm
 * database (81 channels, labeled anomalies, z-score baseline runs) instead
 * of paying the seed cost inside a health check.
 *
 * Usage: cd web && bun scripts/preseed.ts
 */
import { ensureSeeded } from "@/lib/seed";
import { db } from "@/lib/db";

ensureSeeded()
  .then(async () => {
    const [channels, anomalies, runs] = await Promise.all([
      db.channel.count(),
      db.anomaly.count(),
      db.run.count(),
    ]);
    console.log(
      `[preseed] complete — channels: ${channels}, anomalies: ${anomalies}, runs: ${runs}`,
    );
    await db.$disconnect();
    process.exit(0);
  })
  .catch((error) => {
    console.error("[preseed] failed:", error);
    process.exit(1);
  });
