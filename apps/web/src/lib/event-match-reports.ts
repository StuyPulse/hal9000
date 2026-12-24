// PostgREST caps every response at 1,000 rows, so an event's submitted match
// reports are read page by page. A stable order keeps pages from overlapping
// or skipping rows while reports are being submitted.
export async function getCompleteEventMatchReports(supabase: any, eventId: string) {
  const rows: any[] = [];
  const pageSize = 1_000;
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await supabase
      .from("scouting_entries")
      .select("id,team_id,match_id,payload,matches(id,match_type)")
      .eq("event_id", eventId)
      .eq("entry_type", "match")
      .eq("status", "submitted")
      .order("id")
      .range(start, start + pageSize - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < pageSize) return rows;
  }
}
