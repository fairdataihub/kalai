const { execSync } = require("node:child_process");

function commitSha() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA;
  try {
    return execSync("git rev-parse HEAD").toString().trim();
  } catch {
    return "dev";
  }
}

/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  // The image route reads its fonts and backgrounds from disk.
  outputFileTracingIncludes: {
    "/api/generate": ["./assets/**/*", "./public/*Background.svg"],
  },
  env: {
    RENDER_VERSION: commitSha(),
  },
};
