import type { User, UserRole } from "@/lib/types";

export const MIN_PASSWORD_LENGTH = 10;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SignupFormValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface NormalizedSignupInput extends SignupFormValues {
  email: string;
  fullName: string;
}

export type SignupValidationErrors = Partial<Record<keyof SignupFormValues, string>>;

export type SignupResponse =
  | {
      status: "signed_in";
      redirectTo: string;
      user: User;
    }
  | {
      status: "needs_confirmation";
      email: string;
      message: string;
      redirectTo: string;
    };

export const DUPLICATE_SIGNUP_MESSAGE =
  "An account for this email may already exist. Try signing in or reset the password if you already registered.";

export function normalizeSignupInput(values: SignupFormValues): NormalizedSignupInput {
  return {
    fullName: values.fullName.trim(),
    email: values.email.trim().toLowerCase(),
    password: values.password,
    confirmPassword: values.confirmPassword,
  };
}

export function getPasswordValidationMessage(password: string) {
  if (!password) {
    return "Password is required.";
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (!/[A-Z]/.test(password)) {
    return "Include at least one uppercase letter.";
  }

  if (!/[a-z]/.test(password)) {
    return "Include at least one lowercase letter.";
  }

  if (!/\d/.test(password)) {
    return "Include at least one number.";
  }

  return null;
}

export function validateSignupInput(values: SignupFormValues): SignupValidationErrors {
  const normalized = normalizeSignupInput(values);
  const errors: SignupValidationErrors = {};

  if (!normalized.fullName) {
    errors.fullName = "Full name is required.";
  } else if (normalized.fullName.length < 2) {
    errors.fullName = "Enter the name you want shown in the app.";
  }

  if (!normalized.email) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(normalized.email)) {
    errors.email = "Enter a valid email address.";
  }

  const passwordMessage = getPasswordValidationMessage(normalized.password);
  if (passwordMessage) {
    errors.password = passwordMessage;
  }

  if (!normalized.confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (normalized.password !== normalized.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

export function hasSignupValidationErrors(errors: SignupValidationErrors) {
  return Object.values(errors).some(Boolean);
}

export function getPostAuthRedirectPath(_role?: UserRole) {
  return "/dashboard";
}

export function isExistingAccountSignupResult(user: { identities?: unknown[] | null } | null | undefined) {
  return Array.isArray(user?.identities) && user.identities.length === 0;
}
