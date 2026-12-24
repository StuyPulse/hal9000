import { Plus, Trash2 } from "lucide-react";
import { AppSelect } from "@/components/app-select";

/** One breakage while the form is open. `tag` is one of the given tags, or the "Other" tag with `otherIssue` as free text. */
export type BreakageIssue = { id: string; timestamp: string; tag: string; otherIssue: string };
/** Saved shape in the report payload. */
export type SavedBreakageIssue = { timestamp: string; issue: string | null };

const OTHER = "Other";
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export const emptyBreakageIssue = (): BreakageIssue => ({
  id: crypto.randomUUID(),
  timestamp: "",
  tag: "",
  otherIssue: "",
});

/** "m:ss" match time, or "" when nothing was typed. */
export function normalizeMatchTimestamp(value: string) {
  const [rawMinutes = "", rawSeconds = ""] = value.split(":");
  const minutes = rawMinutes.replace(/\D/g, "").slice(0, 1);
  const seconds = rawSeconds.replace(/\D/g, "").slice(0, 2);
  if (!minutes && !seconds) return "";
  return `${minutes || "0"}:${String(Math.min(59, Number(seconds || 0))).padStart(2, "0")}`;
}

/** Issues saved in a payload (or the older single break_tag/break_timestamp pair), ready to edit. */
export function initialBreakageIssues(
  payload: Record<string, unknown>,
  tags: readonly string[],
): BreakageIssue[] {
  const saved = Array.isArray(payload.breakage_issues) ? payload.breakage_issues : [];
  const issues = saved.map((value) => {
    const issue = asRecord(value);
    const issueText = typeof issue.issue === "string" ? issue.issue : "";
    const tag = tags.includes(issueText) ? issueText : issueText ? OTHER : "";
    return {
      id: crypto.randomUUID(),
      timestamp: typeof issue.timestamp === "string" ? normalizeMatchTimestamp(issue.timestamp) : "",
      tag,
      otherIssue: tag === OTHER ? issueText : "",
    };
  });
  if (issues.length) return issues;
  const legacyIssue = typeof payload.break_tag === "string" ? payload.break_tag : "";
  const legacyTimestamp =
    typeof payload.break_timestamp === "string" ? normalizeMatchTimestamp(payload.break_timestamp) : "";
  if (!legacyIssue && !legacyTimestamp) return [];
  const tag = tags.includes(legacyIssue) ? legacyIssue : legacyIssue ? OTHER : "";
  return [
    {
      id: crypto.randomUUID(),
      timestamp: legacyTimestamp,
      tag,
      otherIssue: tag === OTHER ? legacyIssue : "",
    },
  ];
}

/** The issues to save: blank rows dropped, "Other" replaced by its description. */
export function savedBreakageIssues(issues: readonly BreakageIssue[]): SavedBreakageIssue[] {
  return issues
    .map(({ timestamp, tag, otherIssue }) => ({
      timestamp: normalizeMatchTimestamp(timestamp),
      issue: tag === OTHER ? otherIssue.trim() || OTHER : tag || null,
    }))
    .filter((issue) => issue.timestamp || issue.issue);
}

function MatchTimestampInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [minutes = "", seconds = ""] = value.split(":");
  const update = (nextMinutes: string, nextSeconds: string) =>
    onChange(nextMinutes || nextSeconds ? `${nextMinutes}:${nextSeconds}` : "");
  const finish = () => onChange(normalizeMatchTimestamp(value));
  return (
    <div className="match-timestamp" aria-label="Breakage timestamp">
      <input
        aria-label="Breakage minute"
        value={minutes}
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={1}
        onChange={(event) => update(event.currentTarget.value.replace(/\D/g, "").slice(0, 1), seconds)}
        onBlur={finish}
        placeholder="0"
      />
      <span aria-hidden="true">:</span>
      <input
        aria-label="Breakage seconds"
        value={seconds}
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        onChange={(event) => update(minutes, event.currentTarget.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={finish}
        placeholder="00"
      />
    </div>
  );
}

/**
 * "Robot broke" switch with a list of issues, each with an optional match
 * time and a tag from `tags`. A tag named "Other" asks for a description.
 * Turning the switch on with no issues adds a blank one.
 */
export function BreakageBlock({
  broke,
  onBrokeChange,
  issues,
  onIssuesChange,
  tags,
  id = "breakage-section",
}: {
  broke: boolean;
  onBrokeChange: (broke: boolean) => void;
  issues: readonly BreakageIssue[];
  onIssuesChange: (update: (current: BreakageIssue[]) => BreakageIssue[]) => void;
  tags: readonly string[];
  id?: string;
}) {
  const setIssue = (issueId: string, change: Partial<BreakageIssue>) =>
    onIssuesChange((current) => current.map((item) => (item.id === issueId ? { ...item, ...change } : item)));
  const toggle = (next: boolean) => {
    onBrokeChange(next);
    if (next && !issues.length) onIssuesChange(() => [emptyBreakageIssue()]);
  };
  return (
    <div className={`sc-section${broke ? " broke" : ""}`} id={id}>
      <h2 className="sc-section-title">Breakage</h2>
      <label className="sc-switch warn">
        <input type="checkbox" checked={broke} onChange={(event) => toggle(event.target.checked)} />
        <span>Robot broke or was disabled</span>
      </label>
      {broke && (
        <div className="sc-reveal breakage-issues">
          {issues.map((issue, index) => (
            <div className="sc-issue" key={issue.id}>
              <div className="sc-issue-head">
                <strong>Issue {index + 1}</strong>
                {issues.length > 1 && (
                  <button
                    type="button"
                    className="sc-icon-button"
                    aria-label={`Remove issue ${index + 1}`}
                    onClick={() =>
                      onIssuesChange((current) => current.filter((item) => item.id !== issue.id))
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <div className="sc-fields">
                <div className="field">
                  <label>When (optional)</label>
                  <MatchTimestampInput
                    value={issue.timestamp}
                    onChange={(timestamp) => setIssue(issue.id, { timestamp })}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`break-issue-${issue.id}`}>What broke</label>
                  <AppSelect
                    id={`break-issue-${issue.id}`}
                    ariaLabel="Breakage issue"
                    value={issue.tag}
                    onValueChange={(value) => setIssue(issue.id, { tag: value })}
                    options={[
                      { value: "", label: "Choose an issue…" },
                      ...tags.map((item) => ({ value: item, label: item })),
                    ]}
                  />
                </div>
                {issue.tag === OTHER && (
                  <div className="field">
                    <label htmlFor={`break-other-${issue.id}`}>Describe it</label>
                    <input
                      id={`break-other-${issue.id}`}
                      type="text"
                      value={issue.otherIssue}
                      onChange={(event) => setIssue(issue.id, { otherIssue: event.target.value })}
                      placeholder="e.g. chain came off"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
          <button
            type="button"
            className="button secondary sc-add"
            onClick={() => onIssuesChange((current) => [...current, emptyBreakageIssue()])}
          >
            <Plus size={16} aria-hidden="true" />
            Add another issue
          </button>
        </div>
      )}
    </div>
  );
}
