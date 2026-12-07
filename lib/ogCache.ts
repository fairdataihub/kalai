import { createClient, type Client } from "@libsql/client/web";

export const CACHE_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

// The git commit at build time (next.config.js). Recorded with each image for
// reference only: deploys do not invalidate the cache.
export const RENDER_VERSION = process.env.RENDER_VERSION || "dev";

// Part of every cache key. Bump it only when a change to the rendering should
// replace every cached image; the old ones are then never served again and
// expire on their own.
export const CACHE_KEY_VERSION = "1";

export const STORAGE_FOLDER = "og";

const {
  BUNNY_DATABASE_URL,
  BUNNY_DATABASE_FULL_ACCESS_TOKEN,
  BUNNY_STORAGE_ENDPOINT,
  BUNNY_STORAGE_KEY,
  BUNNY_CDN_URL,
} = process.env;

export const bunnyConfigured = Boolean(
  BUNNY_DATABASE_URL &&
    BUNNY_DATABASE_FULL_ACCESS_TOKEN &&
    BUNNY_STORAGE_ENDPOINT &&
    BUNNY_STORAGE_KEY &&
    BUNNY_CDN_URL
);

export const cacheEnabled =
  process.env.NODE_ENV === "production" && bunnyConfigured;

export const storageUrl = (path: string) =>
  `${BUNNY_STORAGE_ENDPOINT!.replace(/\/+$/, "")}/${path}`;

export const cdnUrl = (path: string) =>
  `${BUNNY_CDN_URL!.replace(/\/+$/, "")}/${path}`;

export const storageHeaders = () => ({ AccessKey: BUNNY_STORAGE_KEY! });

let client: Client | null = null;
let schemaReady: Promise<unknown> | null = null;

export async function db(): Promise<Client> {
  if (!client) {
    client = createClient({
      url: BUNNY_DATABASE_URL!,
      authToken: BUNNY_DATABASE_FULL_ACCESS_TOKEN,
    });
  }

  if (!schemaReady) {
    schemaReady = migrate(client).catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;

  return client;
}

async function migrate(client: Client) {
  await client.execute(
    `CREATE TABLE IF NOT EXISTS og_images (
      key        TEXT PRIMARY KEY,
      path       TEXT    NOT NULL,
      params     TEXT    NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      version    TEXT
    )`
  );

  const columns = await client.execute("PRAGMA table_info(og_images)");
  if (!columns.rows.some((c) => c.name === "version")) {
    await client.execute("ALTER TABLE og_images ADD COLUMN version TEXT");
  }

  // One row per /api/generate request; see lib/ogMetrics.ts.
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS og_events (
        id        INTEGER PRIMARY KEY AUTOINCREMENT,
        ts        INTEGER NOT NULL,
        outcome   TEXT    NOT NULL,
        key       TEXT,
        app       TEXT,
        org       TEXT,
        lookup_ms INTEGER,
        render_ms INTEGER,
        store_ms  INTEGER,
        total_ms  INTEGER NOT NULL,
        bytes     INTEGER,
        error     TEXT,
        version   TEXT
      )`,
      "CREATE INDEX IF NOT EXISTS og_events_ts ON og_events (ts)",
      "CREATE INDEX IF NOT EXISTS og_events_key ON og_events (key)",
    ],
    "write"
  );
}

export async function cacheKey(params: Record<string, string>) {
  const canonical = JSON.stringify(
    [CACHE_KEY_VERSION, ...Object.keys(params).sort().map((k) => [k, params[k]])]
  );
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const nowSeconds = () => Math.floor(Date.now() / 1000);

export async function findCached(
  key: string
): Promise<{ url: string; ttl: number } | null> {
  const result = await (
    await db()
  ).execute({
    sql: "SELECT path, created_at, expires_at FROM og_images WHERE key = ? AND expires_at > ?",
    args: [key, nowSeconds()],
  });

  const row = result.rows[0];
  if (!row) return null;

  return {
    // File names are reused, so version the URL to bypass stale CDN copies.
    url: `${cdnUrl(String(row.path))}?v=${row.created_at}`,
    ttl: Number(row.expires_at) - nowSeconds(),
  };
}

export async function storeImage(
  key: string,
  params: Record<string, string>,
  png: ArrayBuffer
) {
  const path = `${STORAGE_FOLDER}/${key}.png`;

  const upload = await fetch(storageUrl(path), {
    method: "PUT",
    headers: {
      ...storageHeaders(),
      "Content-Type": "application/octet-stream",
    },
    body: png,
  });

  if (!upload.ok) {
    throw new Error(
      `Bunny Storage upload failed: ${upload.status} ${await upload.text()}`
    );
  }

  const createdAt = nowSeconds();
  await (
    await db()
  ).execute({
    sql: `INSERT INTO og_images (key, path, params, created_at, expires_at, version)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            path = excluded.path,
            params = excluded.params,
            created_at = excluded.created_at,
            expires_at = excluded.expires_at,
            version = excluded.version`,
    args: [
      key,
      path,
      JSON.stringify(params),
      createdAt,
      createdAt + CACHE_TTL_SECONDS,
      RENDER_VERSION,
    ],
  });
}
