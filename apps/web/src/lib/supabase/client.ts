import { createBrowserClient } from "@supabase/ssr";

const SIGN_IN_WAIT_MS = 8_000;
const DATA_WAIT_MS = 15_000;

/** Wi-Fi that accepts a request and never answers would otherwise hold a sign-in refresh, and every
 * save waiting on it, open forever. Photo uploads are left alone because they can be slow and healthy. */
const timedFetch: typeof fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const wait = url.includes("/auth/v1/") ? SIGN_IN_WAIT_MS : url.includes("/rest/v1/") ? DATA_WAIT_MS : 0;
  if (!wait) return fetch(input, init);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init?.signal?.aborted) abort();
  else init?.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, wait);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    init?.signal?.removeEventListener("abort", abort);
  }
};

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { global: { fetch: timedFetch } },
  );
}
