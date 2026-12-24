import assert from "node:assert/strict";
import test from "node:test";
import { GENERIC_LOGIN_ERROR, LOGIN_ERROR_MESSAGES, loginErrorMessage } from "./login-errors";
import { SiteUrlError, siteOrigin } from "./site-url";
import { confirmDestination, confirmFailureCode, parseConfirmLink } from "./confirm-link";

test("login error codes map to fixed messages and unknown text is never echoed", () => {
  assert.equal(loginErrorMessage("reset_link_invalid"), LOGIN_ERROR_MESSAGES.reset_link_invalid);
  assert.equal(loginErrorMessage("Your account is locked. Call 555-0100."), GENERIC_LOGIN_ERROR);
  assert.equal(loginErrorMessage("toString"), GENERIC_LOGIN_ERROR);
  assert.equal(loginErrorMessage(null), undefined);
  assert.equal(loginErrorMessage(""), undefined);
});

test("site origin uses the configured URL and strips paths", () => {
  assert.equal(siteOrigin("https://hal9000.stuypulse.com/", "production"), "https://hal9000.stuypulse.com");
  assert.equal(
    siteOrigin(" https://hal9000.stuypulse.com/app ", "production"),
    "https://hal9000.stuypulse.com",
  );
});

test("site origin falls back to localhost only in development", () => {
  assert.equal(siteOrigin(undefined, "development"), "http://localhost:3000");
  assert.throws(() => siteOrigin(undefined, "production"), SiteUrlError);
  assert.throws(() => siteOrigin("", "test"), SiteUrlError);
  assert.throws(() => siteOrigin("not a url", "development"), SiteUrlError);
  assert.throws(() => siteOrigin("javascript:alert(1)", "production"), SiteUrlError);
});

test("invite links with fragment tokens become a browser session", () => {
  const link = parseConfirmLink(
    "#access_token=a.b.c&refresh_token=r1&expires_in=3600&token_type=bearer&type=invite",
    "",
  );
  assert.deepEqual(link, { kind: "session", accessToken: "a.b.c", refreshToken: "r1", type: "invite" });
  assert.equal(confirmDestination(link.type), "/auth/reset-password");
});

test("token-hash links verify through OTP and unknown types are rejected", () => {
  assert.deepEqual(parseConfirmLink("", "?token_hash=abc&type=recovery"), {
    kind: "otp",
    tokenHash: "abc",
    type: "recovery",
  });
  assert.equal(parseConfirmLink("", "?token_hash=abc&type=bogus").kind, "invalid");
  assert.equal(confirmDestination("signup"), "/scout/match");
});

test("expired or empty links fail to fixed login error codes", () => {
  const expired = parseConfirmLink(
    "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid&type=invite",
    "",
  );
  assert.equal(expired.kind, "invalid");
  assert.equal(confirmFailureCode(expired.type), "invite_link_invalid");
  assert.equal(parseConfirmLink("", "").kind, "invalid");
  assert.equal(confirmFailureCode("recovery"), "reset_link_invalid");
});
