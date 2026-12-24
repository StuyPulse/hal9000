import type { LoginErrorCode } from "./login-errors";

// Supabase email links arrive in two shapes:
//  - implicit (admin invites): #access_token=…&refresh_token=…&type=invite
//  - token hash (custom email templates): ?token_hash=…&type=invite
// Errors arrive as #error=…&error_code=… or ?error=….
export const CONFIRM_OTP_TYPES = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
] as const;
export type ConfirmOtpType = (typeof CONFIRM_OTP_TYPES)[number];

export type ConfirmLink =
  | { kind: "session"; accessToken: string; refreshToken: string; type: string | null }
  | { kind: "otp"; tokenHash: string; type: ConfirmOtpType }
  | { kind: "invalid"; type: string | null };

export function parseConfirmLink(hash: string, search: string): ConfirmLink {
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  const query = new URLSearchParams(search.replace(/^\?/, ""));
  const type = fragment.get("type") ?? query.get("type");
  if (
    fragment.get("error") ||
    fragment.get("error_code") ||
    fragment.get("error_description") ||
    query.get("error")
  )
    return { kind: "invalid", type };
  const accessToken = fragment.get("access_token");
  const refreshToken = fragment.get("refresh_token");
  if (accessToken && refreshToken) return { kind: "session", accessToken, refreshToken, type };
  const tokenHash = query.get("token_hash");
  if (tokenHash && type && (CONFIRM_OTP_TYPES as readonly string[]).includes(type))
    return { kind: "otp", tokenHash, type: type as ConfirmOtpType };
  return { kind: "invalid", type };
}

/** Invitees and password-recovery links go on to choose a password; everyone else lands in the app. */
export function confirmDestination(type: string | null) {
  return type === "invite" || type === "recovery" ? "/auth/reset-password" : "/scout/match";
}

export function confirmFailureCode(type: string | null): LoginErrorCode {
  return type === "recovery" ? "reset_link_invalid" : "invite_link_invalid";
}
