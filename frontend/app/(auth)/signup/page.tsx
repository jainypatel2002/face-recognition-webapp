import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export default function SignupPage() {
  return (
    <AuthShell
      badge="Public operator signup"
      title="Create a secure operator account for private face recognition."
      description="Your account is created in Supabase Auth, linked to a matching profile row, and routed into the protected app without bypassing role or RLS controls."
    >
      <SignupForm />
    </AuthShell>
  );
}
