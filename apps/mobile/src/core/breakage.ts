import type { Payload } from "./types";

export function normalizeMatchTimestamp(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.includes(":")) {
    // Typed without a colon: "120" means 1:20 and "45" means 0:45, never 1:00 or 4:00.
    const digits = trimmed.replace(/\D/g, "").slice(0, 3);
    if (!digits) return "";
    const total =
      digits.length <= 2
        ? Number(digits)
        : Number(digits.slice(0, -2)) * 60 + Math.min(59, Number(digits.slice(-2)));
    const minutes = Math.min(9, Math.floor(total / 60)),
      seconds = minutes === 9 && total >= 600 ? 59 : total % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }
  const [rawMinutes = "", rawSeconds = ""] = trimmed.split(":");
  const minutes = rawMinutes.replace(/\D/g, "").slice(-1),
    seconds = rawSeconds.replace(/\D/g, "").slice(0, 2);
  return !minutes && !seconds
    ? ""
    : `${minutes || "0"}:${String(Math.min(59, Number(seconds || 0))).padStart(2, "0")}`;
}
export function initialBreakageIssues(payload: Payload): { timestamp: string; issue: string | null }[] {
  const saved = Array.isArray(payload.breakage_issues) ? payload.breakage_issues : [];
  const items = saved.map((value) => {
    const item = value as Record<string, unknown>;
    return {
      timestamp: normalizeMatchTimestamp(String(item.timestamp ?? "")),
      issue: typeof item.issue === "string" ? item.issue : null,
    };
  });
  if (items.length) return items;
  return payload.break_tag || payload.break_timestamp
    ? [
        {
          timestamp: normalizeMatchTimestamp(String(payload.break_timestamp ?? "")),
          issue: typeof payload.break_tag === "string" ? payload.break_tag : null,
        },
      ]
    : [];
}
