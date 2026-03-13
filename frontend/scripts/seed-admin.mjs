import { createClient } from "@supabase/supabase-js";

import { formatMissingEnvMessage, loadFrontendAppEnv } from "./load-env.mjs";

loadFrontendAppEnv({ dev: process.env.NODE_ENV !== "production" });

function getArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return undefined;
  }
  return process.argv[index + 1];
}

const email = getArg("--email");
const password = getArg("--password");
const fullName = getArg("--full-name") ?? "System Admin";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
  console.error(formatMissingEnvMessage("NEXT_PUBLIC_SUPABASE_URL"));
  process.exit(1);
}

if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
  console.error(formatMissingEnvMessage("SUPABASE_SERVICE_ROLE_KEY"));
  process.exit(1);
}

if (!email || !password) {
  console.error("Usage: npm run seed:admin -- --email admin@example.com --password 'StrongPassword123!' [--full-name 'Admin']");
  process.exit(1);
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

async function ensureUser() {
  const created = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
    },
  });

  if (!created.error && created.data.user) {
    return created.data.user;
  }

  const listed = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (listed.error) {
    throw listed.error;
  }

  const existing = listed.data.users.find((item) => item.email?.toLowerCase() === email.toLowerCase());
  if (!existing) {
    throw created.error;
  }

  const updated = await supabase.auth.admin.updateUserById(existing.id, {
    password,
    email_confirm: true,
    user_metadata: {
      ...(existing.user_metadata ?? {}),
      full_name: fullName,
    },
  });

  if (updated.error || !updated.data.user) {
    throw updated.error;
  }

  return updated.data.user;
}

async function main() {
  const user = await ensureUser();

  const profileWrite = await supabase.from("profiles").upsert(
    {
      id: user.id,
      email,
      role: "admin",
      full_name: fullName,
      is_active: true,
    },
    { onConflict: "id" },
  );

  if (profileWrite.error) {
    throw profileWrite.error;
  }

  console.log(`Admin ready: ${email}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
