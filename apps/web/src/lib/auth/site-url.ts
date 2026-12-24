/** Thrown when auth emails would otherwise link to the wrong host. */
export class SiteUrlError extends Error {}

export const SITE_URL_MISSING_MESSAGE =
  "This site’s public URL (NEXT_PUBLIC_SITE_URL) is not configured, so email links can’t be sent. Ask an admin to set it.";

/**
 * Origin used in auth email links (sign-up confirmation, password reset, invites).
 * Fails closed outside local development: a missing value would otherwise send
 * users to http://localhost:3000 from production emails.
 */
export function siteOrigin(
  siteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
) {
  const configured = siteUrl?.trim();
  if (!configured) {
    if (nodeEnv === "development") return "http://localhost:3000";
    throw new SiteUrlError(SITE_URL_MISSING_MESSAGE);
  }
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new SiteUrlError(SITE_URL_MISSING_MESSAGE);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SiteUrlError(SITE_URL_MISSING_MESSAGE);
  return url.origin;
}
