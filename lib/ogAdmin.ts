import { cdnUrl, db, nowSeconds, storageHeaders, storageUrl } from "./ogCache";

export type Entry = {
  key: string;
  params: Record<string, string>;
  createdAt: number;
  expiresAt: number;
  url: string;
};

export async function listEntries() {
  const result = await (await db()).execute(
    "SELECT key, path, params, created_at, expires_at FROM og_images ORDER BY created_at DESC"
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
      url: `${cdnUrl(String(row.path))}?v=${row.created_at}`,
    };
  });

  return { entries, now: nowSeconds() };
}

/** Deletes the DB rows (all of them when no keys are given) and their files. */
export async function deleteEntries(keys?: string[]) {
  const client = await db();
  const where = keys ? `WHERE key IN (${keys.map(() => "?").join(", ")})` : "";
  const args = keys ?? [];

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
}
