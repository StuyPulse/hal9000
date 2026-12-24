/** "Nov 15, 9:12 PM": the one way dates with a time are shown in the app. */
export function shortDateTime(value: string | number | Date) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "";
}
