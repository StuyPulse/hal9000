/**
 * Fixed messages for /auth/login?error=<code>. Only codes are ever placed in the
 * URL, so a crafted link cannot make the sign-in page display arbitrary text.
 */
export const LOGIN_ERROR_MESSAGES = {
  oauth_failed: "Google sign-in could not be completed. Please try again.",
  reset_link_invalid: "That password-reset link is invalid or expired. Request a new one.",
  unauthorized_account: "Use an authorized account to access HAL9000.",
  invite_link_invalid:
    "That invitation or confirmation link is invalid or expired. Ask an admin to send a new invitation, or sign in.",
} as const;

export type LoginErrorCode = keyof typeof LOGIN_ERROR_MESSAGES;

export const GENERIC_LOGIN_ERROR = "Sign-in could not be completed. Please try again.";

/** Returns undefined when there is no error, a fixed message for known codes, and a generic message otherwise. */
export function loginErrorMessage(code: string | null | undefined) {
  if (!code) return undefined;
  return Object.hasOwn(LOGIN_ERROR_MESSAGES, code)
    ? LOGIN_ERROR_MESSAGES[code as LoginErrorCode]
    : GENERIC_LOGIN_ERROR;
}
