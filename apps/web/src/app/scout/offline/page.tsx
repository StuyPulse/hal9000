import { AppShell, PageHeader } from "@/components/app-shell";
import { OfflineQueuePanel } from "@/components/offline-queue-panel";
import { OfflineReadinessPanel } from "@/components/offline-readiness";
import { compareMatchesChronologically, type MatchLabelInput } from "@/lib/match-label";
import { offlineGroups } from "@/lib/offline-pages";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext } from "@/lib/viewer-context";

export default async function OfflineSyncPage() {
  const viewer = await getViewerContext();
  const { data } =
    viewer?.userId && viewer.activeEvent
      ? await (
          await createClient()
        )
          .from("scouting_assignments")
          .select("id,matches!inner(id,event_id,match_number,match_type,tba_match_key,scheduled_at)")
          .eq("scout_user_id", viewer.userId)
          .eq("matches.event_id", viewer.activeEvent.id)
          .neq("status", "complete")
      : { data: [] };
  const rows = (data ?? []) as unknown as { id: string; matches: MatchLabelInput & { id: string } }[];
  const assignments = rows
    .sort((a, b) => compareMatchesChronologically(a.matches, b.matches))
    .map((row) => ({ id: row.id, matchId: row.matches.id }));
  return (
    <AppShell active="Saved on device">
      <PageHeader title="Saved on device" eyebrow="Offline scouting" />
      <OfflineReadinessPanel groups={offlineGroups(assignments, viewer?.activeEvent?.event_key)} />
      <OfflineQueuePanel />
    </AppShell>
  );
}
