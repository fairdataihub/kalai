/**
 * Deletes files in Bunny Storage (under the og/ folder) that have no row in
 * the og_images table, or whose row has expired. Expired rows are removed too.
 *
 * Usage: pnpm purge-orphans
 *
 * Files changed in the last few minutes are skipped, since the app uploads the
 * file before inserting its row. Change the window with --grace-minutes=<n>.
 *
 * Also prunes og_events (request metrics) older than 90 days. Change the
 * retention with --metrics-days=<n>.
 */
import {
  STORAGE_FOLDER,
  bunnyConfigured,
  db,
  nowSeconds,
  storageHeaders,
  storageUrl,
} from "../lib/ogCache";
import { pruneEvents } from "../lib/ogMetrics";

type StorageObject = {
  ObjectName: string;
  IsDirectory: boolean;
  Length: number;
  LastChanged: string;
};

const args = process.argv.slice(2);
const graceArg = args.find((a) => a.startsWith("--grace-minutes="));
const graceMinutes = graceArg ? Number(graceArg.split("=")[1]) : 10;
const metricsArg = args.find((a) => a.startsWith("--metrics-days="));
const metricsDays = metricsArg ? Number(metricsArg.split("=")[1]) : 90;
const CONCURRENCY = 10;

if (!bunnyConfigured) {
  console.error("Bunny env vars are missing. Run with --env-file=.env.");
  process.exit(1);
}
if (!Number.isFinite(graceMinutes) || graceMinutes < 0) {
  console.error("--grace-minutes must be a non-negative number.");
  process.exit(1);
}
if (!Number.isFinite(metricsDays) || metricsDays <= 0) {
  console.error("--metrics-days must be a positive number.");
  process.exit(1);
}

async function listStorage(): Promise<StorageObject[]> {
  // Bunny lists a directory only when the URL ends with a slash.
  const response = await fetch(storageUrl(`${STORAGE_FOLDER}/`), {
    headers: { ...storageHeaders(), Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      `Bunny Storage list failed: ${response.status} ${await response.text()}`
    );
  }
  return response.json();
}

async function deleteFile(path: string) {
  const response = await fetch(storageUrl(path), {
    method: "DELETE",
    headers: storageHeaders(),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${response.status} ${await response.text()}`);
  }
}

async function main() {
  const client = await db();
  const now = nowSeconds();
  const [objects, rows] = await Promise.all([
    listStorage(),
    client.execute("SELECT path, expires_at FROM og_images"),
  ]);

  const live = new Set<string>();
  const expired = new Set<string>();
  for (const r of rows.rows) {
    (Number(r.expires_at) > now ? live : expired).add(String(r.path));
  }
  // LastChanged is UTC but has no timezone suffix.
  const cutoff = Date.now() - graceMinutes * 60 * 1000;
  const changedAt = (o: StorageObject) =>
    Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(o.LastChanged) ? o.LastChanged : `${o.LastChanged}Z`);

  const files = objects.filter((o) => !o.IsDirectory);
  const orphans = files.filter(
    (o) => !live.has(`${STORAGE_FOLDER}/${o.ObjectName}`)
  );
  const stored = new Set(files.map((o) => `${STORAGE_FOLDER}/${o.ObjectName}`));
  // Expired rows whose file is already gone can be dropped straight away.
  const fileless = [...expired].filter((p) => !stored.has(p));
  const recent = orphans.filter((o) => changedAt(o) > cutoff);
  const toDelete = orphans.filter((o) => changedAt(o) <= cutoff);
  const bytes = toDelete.reduce((sum, o) => sum + o.Length, 0);

  console.log(`Storage files:   ${files.length}`);
  console.log(`Database rows:   ${live.size} live, ${expired.size} expired`);
  console.log(
    `Purgeable files: ${orphans.length} (no row or expired row)`
  );
  if (recent.length) {
    console.log(
      `Skipped (changed in the last ${graceMinutes} min): ${recent.length}`
    );
  }
  console.log(
    `To delete:       ${toDelete.length} (${(bytes / 1024 / 1024).toFixed(2)} MB)`
  );
  if (fileless.length) {
    console.log(`Expired rows with no file: ${fileless.length}`);
  }

  const pruned = await pruneEvents(metricsDays);
  console.log(`Pruned ${pruned} metric event(s) older than ${metricsDays} days.`);

  if (!toDelete.length && !fileless.length) return;

  // Only drops the row if it is still expired, so a row refreshed meanwhile
  // is left alone.
  const dropExpiredRow = (path: string) =>
    client.execute({
      sql: "DELETE FROM og_images WHERE path = ? AND expires_at <= ?",
      args: [path, nowSeconds()],
    });

  let deleted = 0;
  const failures: string[] = [];
  const queue = [...toDelete];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let o = queue.shift(); o; o = queue.shift()) {
        const path = `${STORAGE_FOLDER}/${o.ObjectName}`;
        try {
          await deleteFile(path);
          if (expired.has(path)) await dropExpiredRow(path);
          deleted++;
        } catch (error) {
          failures.push(`${path}: ${(error as Error).message}`);
        }
      }
    })
  );

  for (const path of fileless) {
    try {
      await dropExpiredRow(path);
    } catch (error) {
      failures.push(`row ${path}: ${(error as Error).message}`);
    }
  }

  console.log(`Deleted ${deleted} file(s) and cleaned ${fileless.length} file-less expired row(s).`);
  if (failures.length) {
    console.error(`Failed to delete ${failures.length} file(s):`);
    for (const f of failures) console.error(`  ${f}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
