// Fits the title and description into the OG image's text column. Shared by
// the image route and the form's test presets.
//
// The title and description share one vertical budget: every pair of sizes
// is tried, and the pair that keeps both largest (relative to their own
// ranges) wins. A long title, as on Posters.science, shrinks a little and
// leaves room for the description rather than pushing it out.
//
// Satori cannot measure text before rendering, so line counts are estimated
// from average character widths. The estimates lean slightly high, and
// lineClamp is the backstop.

/** Hard ceilings; past them text is cut even if more would fit. */
export const TITLE_MAX = 160;
export const DESCRIPTION_MAX = 320;

const COLUMN_WIDTH = 660;
/** Where the text column starts: top padding plus the accent bar. */
const COLUMN_TOP = 100;
/**
 * Keep the text above the footer. The tallest footer (an org name on 2
 * lines, plus the social row and bottom padding) starts at about y 460.
 */
const COLUMN_BOTTOM = 445;
const DESCRIPTION_GAP = 22;

const TITLE_LINE_HEIGHT = 1.08;
const DESCRIPTION_LINE_HEIGHT = 1.4;
/** Average character width, in ems, for Fraunces Bold and Plus Jakarta Sans. */
const SERIF_CHAR = 0.52;
const SANS_CHAR = 0.48;
/** Word wrapping leaves lines short; allow for it. */
const WRAP_SLACK = 1.1;

const TITLE_SIZES = { max: 68, min: 32, step: 2 };
/** Big titles stay within 3 lines; only smaller ones may run longer. */
const titleLinesMax = (size: number) => (size > 44 ? 3 : 5);
const TITLE_LINES_MAX = 5;
const DESCRIPTION_SIZES = { max: 30, min: 20, step: 1 };
const DESCRIPTION_LINES_MIN = 2;
/** Keep the title clearly the bigger of the two. */
const MIN_RATIO = 1.5;

/**
 * Terms that must never be split across lines. Matched case-insensitively,
 * as whole words; the text keeps its own casing.
 */
const NO_BREAK_TERMS = ["AI-READI"];

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NO_BREAK_PATTERN = new RegExp(
  `(?<![\\w-])(?:${NO_BREAK_TERMS.map(escapeRegExp).join("|")})(?![\\w-])`,
  "gi"
);

/**
 * Glues each no-break term together: non-breaking hyphens (U+2011) for its
 * hyphens, since Satori otherwise breaks after a hyphen, and no-break spaces
 * for its spaces. The fonts in assets/ were patched to map U+2011 to their
 * hyphen glyph (scripts/add-nonbreaking-hyphen.py); a font without it would
 * make @vercel/og fetch a fallback font, which draws in the wrong face.
 */
export function keepTermsTogether(text: string) {
  return text.replace(NO_BREAK_PATTERN, (term) =>
    term.replace(/-/g, "‑").replace(/ /g, " ")
  );
}

/** Shortens text to at most max characters, at a word boundary. */
export function truncate(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, "")}…`;
}

const charsPerLine = (fontSize: number, charWidth: number) =>
  Math.floor(COLUMN_WIDTH / (fontSize * charWidth));

const linesFor = (text: string, fontSize: number, charWidth: number) =>
  text
    ? Math.ceil((text.length / charsPerLine(fontSize, charWidth)) * WRAP_SLACK)
    : 0;

/** Characters that fit comfortably in this many lines. */
const charsFor = (lines: number, fontSize: number, charWidth: number) =>
  Math.floor((lines * charsPerLine(fontSize, charWidth)) / WRAP_SLACK);

const titleHeight = (lines: number, size: number) =>
  lines * size * TITLE_LINE_HEIGHT;
const descriptionHeight = (lines: number, size: number) =>
  lines ? DESCRIPTION_GAP + lines * size * DESCRIPTION_LINE_HEIGHT : 0;

const sizes = ({ max, min, step }: { max: number; min: number; step: number }) => {
  const out: number[] = [];
  for (let s = max; s >= min; s -= step) out.push(s);
  return out;
};

export function layoutText(rawTitle: string, rawDescription: string) {
  const budget = COLUMN_BOTTOM - COLUMN_TOP;
  let title = truncate(rawTitle, TITLE_MAX);
  let description = truncate(rawDescription, DESCRIPTION_MAX);

  // Every pair of sizes at which both fit whole; keep the best.
  let best: { titleSize: number; descriptionSize: number; score: number } | null =
    null;
  for (const ts of sizes(TITLE_SIZES)) {
    const tLines = Math.max(1, linesFor(title, ts, SERIF_CHAR));
    if (tLines > titleLinesMax(ts)) continue;
    for (const ds of sizes(DESCRIPTION_SIZES)) {
      if (ts < ds * MIN_RATIO) continue;
      const height =
        titleHeight(tLines, ts) +
        descriptionHeight(linesFor(description, ds, SANS_CHAR), ds);
      if (height > budget) continue;
      // Each size as a share of its own range, so neither one wins by
      // being measured in bigger numbers.
      const score =
        (ts - TITLE_SIZES.min) / (TITLE_SIZES.max - TITLE_SIZES.min) +
        (ds - DESCRIPTION_SIZES.min) /
          (DESCRIPTION_SIZES.max - DESCRIPTION_SIZES.min);
      if (!best || score > best.score) best = { titleSize: ts, descriptionSize: ds, score };
    }
  }

  let titleSize: number;
  let descriptionSize: number;
  let titleLines: number;
  let descriptionLines: number;

  if (best) {
    ({ titleSize, descriptionSize } = best);
    titleLines = Math.max(1, linesFor(title, titleSize, SERIF_CHAR));
    descriptionLines = linesFor(description, descriptionSize, SANS_CHAR);
  } else {
    // Nothing fits whole: smallest sizes, then cut. The title keeps at most
    // TITLE_LINES_MAX lines but always leaves the description a couple.
    titleSize = TITLE_SIZES.min;
    descriptionSize = DESCRIPTION_SIZES.min;
    const reserved = description
      ? descriptionHeight(DESCRIPTION_LINES_MIN, descriptionSize)
      : 0;
    titleLines = Math.min(
      TITLE_LINES_MAX,
      Math.max(1, linesFor(title, titleSize, SERIF_CHAR)),
      Math.floor((budget - reserved) / (titleSize * TITLE_LINE_HEIGHT))
    );
    title = truncate(title, charsFor(titleLines, titleSize, SERIF_CHAR));
    descriptionLines = Math.floor(
      (budget - titleHeight(titleLines, titleSize) - DESCRIPTION_GAP) /
        (descriptionSize * DESCRIPTION_LINE_HEIGHT)
    );
    description = truncate(
      description,
      charsFor(descriptionLines, descriptionSize, SANS_CHAR)
    );
  }

  // Blur the artwork behind the text only when its lines reach across
  // towards the artwork.
  const widestLine = Math.max(
    Math.min(title.length, charsPerLine(titleSize, SERIF_CHAR)) *
      titleSize *
      SERIF_CHAR,
    Math.min(description.length, charsPerLine(descriptionSize, SANS_CHAR)) *
      descriptionSize *
      SANS_CHAR
  );

  // Applied last so the invisible joiners do not skew the length estimates.
  return {
    title: keepTermsTogether(title),
    titleSize,
    titleLines,
    description: keepTermsTogether(description),
    descriptionSize,
    descriptionLines: Math.max(1, descriptionLines),
    blurBehindText: widestLine > 560,
  };
}
