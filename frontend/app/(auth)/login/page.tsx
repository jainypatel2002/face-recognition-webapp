import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <AuthShell
      badge="Private operator access"
      title="Secure face recognition for personal, consented use."
      description="Enroll approved people, run live mobile scans, and review each decision with audit logs and liveness gating."
    >
      <LoginForm />
    </AuthShell>
  );
}
