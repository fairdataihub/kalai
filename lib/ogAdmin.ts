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
};

export async function listEntries() {
  const result = await (await db()).execute(
    "SELECT key, path, params, created_at, expires_at, version FROM og_images ORDER BY created_at DESC"
  );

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
    };
  });

  return { entries, now: nowSeconds() };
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
