# Architecture

HAL9000 has one durable submission format shared across all planned clients.

```
Phase 1 web client ──┐
                    ├── Supabase Auth / Postgres / Storage / Realtime
Phase 2 PWA client ─┤
                    └── shared Zod schemas and TypeScript types
Phase 3 Expo app ───┘
```

Every report (match, pit or pre-scout) is one `scouting_entries` row. The client creates its UUID before saving, and that UUID stays the same through local drafts, the web offline queue (IndexedDB), the app's SQLite store, QR relay through a master device, and retries. Uploads insert by that ID; a duplicate-key error means the report already arrived, so the client never creates a replacement.

`apps/web` is the Next.js App Router application, `apps/mobile` is the Expo app, and `packages/shared` holds the code both use: Zod contracts, the QR relay format, generated database types (`database.types.ts`), and the season modules.

### Seasons

Everything that names a game piece, field element, scoring place or endgame task lives in `packages/shared/src/seasons/`. Each season (today only `rebuilt-2026/`) is one module that exports a `Season`: its year, its form versions per entry type, payload Zod schemas and normalizer, starting spots, breakage tags, and the TBA `score_breakdown` mapping. `seasons/index.ts` is the registry:

- `SEASONS` lists every season, oldest first. Seasons are only ever appended, never removed.
- `seasonForEvent(event)` picks the season from the year in `event_key` (or `starts_at`). Dashboards and TBA readers use it, so 2026 events keep reading 2026 data after a newer season is added.
- `seasonForForm(kind, formVersion)` finds the season that wrote a report. The shared contract, the upload and correction APIs, and manual-report correction validate a payload with that season's schema. Form versions must therefore be unique across seasons.
- `isArchivedEvent(event)` marks events from finished seasons; the website's events page and the app's Settings list show them under "Past seasons".

The database does not know about seasons. `scouting_entries.payload` only has to be a JSON object; the remaining payload checks cover keys that every season shares (`breakage_issues` is an array, pre-scout `average_pieces` is a small integer). `event_teams.shooter_type` is free text holding the season's main mechanism type. Adding a game means adding a season module with new form versions, not a migration. `form_definitions.schema_json` still exists for admin-edited forms but is not yet what the scouting forms render from; see `docs/new-season.md`.

The web app uses `@supabase/ssr` to keep Auth sessions in cookies. The Proxy refreshes and validates the token with `getClaims`; route data is independently constrained by PostgreSQL RLS.

TBA imports must happen in a trusted server context using `TBA_AUTH_KEY`, respect ETags, and upsert events, teams, event links, and matches. TBA is the only external competition data source.

Both admin imports and automatic active-event sync read `/matches` and `/matches/practice`, with separate ETags. Offseason B-team labels resolve through the event's `remap_teams` back to their numeric demo-team records, preserving team IDs and keeping the B robot separate from its parent team. A manual match is adopted only when its round and both alliance lineups identify one official match; its UUID, reports, and assignments remain attached. Ambiguous manual matches remain unchanged. Re-importing an active event preserves its status.

The event's `tba_team_remaps` caches those aliases with its own `tba_team_remaps_etag`, so live alias refreshes do not invalidate the admin import’s event metadata cache. Directory numbers and UUIDs remain permanent; event labels are used for display, search, manual lineup inputs, and optional alias URLs. Existing numeric URLs still work. Rankings and OPR keys normalize to the permanent directory number before joining scouting data. Team timelines read the saved UUID-based schedule, including practice matches, so API alias formatting cannot attach another robot's results.

The Supabase Cron job calls `https://hal9000.stuypulse.com/api/live-event/sync` directly, using the trigger secret from Vault. A redirect from a different host drops the Authorization header and prevents automatic sync.
