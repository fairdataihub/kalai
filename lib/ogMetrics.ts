import { RENDER_VERSION, db, nowSeconds } from "./ogCache";

/**
 * One row per /api/generate request that went through the cache (production,
 * non-local). Written after the response is sent, so it never slows a request.
 *
 * outcome:
 *   hit   - served a redirect to the cached image
 *   miss  - rendered a new image (and tried to store it)
 *   error - rendering threw
 * error: which cache step failed, if any ("lookup" | "store"); the request
 *   itself still succeeds in that case.
 */
export type Outcome = "hit" | "miss" | "error";

export type GenerateEvent = {
  outcome: Outcome;
  key: string | null;
  app: string;
  org: string;
  lookupMs?: number;
  renderMs?: number;
  storeMs?: number;
  totalMs: number;
  bytes?: number;
  error?: "lookup" | "store" | null;
};

export async function recordEvent(e: GenerateEvent) {
  const round = (n?: number) => (n === undefined ? null : Math.round(n));
  await (
    await db()
  ).execute({
    sql: `INSERT INTO og_events
            (ts, outcome, key, app, org, lookup_ms, render_ms, store_ms, total_ms, bytes, error, version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      nowSeconds(),
      e.outcome,
      e.key,
      e.app,
      e.org,
      round(e.lookupMs),
      round(e.renderMs),
      round(e.storeMs),
      Math.round(e.totalMs),
      e.bytes ?? null,
      e.error ?? null,
      RENDER_VERSION,
    ],
  });
}

export type Summary = {
  label: string;
  requests: number;
  hits: number;
  misses: number;
  errors: number;
  lookupErrors: number;
  storeErrors: number;
  avgRenderMs: number | null;
  maxRenderMs: number | null;
  avgHitMs: number | null;
  avgMissMs: number | null;
  bytesRendered: number;
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function summarize(
  windows: { label: string; seconds: number }[]
) {
  const client = await db();
  const now = nowSeconds();

  const summaries: Summary[] = await Promise.all(
    windows.map(async ({ label, seconds }) => {
      const { rows } = await client.execute({
        sql: `SELECT
                COUNT(*)                                            AS requests,
                COALESCE(SUM(outcome = 'hit'), 0)                   AS hits,
                COALESCE(SUM(outcome = 'miss'), 0)                  AS misses,
                COALESCE(SUM(outcome = 'error'), 0)                 AS errors,
                COALESCE(SUM(error = 'lookup'), 0)                  AS lookup_errors,
                COALESCE(SUM(error = 'store'), 0)                   AS store_errors,
                AVG(render_ms)                                      AS avg_render,
                MAX(render_ms)                                      AS max_render,
                AVG(CASE WHEN outcome = 'hit' THEN total_ms END)    AS avg_hit,
                AVG(CASE WHEN outcome = 'miss' THEN total_ms END)   AS avg_miss,
                COALESCE(SUM(bytes), 0)                             AS bytes
              FROM og_events WHERE ts > ?`,
        args: [now - seconds],
      });
      const r = rows[0];
      return {
        label,
        requests: Number(r.requests),
        hits: Number(r.hits),
        misses: Number(r.misses),
        errors: Number(r.errors),
        lookupErrors: Number(r.lookup_errors),
        storeErrors: Number(r.store_errors),
        avgRenderMs: num(r.avg_render),
        maxRenderMs: num(r.max_render),
        avgHitMs: num(r.avg_hit),
        avgMissMs: num(r.avg_miss),
        bytesRendered: Number(r.bytes),
      };
    })
  );

  const longest = Math.max(...windows.map((w) => w.seconds));
  const apps = await client.execute({
    sql: `SELECT COALESCE(NULLIF(app, ''), '(none)') AS app,
                 COUNT(*) AS requests,
                 COALESCE(SUM(outcome = 'hit'), 0) AS hits
          FROM og_events WHERE ts > ?
          GROUP BY 1 ORDER BY requests DESC LIMIT 10`,
    args: [now - longest],
  });

  return {
    summaries,
    topApps: apps.rows.map((r) => ({
      app: String(r.app),
      requests: Number(r.requests),
      hits: Number(r.hits),
    })),
  };
}

/** Request and hit counts for every key that is still cached. */
export async function countsByKey() {
  const counts = new Map<
    string,
    { requests: number; hits: number; lastAt: number }
  >();
  const { rows } = await (
    await db()
  ).execute(
    `SELECT key, COUNT(*) AS requests,
            COALESCE(SUM(outcome = 'hit'), 0) AS hits,
            MAX(ts) AS last_at
     FROM og_events WHERE key IN (SELECT key FROM og_images)
     GROUP BY key`
  );
  for (const r of rows) {
    counts.set(String(r.key), {
      requests: Number(r.requests),
      hits: Number(r.hits),
      lastAt: Number(r.last_at),
    });
  }
  return counts;
}

/** Deletes events older than the given number of days. Returns rows removed. */
export async function pruneEvents(days: number) {
  const result = await (
    await db()
  ).execute({
    sql: "DELETE FROM og_events WHERE ts < ?",
    args: [nowSeconds() - days * 86400],
  });
  return result.rowsAffected;
}
