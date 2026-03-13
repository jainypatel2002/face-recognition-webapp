import envManifest from "@/lib/env-manifest.json";

const APP_ENV_FILE = "frontend/.env.local";
const APP_ENV_EXAMPLE_FILE = "frontend/.env.example";
const FALLBACK_HINT =
  "If you already created a repo-root .env.local, either copy it to frontend/.env.local or start the app through the provided npm scripts so the fallback loader can import it.";

type EnvKey = keyof typeof envManifest;

export function formatMissingEnvMessage(name: string) {
  const details = envManifest[name as EnvKey];
  const lines = [
    `Missing ${name}.`,
    `Create or update ${APP_ENV_FILE} by copying ${APP_ENV_EXAMPLE_FILE}.`,
  ];

  if (details) {
    lines.push(details.howToGet);
    lines.push(`This value is required for ${details.requiredFor}.`);
  } else {
    lines.push("Add the missing value to the Next.js env file and restart the app.");
  }

  lines.push(FALLBACK_HINT);
  lines.push("Restart the dev server after updating env files.");

  return lines.join("\n");
}

export function requireEnv(name: string, value: string | undefined) {
  const normalizedValue = value?.trim();

  if (!normalizedValue) {
    throw new Error(formatMissingEnvMessage(name));
  }

  return normalizedValue;
}
