"use client";

import Link from "next/link";
import { startTransition, useState } from "react";
import { useRouter } from "next/navigation";

import { AuthNotice } from "@/components/auth/auth-notice";
import {
  DUPLICATE_SIGNUP_MESSAGE,
  MIN_PASSWORD_LENGTH,
  type SignupFormValues,
  type SignupResponse,
  type SignupValidationErrors,
  hasSignupValidationErrors,
  validateSignupInput,
} from "@/lib/auth/signup";
import { ApiError, apiClient } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }

  return (
    <p id={id} className="text-sm text-rose-700 dark:text-rose-200">
      {message}
    </p>
  );
}

const initialValues: SignupFormValues = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: "",
};

export function SignupForm() {
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState<SignupValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationState, setConfirmationState] = useState<Extract<SignupResponse, { status: "needs_confirmation" }> | null>(null);
  const [busy, setBusy] = useState(false);

  function updateValue(field: keyof SignupFormValues, value: string) {
    setValues((current) => ({
      ...current,
      [field]: value,
    }));
    setFieldErrors((current) => {
      if (!current[field]) {
        return current;
      }

      return {
        ...current,
        [field]: undefined,
      };
    });
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors = validateSignupInput(values);
    if (hasSignupValidationErrors(validationErrors)) {
      setFieldErrors(validationErrors);
      setFormError("Please correct the highlighted fields.");
      return;
    }

    setBusy(true);
    setFieldErrors({});
    setFormError(null);
    setConfirmationState(null);

    try {
      const response = await apiClient.post<SignupResponse>("/auth/signup", values);

      if (response.status === "needs_confirmation") {
        setConfirmationState(response);
        setValues((current) => ({
          ...current,
          password: "",
          confirmPassword: "",
        }));
        return;
      }

      startTransition(() => router.replace(response.redirectTo));
    } catch (requestError) {
      const apiError = requestError instanceof ApiError ? requestError : null;
      const details =
        apiError && typeof apiError.details === "object" && apiError.details
          ? (apiError.details as { fieldErrors?: SignupValidationErrors })
          : null;

      if (details?.fieldErrors) {
        setFieldErrors(details.fieldErrors);
      }

      const message =
        requestError instanceof Error ? requestError.message : "Unable to create your account.";

      if (message === DUPLICATE_SIGNUP_MESSAGE) {
        setFieldErrors((current) => ({
          ...current,
          email: message,
        }));
      }

      setFormError(message);
    } finally {
      setBusy(false);
    }
  }

  if (confirmationState) {
    return (
      <Card>
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
            Confirm your email
          </p>
          <h2 className="mt-2 text-3xl font-semibold text-foreground">Check your inbox</h2>
        </CardHeader>
        <CardContent className="space-y-4">
          <AuthNotice variant="success">{confirmationState.message}</AuthNotice>
          <div className="rounded-2xl border border-border/80 bg-muted/70 p-4 text-sm text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-foreground">{confirmationState.email}</p>
            <p className="mt-2">
              New public signups are created as <span className="font-semibold">operator</span> accounts.
              After confirming your email, sign in to reach the dashboard.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/login" className="flex-1">
              <Button className="w-full">Go to sign in</Button>
            </Link>
            <Button
              className="flex-1"
              variant="secondary"
              onClick={() => {
                setConfirmationState(null);
                setFormError(null);
              }}
            >
              Use a different email
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Create account</p>
        <h2 className="mt-2 text-3xl font-semibold text-foreground">Start as an operator</h2>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <div className="grid gap-2">
            <Label htmlFor="full-name">Full name</Label>
            <Input
              id="full-name"
              autoComplete="name"
              value={values.fullName}
              onChange={(event) => updateValue("fullName", event.target.value)}
              aria-invalid={Boolean(fieldErrors.fullName)}
              aria-describedby={fieldErrors.fullName ? "full-name-error" : undefined}
            />
            <FieldError id="full-name-error" message={fieldErrors.fullName} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="signup-email">Email</Label>
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={(event) => updateValue("email", event.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
            />
            <FieldError id="signup-email-error" message={fieldErrors.email} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="signup-password">Password</Label>
            <Input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              value={values.password}
              onChange={(event) => updateValue("password", event.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "signup-password-error signup-password-hint" : "signup-password-hint"}
            />
            <p id="signup-password-hint" className="text-sm text-slate-500">
              Use at least {MIN_PASSWORD_LENGTH} characters with uppercase, lowercase, and a number.
            </p>
            <FieldError id="signup-password-error" message={fieldErrors.password} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="confirm-password">Confirm password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={values.confirmPassword}
              onChange={(event) => updateValue("confirmPassword", event.target.value)}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={fieldErrors.confirmPassword ? "confirm-password-error" : undefined}
            />
            <FieldError id="confirm-password-error" message={fieldErrors.confirmPassword} />
          </div>
          <div className="rounded-2xl border border-border/80 bg-muted/70 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
            Public signups always start with the <span className="font-semibold text-foreground">operator</span>{" "}
            role. Admin access must be promoted separately.
          </div>
          {formError ? <AuthNotice variant="error">{formError}</AuthNotice> : null}
          <Button className="w-full" type="submit" disabled={busy}>
            {busy ? "Creating account..." : "Create account"}
          </Button>
          <p className="text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
