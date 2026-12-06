import Head from "next/head";
import Link from "next/link";
import React from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { DESCRIPTION_MAX } from "../lib/textLayout";

const LOREM =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.";

/** Lorem ipsum as close to length characters as whole words allow. */
function lorem(length: number) {
  let text = LOREM;
  while (text.length < length) text += ` ${LOREM}`;
  const cut = text.slice(0, length);
  const end = text[length] === " " || text[length] === undefined;
  return (end ? cut : cut.slice(0, cut.lastIndexOf(" "))).replace(
    /[\s,]+$/,
    "",
  );
}

// Titles of increasing length; long ones are typical of Posters.science.
const TITLE_PRESETS = [
  { label: "Short", text: "Hello!" },
  {
    label: "Medium",
    text: "Making research software FAIR, one repository at a time",
  },
  {
    label: "Poster",
    text: "Longitudinal retinal imaging biomarkers predict progression of diabetic retinopathy in a multi-ethnic cohort of adults with type 2 diabetes",
  },
];

// Descriptions of increasing length, up to the ceiling and past it, to check
// how the font shrinks and where the text gets cut. Try each with a short
// and a long title: a short title leaves more room.
const DESCRIPTION_PRESETS = [
  ...[100, 175, 250, DESCRIPTION_MAX].map((length) => ({
    label: `≤ ${length}`,
    text: lorem(length),
  })),
  { label: "Over limit", text: lorem(DESCRIPTION_MAX + 120) },
];

const APPS = [
  { value: "fairdataihub", label: "fairdataihub" },
  { value: "soda-for-sparc", label: "SODA for SPARC" },
  { value: "fairshare", label: "FAIRshare" },
  { value: "ai-readi", label: "AI-READI" },
  { value: "ai-readi-docs", label: "AI-READI Documentation" },
  { value: "fair-biors", label: "FAIR-BioRS" },
  { value: "fairhub", label: "Fairhub" },
  { value: "fairhub-docs", label: "Fairhub Documentation" },
  { value: "eyeact", label: "Eye ACT" },
  { value: "envision-portal", label: "Envision Portal" },
  { value: "codefair", label: "codefair" },
  { value: "dmp-chef", label: "DMP Chef" },
  { value: "posters-science", label: "Posters.science" },
  { value: "scholar-data", label: "Scholar Data" },
  { value: "scholar-data-docs", label: "Scholar Data Documentation" },
  { value: "custom", label: "Custom…" },
];

const ORGS = [
  { value: "fairdataihub", label: "fairdataihub" },
  { value: "ai-readi", label: "AI-READI" },
  { value: "eyeact", label: "Eye ACT" },
  { value: "fair-biors", label: "FAIR-BioRS" },
  { value: "scholar-data", label: "Scholar Data" },
  { value: "fairdataihub-cdl", label: "fairdataihub and CDL" },
];

type Form = {
  title: string;
  description: string;
  app: string;
  customApp: string;
  org: string;
};

const DEFAULT_FORM: Form = {
  title: "Hello!",
  description: "Kalai is a thumbnail-generation service for fairdataihub",
  app: "fairdataihub",
  customApp: "",
  org: "fairdataihub",
};

const YEAR = new Date().getFullYear();

const apiPath = (form: Form) =>
  "/api/generate?" +
  new URLSearchParams({
    title: form.title,
    description: form.description,
    app: form.app === "custom" ? form.customApp : form.app,
    org: form.org,
  });

async function fetchImage(values: Form) {
  const path = apiPath(values);
  const start = Date.now();
  const response = await fetch(path);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  return { path, blob, ms: Date.now() - start, cached: response.redirected };
}

const inputClass =
  "w-full rounded-lg border-slate-300 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500";

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
    </div>
  );
}

export default function Index() {
  const [form, setForm] = React.useState<Form>(DEFAULT_FORM);
  const [imageSource, setImageSource] = React.useState("");
  const [imageURL, setImageURL] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [result, setResult] = React.useState<{
    ms: number;
    cached: boolean;
  } | null>(null);

  const update =
    (key: keyof Form) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const generate = React.useCallback((values: Form) => {
    fetchImage(values)
      .then(({ path, blob, ms, cached }) => {
        setResult({ ms, cached });
        setImageURL(window.location.origin + path);
        setImageSource((previous) => {
          if (previous) URL.revokeObjectURL(previous);
          return URL.createObjectURL(blob);
        });
      })
      .catch(() => toast.error("Failed to generate image"))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    generate(DEFAULT_FORM);
  }, [generate]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    generate(form);
  };

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(imageURL);
    toast.success("Copied to clipboard!");
  };

  const downloadImage = () => {
    const link = document.createElement("a");
    link.href = imageSource;
    link.download = `kalai-thumbnail-${Date.now()}.png`;
    link.click();
    toast.success("Image downloaded!");
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Head>
        <title>Kalai · OG image generator</title>
        <meta name="og:title" content="Kalai" />
        <meta
          name="og:description"
          content="Generate thumbnails for fairdataihub projects"
        />
        <meta
          name="og:image"
          content="https://kalai.fairdataihub.org/api/generate?title=FAIR%20Data%20Innovations%20Hub&description=Making%20FAIR%20data%20practices%20more%20accessible"
        />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-baseline gap-3">
            <h1 className="text-xl font-bold tracking-tight">Kalai</h1>
            <p className="text-sm text-slate-500">
              Open Graph images for fairdataihub projects
            </p>
          </div>
          <Link
            href="/admin"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Admin
          </Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 content-start gap-8 px-6 py-8 lg:grid-cols-[360px_1fr]">
        <form
          onSubmit={handleSubmit}
          className="flex h-fit flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <Field label="Title" htmlFor="title">
            <input
              type="text"
              id="title"
              required
              value={form.title}
              onChange={update("title")}
              className={inputClass}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-auto text-xs text-slate-500">
                {form.title.length} characters
              </span>
              {TITLE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, title: p.text }))}
                  className="rounded-md border border-slate-300 px-2 py-0.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Description" htmlFor="description">
            <textarea
              id="description"
              rows={3}
              value={form.description}
              onChange={update("description")}
              className={inputClass}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-auto text-xs text-slate-500 w-full">
                {form.description.length} characters
                {form.description.length > DESCRIPTION_MAX &&
                  ` · cut at ${DESCRIPTION_MAX}`}
              </span>

              {DESCRIPTION_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({ ...f, description: p.text }))
                  }
                  className="rounded-md border border-slate-300 px-2 py-0.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Application" htmlFor="app">
            <select
              id="app"
              value={form.app}
              onChange={update("app")}
              className={inputClass}
            >
              {APPS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field>

          {form.app === "custom" && (
            <Field label="Custom application" htmlFor="customApp">
              <input
                type="text"
                id="customApp"
                value={form.customApp}
                onChange={update("customApp")}
                className={inputClass}
              />
            </Field>
          )}

          <Field label="Organization" htmlFor="org">
            <select
              id="org"
              value={form.org}
              onChange={update("org")}
              className={inputClass}
            >
              {ORGS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>

          <button
            type="submit"
            disabled={loading}
            className="mt-1 flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-70"
          >
            {loading && <span className="loader scale-75" />}
            {loading ? "Generating…" : "Generate"}
          </button>
        </form>

        <section className="flex min-w-0 flex-col gap-4">
          <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {imageSource && (
              // oxlint-disable-next-line nextjs/no-img-element
              <img
                src={imageSource}
                alt="Generated preview"
                className={`h-full w-full object-cover transition-opacity ${
                  loading ? "opacity-40" : ""
                }`}
              />
            )}
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
              </div>
            )}
          </div>

          {result && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              {result.cached && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                  Served from CDN
                </span>
              )}
              <span>{result.ms} ms</span>
            </div>
          )}

          {imageURL && (
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 truncate rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-700">
                {imageURL}
              </code>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={copyToClipboard}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  Copy URL
                </button>
                <button
                  type="button"
                  onClick={downloadImage}
                  className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
                >
                  Download
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="py-6 text-center text-sm text-slate-400">
        © {YEAR} FAIR Data Innovations Hub
      </footer>

      <ToastContainer position="bottom-right" />
    </div>
  );
}
