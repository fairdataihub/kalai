import { NextRequest } from "next/server";
import { APPS, ORGS } from "../../lib/brands";
import { DESCRIPTION_MAX, TITLE_MAX } from "../../lib/textLayout";

// Built from the same APPS and ORGS maps as the image route, so adding an app
// or organization there updates this file too.
export function GET(req: NextRequest) {
  const base = req.nextUrl.origin;

  const apps = Object.entries(APPS)
    .map(([key, theme]) => {
      const artwork = theme.background.replace(/Background\.svg$/, "");
      const footer = theme.label ? `footer label "${theme.label}"` : "no footer label";
      return `- \`${key}\`: ${footer}, ${artwork} artwork`;
    })
    .join("\n");

  const orgs = Object.entries(ORGS)
    .map(([key, org]) => `- \`${key}\`: ${org.name}`)
    .join("\n");

  const example =
    `${base}/api/generate?title=FAIR%20Data%20Innovations%20Hub` +
    `&description=Making%20FAIR%20data%20practices%20more%20accessible` +
    `&app=fairdataihub&org=fairdataihub`;

  const body = `# Kalai

> Kalai generates branded 1200x630 PNG social preview (Open Graph) images for FAIR Data Innovations Hub projects. Build an image URL from query parameters and use it directly as an og:image or twitter:image. There is no API key and nothing to call ahead of time.

## Endpoint

\`GET ${base}/api/generate\`

Returns \`image/png\`, 1200x630. A repeat request may be answered with a 302 redirect to a cached copy on a CDN; browsers and social media crawlers follow it.

Query parameters (URL-encode every value):

- \`title\` (required): main heading. Text past ${TITLE_MAX} characters is cut.
- \`description\` (optional): supporting text. Text past ${DESCRIPTION_MAX} characters is cut.
- \`app\` (required): one of the app keys below. Any other value is printed as-is in the footer on the FAIR Data Innovations Hub artwork.
- \`org\` (optional, default \`fairdataihub\`): one of the organization keys below. Unknown values fall back to \`fairdataihub\`.

Font sizes shrink to fit, so do not shorten text yourself. Use the page's real title and description.

## Apps

${apps}

## Organizations

${orgs}

## Example

\`\`\`html
<meta property="og:image" content="${example}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="${example}" />
\`\`\`

## Links

- [Generator form](${base}/): fill in a form and preview the image
- [Source and docs](https://github.com/fairdataihub/kalai): README with the full API reference
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
