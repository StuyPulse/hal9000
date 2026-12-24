import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import { Sidebar } from "./sidebar";
import { LiveEventSync } from "./live-event-sync";
import { BackButton } from "./back-button";
import { GlobalSearch } from "./global-search";
import { getNavigationSearchData } from "@/lib/navigation-data";
import { canManageEmailAccess } from "@/lib/auth/email-access";
import Link from "next/link";

export async function AppShell({
  children,
  active = "Dashboard",
}: {
  children: React.ReactNode;
  active?: string;
}) {
  const viewer = await getViewerContext();
  const activeEvent = viewer?.activeEvent;
  const canManage = viewerCanManage(viewer);
  const emailAccess = viewer ? await canManageEmailAccess() : false;
  // Without an active event, event pages have nowhere to go, so their links lead to choosing one.
  const eventHref = activeEvent ? `/events/${activeEvent.event_key}` : null;
  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <LiveEventSync active={Boolean(activeEvent)} />
      <Sidebar
        active={active}
        canManage={canManage}
        canManageEmailAccess={emailAccess}
        eventHref={eventHref}
        eventName={activeEvent?.name ?? null}
        eventLink={canManage ? "/events#event-list" : null}
      />
      <main className="main" id="main-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

export async function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: React.ReactNode;
}) {
  const viewer = await getViewerContext();
  const activeEvent = viewer?.activeEvent;
  const { events: searchEvents, teams: searchTeams } = await getNavigationSearchData(
    viewer?.organizationId ?? null,
    activeEvent?.id ?? null,
  );
  const visibleEyebrow = eyebrow && eyebrow !== activeEvent?.name ? eyebrow : null;
  // Phones have no sidebar, so the header names the active event there.
  const canManage = viewerCanManage(viewer);
  return (
    <header className="topbar">
      <div className="topbar-title">
        <BackButton />
        <div className="topbar-heading">
          <h1>{title.replace(/\.$/, "")}</h1>
          {visibleEyebrow && <div className="eyebrow">{visibleEyebrow}</div>}
          {activeEvent && !visibleEyebrow && (
            <div className="topbar-event">
              {canManage ? <Link href="/events#event-list">{activeEvent.name}</Link> : activeEvent.name}
            </div>
          )}
        </div>
      </div>
      <div className="topbar-actions">
        <GlobalSearch eventKey={activeEvent?.event_key ?? null} teams={searchTeams} events={searchEvents} />
        {children}
      </div>
    </header>
  );
}
