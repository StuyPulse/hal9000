import Link from "next/link";

/** Shown in place of an admin page when the viewer lacks the role. */
export function AccessNeeded({
  title = "Admin access needed",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card adm-empty">
      <span className="adm-empty-mark" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="5" y="11" width="14" height="9" rx="2.5" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
      </span>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      <Link className="button secondary" href="/dashboard">
        Go home
      </Link>
    </section>
  );
}

/** A KPI card: a ring when a percent is given, otherwise a big number, then a label and a hint. */
export function AdminStat({
  value,
  label,
  hint,
  percent,
  tone = "ink",
}: {
  value?: React.ReactNode;
  label: string;
  hint?: React.ReactNode;
  percent?: number;
  tone?: "ink" | "success" | "warning";
}) {
  const p = percent === undefined ? undefined : Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className={`card adm-stat tone-${tone}`}>
      {p !== undefined ? (
        <span className="adm-ring" style={{ "--p": p } as React.CSSProperties} aria-hidden="true">
          <i>{p}%</i>
        </span>
      ) : (
        <span className="adm-stat-num">{value}</span>
      )}
      <div className="adm-stat-copy">
        <strong>
          {label}
          {p !== undefined ? <span className="sr-only"> {p}%</span> : null}
        </strong>
        {hint ? <span>{hint}</span> : null}
      </div>
    </div>
  );
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
