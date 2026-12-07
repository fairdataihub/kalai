import {
  RENDER_VERSION,
  cdnUrl,
  db,
  nowSeconds,
  storageHeaders,
  storageUrl,
} from "./ogCache";

export type Entry = {
  key: string;
  params: Record<string, string>;
  createdAt: number;
  expiresAt: number;
  /** Commit the image was rendered with; null for rows from before it was recorded. */
  version: string | null;
  url: string;
  requests: number;
  hits: number;
  /** Time of the latest request; null when it has none. */
  lastAt: number | null;
};

export const SORTS = {
  requests: { label: "Most requested", order: "requests DESC, i.created_at DESC" },
  recent: { label: "Recently requested", order: "last_at IS NULL, last_at DESC, i.created_at DESC" },
  newest: { label: "Newest", order: "i.created_at DESC" },
  oldest: { label: "Oldest", order: "i.created_at ASC" },
} as const;

export type Sort = keyof typeof SORTS;

export const isSort = (value: unknown): value is Sort =>
  typeof value === "string" && Object.hasOwn(SORTS, value);

/** One page of cached images, with request counts, plus table-wide totals. */
export async function listEntries({
  sort = "requests",
  page = 1,
  pageSize = 25,
}: { sort?: Sort; page?: number; pageSize?: number } = {}) {
  const client = await db();

  const totals = await client.execute({
    sql: `SELECT COUNT(*) AS total,
                 COALESCE(SUM(version IS NULL OR version != ?), 0) AS old
          FROM og_images`,
    args: [RENDER_VERSION],
  });
  const total = Number(totals.rows[0].total);
  const oldCount = Number(totals.rows[0].old);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, Math.floor(page)), pageCount);

  const result = await client.execute({
    sql: `SELECT i.key, i.path, i.params, i.created_at, i.expires_at, i.version,
                 COALESCE(e.requests, 0) AS requests,
                 COALESCE(e.hits, 0) AS hits,
                 e.last_at
          FROM og_images i
          LEFT JOIN (
            SELECT key, COUNT(*) AS requests,
                   SUM(outcome = 'hit') AS hits,
                   MAX(ts) AS last_at
            FROM og_events WHERE key IS NOT NULL
            GROUP BY key
          ) e ON e.key = i.key
          ORDER BY ${SORTS[sort].order}
          LIMIT ? OFFSET ?`,
    args: [pageSize, (current - 1) * pageSize],
  });

  const entries: Entry[] = result.rows.map((row) => {
    let params: Record<string, string> = {};
    try {
      params = JSON.parse(String(row.params));
    } catch {}

    return {
      key: String(row.key),
      params,
      createdAt: Number(row.created_at),
      expiresAt: Number(row.expires_at),
      version: row.version === null ? null : String(row.version),
      url: `${cdnUrl(String(row.path))}?v=${row.created_at}`,
      requests: Number(row.requests),
      hits: Number(row.hits),
      lastAt: row.last_at === null ? null : Number(row.last_at),
    };
  });

  return {
    entries,
    total,
    oldCount,
    page: current,
    pageCount,
    pageSize,
    now: nowSeconds(),
  };
}

/** Deletes the DB rows (all of them when no keys are given) and their files. */
export async function deleteEntries(keys?: string[]) {
  if (keys && !keys.length) return 0;
  const where = keys ? `WHERE key IN (${keys.map(() => "?").join(", ")})` : "";
  return deleteWhere(where, keys ?? []);
}

/**
 * Deletes images rendered by any commit other than the deployed one. Their
 * cache keys include the old version, so they can never be served again.
 */
export async function deleteOldVersions() {
  return deleteWhere("WHERE version IS NULL OR version != ?", [RENDER_VERSION]);
}

async function deleteWhere(where: string, args: string[]) {
  const client = await db();

  const rows = await client.execute({
    sql: `SELECT path FROM og_images ${where}`,
    args,
  });
  await client.execute({ sql: `DELETE FROM og_images ${where}`, args });

  await Promise.all(
    rows.rows.map(async (r) => {
      const response = await fetch(storageUrl(String(r.path)), {
        method: "DELETE",
        headers: storageHeaders(),
      });
      if (!response.ok && response.status !== 404) {
        throw new Error(`Bunny Storage delete failed: ${response.status}`);
      }
    })
  );

  return rows.rows.length;
}
