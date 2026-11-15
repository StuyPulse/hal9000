import Link from "next/link";
import { AppShell, PageHeader } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext, viewerCanManage } from "@/lib/viewer-context";
import { DeleteEventForm, EventCreateForm, EventDateTile, SetActiveEventForm, TbaImportForm } from "@/components/admin-forms";
import { LocalDateTime } from "@/components/local-date-time";
import { redirect } from "next/navigation";

export default async function EventsPage() {
  const [viewer, supabase] = await Promise.all([getViewerContext(), createClient()]);
  if (!viewerCanManage(viewer)) redirect("/dashboard");
  const { data: events } = await supabase.from("events").select("id,name,event_key,starts_at,ends_at,status,is_manual,tba_last_synced_at").order("starts_at", { ascending: false });
  const list = events ?? [];
  const active = list.find((event) => event.status === "active");
  const subtitle = `${list.length} event${list.length === 1 ? "" : "s"}${active ? ` · ${active.name} is active` : " · none active"}`;
  return <AppShell active="Events"><PageHeader eyebrow={subtitle} title="Events"/>
    <div className="adm-split">
      <section id="event-list" className="card adm-events">
        <div className="card-head adm-head"><h2>All events</h2>{list.length > 0 && <span className="adm-count">{list.length}</span>}</div>
        {list.length ? <div className="adm-event-list">{list.map((event) => {
          const isActive = event.status === "active";
          return <div id={`event-${event.event_key}`} className={`adm-event-row${isActive ? " is-active" : ""}`} key={event.id}>
            <EventDateTile value={event.starts_at}/>
            <div className="adm-event-copy">
              <div className="adm-event-name"><Link href={`/events/${event.event_key}/matches`}>{event.name}</Link>{isActive && <span className="tag live"><span className="online" aria-hidden="true"/>Active</span>}{event.is_manual && <span className="tag">Manual</span>}</div>
              <div className="adm-event-meta">
                {!event.is_manual && <code>{event.event_key}</code>}
                <span>{event.starts_at ? <LocalDateTime value={event.starts_at} format="date"/> : "Dates pending"}</span>
                <span>{event.is_manual ? "Managed here" : event.tba_last_synced_at ? <>Synced <LocalDateTime value={event.tba_last_synced_at}/></> : "Not synced yet"}</span>
              </div>
            </div>
            <div className="row-actions adm-event-actions"><Link className="button secondary" href={`/events/${event.event_key}/matches`}>Open</Link><SetActiveEventForm eventId={event.id} active={isActive}/><DeleteEventForm eventId={event.id} eventName={event.name}/></div>
          </div>;
        })}</div> : <div className="adm-none-block"><strong>No events yet</strong><p className="muted">Import one from TBA or create a manual event to get started.</p><a className="button" href="#import-tba-event">Import from TBA</a></div>}
      </section>
      <aside className="adm-side">
        <section id="import-tba-event" className="card adm-form-card"><div className="adm-card-title"><h2>Import from TBA</h2><p className="muted">Adds or refreshes teams and the schedule. Then set it active so scouts see it.</p></div><TbaImportForm/></section>
        <EventCreateForm/>
      </aside>
    </div>
  </AppShell>;
}
