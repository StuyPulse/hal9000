/** Reads one stored row, and replaces it only if it still holds the text that was read. */
export type RowAccess = {
  read: () => Promise<string | null>;
  /** True when the row was replaced; false when something else changed it first. */
  replace: (previous: string, next: string) => Promise<boolean>;
};

/**
 * Changes a stored row without a transaction. An exclusive SQLite transaction opens a second
 * connection, which fails with "database is locked" whenever a report is being saved at the
 * same moment. Comparing with the text that was read keeps a newer edit just as safely.
 */
export async function swapRow<T>(row: RowAccess, change: (latest: T) => T): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const previous = await row.read();
    if (previous === null) return;
    if (await row.replace(previous, JSON.stringify(change(JSON.parse(previous) as T)))) return;
  }
  throw Error("This device was busy saving. Try again in a moment.");
}
