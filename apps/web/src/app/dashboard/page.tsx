import { getEventTeamRemaps } from "@/lib/event-team-remaps";
import { eventTeamNumber } from "@/lib/tba-team-identity";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { getViewerContext } from "@/lib/viewer-context";
import { compareMatchesChronologically, matchLabel } from "@/lib/match-label";
import { TeamTag } from "@/components/team-tag";
import { ScheduleOfflineCache } from "@/components/schedule-offline-cache";

export default async function Dashboard() {
  const viewer = await getViewerContext();
  const supabase = await createClient();
  const [{ data: organization }, { count: submissionCount }, { data: assignments }] = viewer?.organizationId && viewer.userId
    ? await Promise.all([
      supabase.from("organizations").select("name").eq("id", viewer.organizationId).maybeSingle(),
      viewer.activeEvent ? supabase.from("scouting_entries").select("id", { count: "exact", head: true }).eq("event_id", viewer.activeEvent.id).eq("status", "submitted") : Promise.resolve({ count: 0 }),
      viewer.activeEvent
        ? supabase.from("scouting_assignments").select("id,status,assignment_type,team_id,matches!inner(id,match_number,match_type,tba_match_key,event_id,status,red_teams,blue_teams),teams(team_number,name)").eq("scout_user_id", viewer.userId).eq("matches.event_id", viewer.activeEvent.id).neq("status", "complete").order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ])
    : [{ data: null }, { count: 0 }, { data: [] }];

  const remaps = await getEventTeamRemaps(viewer?.activeEvent?.id);
  // Match order, not the order assignments were created, so the next one to scout is first.
  const queue = [...(assignments ?? [])].sort((a: any, b: any) => compareMatchesChronologically(a.matches ?? {}, b.matches ?? {})) as any[];
  const allianceOf = (assignment: any) => assignment.matches?.red_teams?.includes(assignment.team_id) ? "red" as const : assignment.matches?.blue_teams?.includes(assignment.team_id) ? "blue" as const : null;
  const scoutHref = (assignment: any) => `/scout/match/${assignment.matches?.id}?assignment=${assignment.id}`;
  const next = queue[0];
  const nextAlliance = next ? allianceOf(next) : null;
  return <AppShell active="Assignments"><ScheduleOfflineCache paths={["/scout/match", "/scout/offline", "/scout/qr", ...(assignments ?? []).slice(0, 24).map((assignment: any) => `/scout/match/${assignment.matches?.id}?assignment=${assignment.id}`)]}/><PageHeader eyebrow={organization?.name ?? "HAL9000"} title={organization ? "Assignments." : "You’re almost ready."}/>
    {!viewer?.organizationId ? <div className="card"><h2>Your account has been created.</h2><p className="muted" style={{marginTop:8,lineHeight:1.6}}>An admin needs to add you to an organization and assign your role before event data becomes visible. This is intentional: access is secured in Supabase RLS, not trusted from the browser.</p><Link className="button" href="/demo" style={{display:"inline-block",marginTop:16}}>View workspace preview</Link></div> : <><div className="grid stats dashboard-stats"><div className="card"><div className="stat-label">Submissions received</div><div className="stat-value">{submissionCount ?? 0}</div><div className="trend">Active event total</div></div></div>{next ? <section className={`next-up ${nextAlliance ?? ""}`} aria-label="Next assignment"><div className="next-up-head"><span>{matchLabel(next.matches ?? {})}</span>{nextAlliance ? <span>{nextAlliance === "red" ? "Red alliance" : "Blue alliance"}</span> : null}</div><div className="next-up-team">{eventTeamNumber(next.teams?.team_number, remaps)}</div><div className="next-up-name">{next.teams?.name}</div><Link className="next-up-start" href={scoutHref(next)}>Start scouting</Link></section> : null}<section className="card section"><div className="card-head"><h2>{next ? "Coming up" : "Your assignments"}</h2><Link className="button secondary" href="/scout/match">Scout a match</Link></div>{queue.length > (next ? 1 : 0) ? queue.slice(next ? 1 : 0).map((assignment: any) => <Link className="list-row assignment-row" key={assignment.id} href={scoutHref(assignment)}><TeamTag number={eventTeamNumber(assignment.teams?.team_number, remaps)} alliance={allianceOf(assignment)}/><div className="assignment-row-text"><strong>{matchLabel(assignment.matches ?? {})}</strong><div className="muted">{assignment.teams?.name}</div></div><span className="tag pending">{assignment.status.replace("_", " ")}</span></Link>) : <p className="muted">{next ? "Nothing else after this one." : "No assignments are currently waiting for you."}</p>}</section></>}
  </AppShell>;
}
