import { AppShell, PageHeader } from "@/components/app-shell";
import { OfflineQueuePanel } from "@/components/offline-queue-panel";

export default function OfflineSyncPage() {
  return (
    <AppShell active="Saved on device">
      <PageHeader title="Saved on device" eyebrow="Reports waiting to upload" />
      <OfflineQueuePanel />
    </AppShell>
  );
}
