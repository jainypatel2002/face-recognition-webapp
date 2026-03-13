import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import envManifest from "../lib/env-manifest.json" with { type: "json" };

const require = createRequire(import.meta.url);
const { loadEnvConfig, updateInitialEnv } = require("@next/env");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const frontendDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(frontendDir, "..");
const frontendEnvPath = path.join(frontendDir, ".env.local");
const frontendEnvExamplePath = path.join(frontendDir, ".env.example");
const repoRootEnvPath = path.join(repoRoot, ".env.local");
const FRONTEND_ENV_LABEL = "frontend/.env.local";
const FRONTEND_ENV_EXAMPLE_LABEL = "frontend/.env.example";
const REPO_ROOT_ENV_LABEL = ".env.local";

const ENV_GROUPS = [
  {
    key: "publicSupabase",
    label: "public Supabase env",
    impact: "auth, protected route checks, and browser Supabase access",
  },
  {
    key: "serverSupabase",
    label: "server Supabase env",
    impact: "server-side Supabase admin reads and writes",
  },
  {
    key: "recognitionService",
    label: "recognition service env",
    impact: "enrollment and scan API routes",
  },
];

function getMissingKeys(keys) {
  return keys.filter((key) => !process.env[key]?.trim());
}

function getGroupKeys(groupKey) {
  return Object.entries(envManifest)
    .filter(([, details]) => details.group === groupKey)
    .map(([name]) => name);
}

export function formatMissingEnvMessage(name) {
  const details = envManifest[name];
  const lines = [
    `Missing ${name}.`,
    `Create or update ${FRONTEND_ENV_LABEL} by copying ${FRONTEND_ENV_EXAMPLE_LABEL}.`,
  ];

  if (details) {
    lines.push(details.howToGet);
    lines.push(`This value is required for ${details.requiredFor}.`);
  }

  lines.push("Restart the dev server after updating env files.");

  return lines.join("\n");
}

export function loadFrontendAppEnv({ dev = process.env.NODE_ENV !== "production" } = {}) {
  const frontendResult = loadEnvConfig(frontendDir, dev, console);
  updateInitialEnv(frontendResult.parsedEnv ?? {});

  let usedRepoRootFallback = false;

  if (repoRoot !== frontendDir && fs.existsSync(repoRootEnvPath)) {
    const missingBeforeFallback = Object.keys(envManifest).filter((key) => !process.env[key]?.trim());

    if (missingBeforeFallback.length > 0) {
      loadEnvConfig(repoRoot, dev, console, true);
      usedRepoRootFallback = missingBeforeFallback.some((key) => Boolean(process.env[key]?.trim()));
    }
  }

  const missingGroups = ENV_GROUPS.map((group) => {
    const keys = getGroupKeys(group.key);
    return {
      ...group,
      missingKeys: getMissingKeys(keys),
    };
  }).filter((group) => group.missingKeys.length > 0);

  return {
    frontendDir,
    frontendEnvExamplePath,
    frontendEnvPath,
    missingGroups,
    repoRootEnvPath,
    usedRepoRootFallback,
  };
}

export function printFrontendEnvWarnings(status) {
  if (status.usedRepoRootFallback) {
    console.warn(
      `[env] Loaded missing Next.js env values from ${REPO_ROOT_ENV_LABEL}. Preferred location: ${FRONTEND_ENV_LABEL}.`,
    );
  }

  for (const group of status.missingGroups) {
    console.warn(
      `[env] Missing ${group.label}: ${group.missingKeys.join(", ")}. Update ${FRONTEND_ENV_LABEL} from ${FRONTEND_ENV_EXAMPLE_LABEL}. These values are required for ${group.impact}.`,
    );
  }
}
