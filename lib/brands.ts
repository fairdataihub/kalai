// Apps and organizations the thumbnail API knows about. Shared by the image
// route and /llms.txt so the two never drift apart.

export type AppTheme = {
  label: string;
  background: string;
  accent: string;
};

export const DEFAULT_THEME: AppTheme = {
  label: "FAIR Data Innovations Hub",
  background: "fairdataihubBackground.svg",
  accent: "#cd329f",
};

export const APPS: Record<string, AppTheme> = {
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

export const ORGS: Record<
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
