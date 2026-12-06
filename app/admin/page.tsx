import type { Metadata } from "next";
import Link from "next/link";
import { adminEnabled, isAdmin } from "../../lib/adminAuth";
import { bunnyConfigured } from "../../lib/ogCache";
import { listEntries } from "../../lib/ogAdmin";
import { deleteEntry, login, logout, purgeAll } from "./actions";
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

const buttonClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100";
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
  searchParams: Promise<{ error?: string }>;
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

  let data: Awaited<ReturnType<typeof listEntries>>;
  try {
    data = await listEntries();
  } catch (error) {
    return <Notice>Failed to load the cache: {String(error)}</Notice>;
  }

  const { entries, now } = data;

  return (
    <Shell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-500">
            {entries.length} cached {entries.length === 1 ? "image" : "images"}
          </p>
          <div className="flex gap-2">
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

        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Image</th>
                <th className="px-4 py-3">Params</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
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
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                    {relative(e.createdAt, now)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                    {relative(e.expiresAt, now)}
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
      </div>
    </Shell>
  );
}
