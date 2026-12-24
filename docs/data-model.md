# Data model

All tables are in the `public` schema, have Row Level Security on, and are scoped to an organization either directly (`organization_id`) or through their event or match. Roles come from `organization_members.role`, never from user metadata. The migrations in `supabase/migrations/` are the source of truth; `packages/shared/src/database.types.ts` is generated from them.

Season-specific data (game pieces, scoring places, endgame) is never a column. It lives in JSON payloads, validated by the season modules in `packages/shared/src/seasons/` (see `architecture.md`).

## Organizations and people

| Table | Purpose |
| --- | --- |
| `profiles` | One row per auth user: display, first and last name. Created by a trigger on signup. |
| `organizations`, `organization_members` | Tenant boundary and role (`admin`, `scout`, `global_scout`, `strategist`, `master`, `developer`). |
| `authorized_emails` | Emails allowed to sign up. |
| `member_suspensions` | Suspended members and the role to restore. |
| `content_reports` | Moderation inbox for reported content. Visible to the reporter and admins. |

## Events and schedule

| Table | Purpose |
| --- | --- |
| `events` | Event name, TBA `event_key`, dates, `status` (one `active` event per organization drives the live workspace), `is_manual`, TBA ETags and sync times, and `tba_team_remaps` for B-team aliases. |
| `teams` | Team directory by `team_number`. UUIDs are permanent. |
| `event_teams` | Teams at an event, plus a small robot profile: `drivetrain_type` (`Swerve` or `Tank`) and `shooter_type`, free text up to 60 characters holding the season's main mechanism type. `is_manual` marks teams added by hand so TBA syncs keep them. |
| `matches` | Schedule: `match_type`, `match_number`, `tba_match_key`, red and blue team UUID arrays, scores, and `tba_score_breakdown` (TBA's per-year JSON, read through the season's TBA mapping). |
| `event_global_documents` | One shared Google Docs/Sheets/Slides link per event. |

## Assignments

| Table | Purpose |
| --- | --- |
| `scouting_assignments` | A scout's match and team slot (`objective`, `subjective`, `pit`, `strategist`). Marked complete by a trigger when a submitted report arrives. |
| `prescout_assignments` | Which scout pre-scouts which team at an event. |
| `scout_assignment_rosters`, `scout_assignment_roster_members` | Saved scout groups used to fill assignments. |
| `assignment_clear_snapshots` | Restore point taken before an admin clears an event's assignments. |

## Reports

`scouting_entries` holds every report.

- `id` is a UUID created on the client and never changed. Uploads insert by ID; a duplicate key means the report already arrived.
- `entry_type` is `match`, `pit` or `pre_scout`.
- `form_version` (> 0) identifies the season and form that wrote the payload. `seasonForForm` maps it back to a season.
- `payload` is a JSON object. Shared keys that the database reads: `robot_broke` and `breakage_issues` (breakage alerts), and `manual_match` (`stage`, `label`, `alliance`) for reports on matches that were not in the schedule. Everything else is season-defined.
- `status` is `draft`, `submitted`, `corrected` or `invalid`; `submitted` requires `submitted_at`. `last_edited_by` records corrections.
- `match_id` and `assignment_id` are optional. Manual reports are linked to a scheduled match by trigger once the TBA schedule has a match with that round and number.

Related tables:

| Table | Purpose |
| --- | --- |
| `match_report_sources` | When several reports exist for one team in one match, the one strategists chose to count (`selected_entry_id`), keyed by event, team and a match key (`scheduled:<id>`, `manual:<stage>:<label>` or `report:<id>`). |
| `breakage_slack_notifications` | Outbox for Slack alerts when a submitted match report says the robot broke. |
| `pit_photos` | Pit photo records. Files are in the private `pit-photos` storage bucket and are loaded with signed URLs. |
| `mobile_device_keys` | Public signing keys registered by app devices, used to verify QR relay batches. No private keys are stored. |

## Strategy

| Table | Purpose |
| --- | --- |
| `shared_picklist_rankings` | The event's shared picklist: one row per team with rank, category, tags, note and whether the team has been picked. |
| `picklist_categories`, `picklist_tags` | Organization-wide picklist tiers and tags (name, color, order). |
| `picklist_change_log` | Before and after state for each picklist change. |
| `picklist_view_restrictions` | Members who may not see the shared picklist. |
| `strategy_drawings` | One strategy whiteboard per user per event, stored as JSON strokes. |

## Forms

`form_definitions` stores versioned, admin-editable form schemas (`form_type`, `version`, `schema_json`, `is_active`). The scouting forms do not render from it yet; their fields come from the season module.

## Legacy Phase 1 tables

`match_submissions` and `submission_photos` (private `scouting-photos` bucket) are from the original Phase 1 schema. New reports go to `scouting_entries`; the admin match tools still check `match_submissions` before deleting a match.
