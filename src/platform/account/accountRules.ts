import type { User } from "@supabase/supabase-js";

export const DISPLAY_NAME_MAX_LENGTH = 24;
export const PASSWORD_MIN_LENGTH = 6;

/** Trim an account display name without silently changing its length. */
export function normalizeDisplayName(value: string): string {
  return value.trim();
}

/** Validate the public name used by future ranking submissions. */
export function validateDisplayName(value: string): "required" | "tooLong" | null {
  const name = normalizeDisplayName(value);
  if (!name) return "required";
  if (name.length > DISPLAY_NAME_MAX_LENGTH) return "tooLong";
  return null;
}

/** Validate a signed-in password change before contacting the auth service. */
export function validatePasswordChange(
  currentPassword: string,
  newPassword: string,
  confirmation: string,
): "currentRequired" | "tooShort" | "mismatch" | null {
  if (!currentPassword) return "currentRequired";
  if (newPassword.length < PASSWORD_MIN_LENGTH) return "tooShort";
  if (newPassword !== confirmation) return "mismatch";
  return null;
}

/** Derive a safe fallback name from the signed-in account metadata. */
export function fallbackDisplayName(user: User | null): string {
  if (!user) return "";
  const metadata = user.user_metadata as Record<string, unknown>;
  const fullName = typeof metadata["full_name"] === "string" ? metadata["full_name"] : "";
  const name = typeof metadata["name"] === "string" ? metadata["name"] : "";
  const emailName = user.email?.split("@")[0] ?? "";
  return (fullName || name || emailName || "Jugador").trim().slice(0, DISPLAY_NAME_MAX_LENGTH);
}

/** Return whether the account has an email/password identity. */
export function hasPasswordIdentity(user: User): boolean {
  const metadata = user.app_metadata as Record<string, unknown>;
  const providers = Array.isArray(metadata["providers"]) ? metadata["providers"] : [];
  return metadata["provider"] === "email" || providers.includes("email");
}

/** Accept only local paths for post-sign-in navigation. */
export function safeReturnPath(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : null;
}
