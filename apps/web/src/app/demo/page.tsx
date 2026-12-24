import { AppShell, PageHeader } from "@/components/app-shell";
import { AdminStat } from "@/components/admin-ui";
import { TeamTag } from "@/components/team-tag";
import { matches, teams } from "@/lib/demo-data";
import Link from "next/link";

const stats: { value: string; label: string; hint: string; percent?: number; tone?: "success" }[] = [
  { value: "27", label: "Reports in", hint: "6 since last match" },
  { value: "94%", label: "Scout coverage", hint: "3 assignments left", percent: 94, tone: "success" },
  { value: "42", label: "Teams here", hint: "All teams imported" },
  { value: "96%", label: "Data reliability", hint: "Across 168 entries", percent: 96 },
];

export default function DemoPage() {
  return (
    <AppShell>
      <div className="demo-banner" role="note">
        <span className="adm-notice-dot" aria-hidden="true" />
        <span>
          Preview with sample data that stays in this browser. <Link href="/auth/login">Sign in</Link> to see
          real event data.
        </span>
      </div>
      <PageHeader eyebrow="Friday · Qualification 18" title="Good morning, PulseCrew" />
      <div className="adm-stats">
        {stats.map((stat) => (
          <AdminStat
            key={stat.label}
            value={stat.value}
            label={stat.label}
            hint={stat.hint}
            percent={stat.percent}
            tone={stat.tone}
          />
        ))}
      </div>
      <div className="demo-grid">
        <section className="card">
          <div className="card-head adm-head">
            <h2>Picklist signal</h2>
            <Link className="link" href="/events/demo/teams">
              Compare teams
            </Link>
          </div>
          <div className="demo-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Team</th>
                  <th className="num">OPR</th>
                  <th className="num">Reliable</th>
                  <th>Tier</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team.number}>
                    <td className="rank">{team.rank}</td>
                    <td>
                      <div className="adm-team-heading">
                        <TeamTag number={team.number} size="sm" />
                        <span>{team.name}</span>
                      </div>
                    </td>
                    <td className="num score">{team.opr}</td>
                    <td className="num">{team.reliability}%</td>
                    <td>
                      <span className="tag">{team.tier}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card">
          <div className="card-head adm-head">
            <h2>Match flow</h2>
            <Link className="link" href="/events/demo/matches">
              Schedule
            </Link>
          </div>
          <div className="demo-matches">
            {matches.map((match) => (
              <div className="demo-match" key={match.number}>
                <div className="demo-match-head">
                  <strong>Q{match.number}</strong>
                  <span>{match.time}</span>
                  <span
                    className={`tag ${match.status === "Live" ? "live" : match.status === "Next" ? "pending" : ""}`}
                  >
                    {match.status}
                  </span>
                </div>
                <div className="demo-match-sides">
                  <div className="team-tag-row">
                    {match.red.split(" · ").map((number) => (
                      <TeamTag key={number} number={number} alliance="red" size="sm" />
                    ))}
                  </div>
                  <span className="demo-vs">vs</span>
                  <div className="team-tag-row">
                    {match.blue.split(" · ").map((number) => (
                      <TeamTag key={number} number={number} alliance="blue" size="sm" />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
