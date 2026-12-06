import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "@vercel/og";
import { NextRequest, after } from "next/server";
import {
  CACHE_TTL_SECONDS,
  cacheEnabled,
  cacheKey,
  findCached,
  storeImage,
} from "../../../lib/ogCache";
import {
  type GenerateEvent,
  type Outcome,
  recordEvent,
} from "../../../lib/ogMetrics";
import { layoutText } from "../../../lib/textLayout";

export async function GET(req: NextRequest) {
  const started = performance.now();
  const { searchParams } = req.nextUrl;

  const params = {
    title: searchParams.get("title") || "",
    description: searchParams.get("description") || "",
    app: searchParams.get("app") || "",
    org: searchParams.get("org") || "fairdataihub",
  };

  let key: string | null = null;

  const { hostname } = req.nextUrl;
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  const tracked = cacheEnabled && !isLocal;

  const event: Omit<GenerateEvent, "outcome" | "totalMs"> = {
    key: null,
    app: params.app,
    org: params.org,
    error: null,
  };
  // Written after the response is sent; a failure here never affects it.
  const track = (outcome: Outcome) => {
    if (!tracked) return;
    const totalMs = performance.now() - started;
    after(() =>
      recordEvent({ ...event, outcome, totalMs }).catch((error) =>
        console.error("OG metrics write failed", error)
      )
    );
  };

  if (tracked) {
    const lookupStart = performance.now();
    try {
      key = await cacheKey(params);
      event.key = key;
      const cached = await findCached(key);
      event.lookupMs = performance.now() - lookupStart;

      if (cached) {
        track("hit");
        return new Response(null, {
          status: 302,
          headers: {
            Location: cached.url,
            "Cache-Control": `public, max-age=${Math.max(cached.ttl, 0)}`,
          },
        });
      }
    } catch (error) {
      event.lookupMs = performance.now() - lookupStart;
      event.error = "lookup";
      console.error("OG cache lookup failed", error);
    }
  }

  let png: ArrayBuffer;
  const renderStart = performance.now();
  try {
    const image = await renderImage(req);
    png = await image.arrayBuffer();
  } catch (error) {
    event.renderMs = performance.now() - renderStart;
    track("error");
    throw error;
  }
  event.renderMs = performance.now() - renderStart;
  event.bytes = png.byteLength;

  if (key) {
    const storeStart = performance.now();
    try {
      await storeImage(key, params, png);
    } catch (error) {
      event.error = "store";
      console.error("OG cache store failed", error);
    }
    event.storeMs = performance.now() - storeStart;
  }

  track("miss");

  return new Response(png, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": isLocal
        ? "no-store"
        : `public, max-age=${CACHE_TTL_SECONDS}`,
    },
  });
}

type AppTheme = {
  label: string;
  background: string;
  accent: string;
};

const DEFAULT_THEME: AppTheme = {
  label: "FAIR Data Innovations Hub",
  background: "fairdataihubBackground.svg",
  accent: "#cd329f",
};

const APPS: Record<string, AppTheme> = {
  fairdataihub: { ...DEFAULT_THEME, label: "fairdataihub.org" },
  fairshare: {
    label: "FAIRshare",
    background: "fairshareBackground.svg",
    accent: "#f97316",
  },
  "soda-for-sparc": {
    label: "SODA for SPARC",
    background: "sodaBackground.svg",
    accent: "#13716d",
  },
  "dmp-chef": {
    label: "DMP Chef",
    background: "dmpchefBackground.svg",
    accent: "#00c9a5",
  },
  "ai-readi": {
    label: "aireadi.org",
    background: "aireadiBackground.svg",
    accent: "#45bddb",
  },
  "ai-readi-docs": {
    label: "Documentation",
    background: "aireadiBackground.svg",
    accent: "#45bddb",
  },
  fairhub: {
    label: "fairhub.io",
    background: "fairhubBackground.svg",
    accent: "#c21ad9",
  },
  "fairhub-docs": {
    label: "Documentation",
    background: "fairhubBackground.svg",
    accent: "#c21ad9",
  },
  "fair-biors": {
    label: "fair-biors.org",
    background: "fairbiorsBackground.svg",
    accent: "#3888db",
  },
  codefair: {
    label: "codefair.io",
    background: "codefairBackground.svg",
    accent: "#4f46e5",
  },
  eyeact: {
    label: "eyeactstudy.org",
    background: "eyeactBackground.svg",
    accent: "#3d8fd1",
  },
  "envision-portal": {
    label: "envisionportal.org",
    background: "envisionBackground.svg",
    accent: "#14b8a6",
  },
  "posters-science": {
    label: "Posters.science",
    background: "postersBackground.svg",
    accent: "#ff2497",
  },
  "scholar-data": {
    label: "scholardata.io",
    background: "scholardataBackground.svg",
    accent: "#00bc7d",
  },
  "scholar-data-docs": {
    label: "Documentation",
    background: "scholardataBackground.svg",
    accent: "#00bc7d",
  },
};

const ORGS: Record<
  string,
  { name: string; github: boolean; twitter: boolean; social: string }
> = {
  fairdataihub: {
    name: "FAIR Data Innovations Hub",
    github: true,
    twitter: true,
    social: "@fairdataihub",
  },
  "ai-readi": {
    name: "Artificial Intelligence Ready and Equitable Atlas for Diabetes Insights",
    github: true,
    twitter: false,
    social: "@ai-readi",
  },
  "fair-biors": {
    name: "FAIR Biomedical Research Software",
    github: true,
    twitter: false,
    social: "@fair-biors",
  },
  eyeact: {
    name: "Eye ACT",
    github: true,
    twitter: false,
    social: "@EyeACT",
  },
  "scholar-data": {
    name: "Scholar Data",
    github: true,
    twitter: false,
    social: "@data-S-index",
  },
  "fairdataihub-cdl": {
    name: "FAIR Data Innovations Hub & California Digital Library",
    github: false,
    twitter: false,
    social: "",
  },
};

const readAsset = (...parts: string[]) =>
  readFile(join(process.cwd(), ...parts));

async function renderImage(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  const {
    title,
    titleSize,
    titleLines,
    description,
    descriptionSize,
    descriptionLines,
    blurBehindText,
  } = layoutText(
    searchParams.get("title") || "",
    searchParams.get("description") || ""
  );
  const app = searchParams.get("app");
  const queryOrg = searchParams.get("org") || "fairdataihub";

  // Custom app names use the hub's artwork with the name as entered.
  const theme: AppTheme = (app && APPS[app]) || {
    ...DEFAULT_THEME,
    label: app ?? DEFAULT_THEME.label,
  };

  const org = { ...(ORGS[queryOrg] ?? ORGS.fairdataihub) };
  if (queryOrg === "ai-readi" && app === "fairhub") {
    org.name = "FAIRhub Data Repository";
  }

  const [medium, semiBold, serifSemiBold, serifBold, background] =
    await Promise.all([
      readAsset("assets", "PlusJakartaSans-500.woff"),
      readAsset("assets", "PlusJakartaSans-600.woff"),
      readAsset("assets", "Fraunces-600.woff"),
      readAsset("assets", "Fraunces-700.woff"),
      readAsset("public", theme.background),
    ]);
  const backgroundSrc = `data:image/svg+xml;base64,${background.toString("base64")}`;

  const ink = "#16131f";
  const muted = "#4a4558";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          height: "100%",
          width: "100%",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "white",
          fontFamily: '"Plus Jakarta Sans"',
          color: ink,
          padding: "64px 64px 56px",
        }}
      >
        {/* oxlint-disable-next-line nextjs/no-img-element */}
        <img
          alt=""
          width={1200}
          height={630}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            objectFit: "cover",
          }}
          src={backgroundSrc}
        />

        {/* Where long text meets the artwork: a blurred copy of the
            background that fades out to the right. The mask has to sit on a
            wrapper; on the img itself it hides the whole layer. */}
        {blurBehindText && (
          <div
            style={{
              display: "flex",
              position: "absolute",
              top: 0,
              left: 0,
              width: 1200,
              height: 630,
              maskImage:
                "linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 70%)",
            }}
          >
            {/* oxlint-disable-next-line nextjs/no-img-element */}
            <img
              alt=""
              width={1200}
              height={630}
              style={{
                width: 1200,
                height: 630,
                objectFit: "cover",
                filter: "blur(14px)",
              }}
              src={backgroundSrc}
            />
          </div>
        )}

        {/* White gradients behind the text column and the footer. */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.55) 45%, rgba(255,255,255,0) 68%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            backgroundImage:
              "linear-gradient(to top, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 30%)",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            maxWidth: 660,
          }}
        >
          <div
            style={{
              width: 72,
              height: 8,
              borderRadius: 4,
              background: theme.accent,
              marginBottom: 28,
            }}
          />

          <div
            style={{
              fontFamily: '"Fraunces"',
              fontSize: titleSize,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.015em",
              display: "block",
              lineClamp: titleLines,
            }}
          >
            {title}
          </div>

          {description && (
            <div
              style={{
                marginTop: 22,
                fontSize: descriptionSize,
                lineClamp: descriptionLines,
                fontWeight: 500,
                lineHeight: 1.4,
                color: muted,
                display: "block",
              }}
            >
              {description}
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            width: "100%",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-end",
          }}
        >
          <div style={{ display: "flex", alignItems: "center" }}>
            {theme.label && (
              <div
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  background: theme.accent,
                  marginRight: 14,
                }}
              />
            )}
            <span style={{ fontSize: 30, fontWeight: 600 }}>{theme.label}</span>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              maxWidth: 680,
            }}
          >
            {(org.twitter || org.github || org.social) && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  marginBottom: 10,
                  color: muted,
                }}
              >
                {org.twitter && (
                  <svg
                    viewBox="0 0 24 24"
                    width="28"
                    height="28"
                    stroke="currentColor"
                    stroke-width="2"
                    fill="none"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    style={{ marginLeft: 6, marginRight: 6 }}
                  >
                    <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z"></path>
                  </svg>
                )}

                {org.github && (
                  <svg
                    viewBox="0 0 24 24"
                    width="28"
                    height="28"
                    stroke="currentColor"
                    stroke-width="2"
                    fill="none"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    style={{ marginLeft: 6, marginRight: 6 }}
                  >
                    <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path>
                  </svg>
                )}

                {org.social && (
                  <>
                    <span
                      style={{
                        width: 2,
                        height: 26,
                        marginLeft: 10,
                        marginRight: 14,
                        backgroundColor: "#b8b4c4",
                      }}
                    />
                    <span style={{ fontSize: 28, fontWeight: 500 }}>
                      {org.social}
                    </span>
                  </>
                )}
              </div>
            )}

            <span
              style={{
                fontFamily: '"Fraunces"',
                fontSize: 32,
                fontWeight: 600,
                textAlign: "right",
                lineHeight: 1.2,
                letterSpacing: "-0.01em",
                display: "block",
                lineClamp: 2,
              }}
            >
              {org.name}
            </span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Plus Jakarta Sans", data: medium, style: "normal", weight: 500 },
        { name: "Plus Jakarta Sans", data: semiBold, style: "normal", weight: 600 },
        { name: "Fraunces", data: serifSemiBold, style: "normal", weight: 600 },
        { name: "Fraunces", data: serifBold, style: "normal", weight: 700 },
      ],
    }
  );
}
