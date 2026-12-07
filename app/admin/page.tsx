import type { Metadata } from "next";
import Link from "next/link";
import { adminEnabled, isAdmin } from "../../lib/adminAuth";
import { RENDER_VERSION, bunnyConfigured } from "../../lib/ogCache";
import { SORTS, isSort, listEntries, type Sort } from "../../lib/ogAdmin";
import { summarize, type Summary } from "../../lib/ogMetrics";
import {
  deleteEntry,
  login,
  logout,
  purgeAll,
  purgeOldVersions,
} from "./actions";
import { ConfirmButton } from "./ConfirmButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kalai admin",
  robots: { index: false, follow: false },
};

function relative(seconds: number, now: number) {
  const diff = seconds - now;
  const abs = Math.abs(diff);
  const [value, unit] =
    abs < 3600
      ? [Math.round(abs / 60), "m"]
      : abs < 86400
        ? [Math.round(abs / 3600), "h"]
        : [Math.round(abs / 86400), "d"];
  return diff >= 0 ? `in ${value}${unit}` : `${value}${unit} ago`;
}

const WINDOWS = [
  { label: "Last 24 hours", seconds: 86400 },
  { label: "Last 7 days", seconds: 86400 * 7 },
  { label: "Last 30 days", seconds: 86400 * 30 },
];

const ms = (v: number | null) => (v === null ? "—" : `${Math.round(v)} ms`);
const pct = (part: number, whole: number) =>
  whole ? `${((part / whole) * 100).toFixed(1)}%` : "—";
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function SummaryCard({ s }: { s: Summary }) {
  const rows: [string, string][] = [
    ["Requests", s.requests.toLocaleString()],
    ["Hit rate", pct(s.hits, s.requests)],
    ["Hits / misses", `${s.hits.toLocaleString()} / ${s.misses.toLocaleString()}`],
    ["Avg render", ms(s.avgRenderMs)],
    ["Max render", ms(s.maxRenderMs)],
    ["Avg hit response", ms(s.avgHitMs)],
    ["Avg miss response", ms(s.avgMissMs)],
    ["Rendered", mb(s.bytesRendered)],
    [
      "Errors",
      `${s.errors} render · ${s.lookupErrors} lookup · ${s.storeErrors} store`,
    ],
  ];
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">{s.label}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-slate-500">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const REPO_URL = "https://github.com/fairdataihub/kalai";

function Version({ version }: { version: string | null }) {
  if (!version) return <span className="text-slate-400">—</span>;
  const current = version === RENDER_VERSION;
  const isSha = /^[0-9a-f]{7,40}$/i.test(version);
  const label = isSha ? version.slice(0, 7) : version;
  return (
    <span className="flex flex-col items-start gap-1">
      {isSha ? (
        <a
          href={`${REPO_URL}/commit/${version}`}
          target="_blank"
          rel="noreferrer"
          title={version}
          className="font-mono text-xs text-indigo-600 hover:underline"
        >
          {label}
        </a>
      ) : (
        <span className="font-mono text-xs">{label}</span>
      )}
      {current ? (
        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
          current
        </span>
      ) : (
        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
          old
        </span>
      )}
    </span>
  );
}

const buttonClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100";
const warnClass =
  "rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800 transition hover:bg-amber-100";
const dangerClass =
  "rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-red-500";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-baseline gap-3">
            <Link href="/" className="text-xl font-bold tracking-tight">
              Kalai
            </Link>
            <span className="text-sm text-slate-500">Cache admin</span>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
    </div>
  );
}

function adminHref(sort: Sort, page: number) {
  const params = new URLSearchParams();
  if (sort !== DEFAULT_SORT) params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin?${query}` : "/admin";
}

const DEFAULT_SORT: Sort = "requests";

function SortTabs({ sort }: { sort: Sort }) {
  return (
    <nav className="flex flex-wrap gap-1 text-sm" aria-label="Sort cached images">
      {(Object.keys(SORTS) as Sort[]).map((key) => (
        <Link
          key={key}
          href={adminHref(key, 1)}
          aria-current={key === sort ? "true" : undefined}
          className={
            key === sort
              ? "rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white"
              : "rounded-lg px-3 py-1.5 text-slate-600 hover:bg-slate-100"
          }
        >
          {SORTS[key].label}
        </Link>
      ))}
    </nav>
  );
}

function Pagination({
  sort,
  page,
  pageCount,
  total,
  pageSize,
}: {
  sort: Sort;
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
}) {
  if (pageCount <= 1) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const link = (target: number, label: string) =>
    target < 1 || target > pageCount || target === page ? (
      <span className={`${buttonClass} cursor-default opacity-40`}>{label}</span>
    ) : (
      <Link href={adminHref(sort, target)} className={buttonClass}>
        {label}
      </Link>
    );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
      <p className="tabular-nums">
        {first.toLocaleString()}–{last.toLocaleString()} of{" "}
        {total.toLocaleString()}
      </p>
      <div className="flex items-center gap-2">
        {link(1, "First")}
        {link(page - 1, "Previous")}
        <span className="px-2 tabular-nums">
          Page {page} of {pageCount}
        </span>
        {link(page + 1, "Next")}
        {link(pageCount, "Last")}
      </div>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <Shell>
      <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
        {children}
      </p>
    </Shell>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sort?: string; page?: string }>;
}) {
  if (!adminEnabled) {
    return (
      <Notice>
        The admin page is disabled. Set <code>ADMIN_PASSWORD</code> to enable
        it.
      </Notice>
    );
  }

  if (!(await isAdmin())) {
    const { error } = await searchParams;
    return (
      <Shell>
        <form
          action={login}
          className="mx-auto flex max-w-sm flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <label htmlFor="password" className="text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            className="rounded-lg border-slate-300 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
          />
          {error && <p className="text-sm text-red-600">Wrong password.</p>}
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Sign in
          </button>
        </form>
      </Shell>
    );
  }

  if (!bunnyConfigured) {
    return <Notice>Bunny Database and Storage are not configured.</Notice>;
  }

  const query = await searchParams;
  const sort = isSort(query.sort) ? query.sort : DEFAULT_SORT;
  const requestedPage = Number.parseInt(query.page ?? "1", 10) || 1;

  // Metrics are optional: the cache list still renders if they fail.
  const metricsPromise = summarize(WINDOWS).catch((error) => {
    console.error("Failed to load metrics", error);
    return null;
  });

  let data: Awaited<ReturnType<typeof listEntries>>;
  try {
    data = await listEntries({ sort, page: requestedPage });
  } catch (error) {
    return <Notice>Failed to load the cache: {String(error)}</Notice>;
  }
  const metrics = await metricsPromise;

  const { entries, total, oldCount, page, pageCount, pageSize, now } = data;
  const pager = (
    <Pagination
      sort={sort}
      page={page}
      pageCount={pageCount}
      total={total}
      pageSize={pageSize}
    />
  );

  return (
    <Shell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-500">
            {total.toLocaleString()} cached {total === 1 ? "image" : "images"}
          </p>
          <div className="flex gap-2">
            {oldCount > 0 && (
              <form action={purgeOldVersions}>
                <ConfirmButton
                  className={warnClass}
                  message={`Delete ${oldCount} ${oldCount === 1 ? "image" : "images"} rendered by an older version of the app?`}
                >
                  Purge old versions ({oldCount})
                </ConfirmButton>
              </form>
            )}
            <form action={purgeAll}>
              <ConfirmButton
                className={dangerClass}
                message="Delete EVERY cached image and database entry?"
              >
                Purge everything
              </ConfirmButton>
            </form>
            <form action={logout}>
              <button type="submit" className={buttonClass}>
                Sign out
              </button>
            </form>
          </div>
        </div>

        {metrics ? (
          <section className="flex flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-3">
              {metrics.summaries.map((s) => (
                <SummaryCard key={s.label} s={s} />
              ))}
            </div>
            {metrics.topApps.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-3 text-sm font-semibold text-slate-700">
                  Top apps · {WINDOWS[WINDOWS.length - 1].label.toLowerCase()}
                </h2>
                <table className="w-full text-sm">
                  <thead className="text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="py-1 text-left">App</th>
                      <th className="py-1 text-right">Requests</th>
                      <th className="py-1 text-right">Hit rate</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {metrics.topApps.map((a) => (
                      <tr key={a.app}>
                        <td className="py-1">{a.app}</td>
                        <td className="py-1 text-right">
                          {a.requests.toLocaleString()}
                        </td>
                        <td className="py-1 text-right">
                          {pct(a.hits, a.requests)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <p className="text-sm text-slate-500">Metrics are unavailable.</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SortTabs sort={sort} />
        </div>
        {pager}

        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Image</th>
                <th className="px-4 py-3">Params</th>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Requests</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No cached images.
                  </td>
                </tr>
              )}
              {entries.map((e) => (
                <tr key={e.key} className="align-top">
                  <td className="px-4 py-3">
                    <a href={e.url} target="_blank" rel="noreferrer">
                      {/* oxlint-disable-next-line nextjs/no-img-element */}
                      <img
                        src={e.url}
                        alt=""
                        loading="lazy"
                        className="aspect-[1200/630] w-48 rounded border border-slate-200 bg-slate-50 object-cover"
                      />
                    </a>
                  </td>
                  <td className="max-w-md px-4 py-3">
                    <p className="font-medium">{e.params.title || "—"}</p>
                    {e.params.description && (
                      <p className="line-clamp-2 text-slate-500">
                        {e.params.description}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-400">
                      app: {e.params.app || "—"} · org: {e.params.org || "—"}
                    </p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Version version={e.version} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                    {relative(e.createdAt, now)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                    {relative(e.expiresAt, now)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500 tabular-nums">
                    {e.lastAt === null ? (
                      "—"
                    ) : (
                      <>
                        {e.requests.toLocaleString()}
                        <span className="block text-xs text-slate-400">
                          {e.hits.toLocaleString()} hits · last{" "}
                          {relative(e.lastAt, now)}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <form action={deleteEntry.bind(null, e.key)}>
                      <ConfirmButton
                        className={buttonClass}
                        label={`Delete ${e.params.title || e.key}`}
                      >
                        Delete
                      </ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {pager}
      </div>
    </Shell>
  );
}
