-- Make the database game-agnostic. Season-specific payload rules (2026 REBUILT
-- starting spots, the bans on `climb`/`shifts`/`tower`) now live only in the
-- season modules in packages/shared/src/seasons, which validate by form version
-- in the browser, the app and the upload API. Generic checks stay:
-- payload is an object, form_version > 0, breakage_issues is an array, and
-- pre-scout average_pieces is a small integer.

-- 1. Drop the REBUILT-specific payload shape checks.
alter table public.scouting_entries
  drop constraint if exists scouting_entries_match_payload_shape_check,
  drop constraint if exists scouting_entries_pit_payload_shape_check,
  drop constraint if exists scouting_entries_pre_scout_payload_shape_check;

-- 2. shooter_type keeps its name (the apps read it) but no longer lists the
-- 2026 shooter styles. Each season decides its own choices.
alter table public.event_teams
  drop constraint if exists event_teams_shooter_type_check;

alter table public.event_teams
  drop constraint if exists event_teams_shooter_type_length_check;

alter table public.event_teams
  add constraint event_teams_shooter_type_length_check
  check (shooter_type is null or char_length(shooter_type) between 1 and 60);

comment on column public.event_teams.shooter_type is
  'The season''s main mechanism type for this robot (2026: shooter style). Choices come from the season module, not the database.';

-- 3. Manual-report correction accepts any match form version. Body is
-- otherwise unchanged from 20261013143440_mobile_device_keys_and_event_activation.sql.
create or replace function public.mobile_correct_manual_report(
  target_entry_id uuid, target_organization_id uuid, target_event_id uuid,
  caller_user_id uuid, expected_updated_at timestamptz,
  corrected_team_id uuid, corrected_match_id uuid, corrected_payload jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare report public.scouting_entries%rowtype; confirmed public.scouting_entries%rowtype;
begin
  select * into report from public.scouting_entries
    where id = target_entry_id and organization_id = target_organization_id
      and event_id = target_event_id for update;
  if report.id is null or report.entry_type <> 'match' or report.form_version < 1
    or report.status <> 'submitted' or jsonb_typeof(report.payload -> 'manual_match') is distinct from 'object' then
    return jsonb_build_object('code','manual_report_unavailable');
  end if;
  if not exists (select 1 from public.organization_members m
    where m.organization_id = target_organization_id and m.user_id = caller_user_id
      and (report.scout_user_id = caller_user_id or m.role::text in ('admin','developer'))) then
    return jsonb_build_object('code','forbidden');
  end if;
  if report.updated_at is distinct from expected_updated_at then return jsonb_build_object('code','conflict'); end if;
  if not exists (select 1 from public.event_teams t where t.event_id = target_event_id and t.team_id = corrected_team_id) then
    return jsonb_build_object('code','invalid_team');
  end if;
  if corrected_match_id is not null and not exists (select 1 from public.matches m
    where m.id = corrected_match_id and m.event_id = target_event_id
      and corrected_team_id = any(case corrected_payload #>> '{manual_match,alliance}'
        when 'red' then m.red_teams when 'blue' then m.blue_teams else array[]::uuid[] end)) then
    return jsonb_build_object('code','invalid_match');
  end if;
  -- Consistent lock order for both slots serializes concurrent submission
  -- completion triggers with the old-slot NOT EXISTS reopening decision.
  perform 1 from public.scouting_assignments a where a.scout_user_id = report.scout_user_id
    and a.assignment_type = 'objective' and (
      (a.match_id = report.match_id and a.team_id = report.team_id)
      or (a.match_id = corrected_match_id and a.team_id = corrected_team_id)
    ) order by a.id for update;
  update public.scouting_entries set payload = corrected_payload,
    team_id = corrected_team_id, match_id = corrected_match_id,
    last_edited_by = caller_user_id where id = report.id;
  -- The existing completion/link triggers run within this same transaction.
  if report.match_id is not null and (report.match_id is distinct from corrected_match_id or report.team_id is distinct from corrected_team_id) then
    update public.scouting_assignments a set status = 'pending', completed_at = null
      where a.match_id = report.match_id and a.team_id = report.team_id
        and a.scout_user_id = report.scout_user_id and a.assignment_type = 'objective'
        and not exists (select 1 from public.scouting_entries other
          where other.organization_id = target_organization_id
            and other.entry_type = 'match' and other.status = 'submitted'
            and other.match_id = a.match_id and other.team_id = a.team_id
            and other.scout_user_id = a.scout_user_id);
  end if;
  select * into confirmed from public.scouting_entries where id = report.id;
  return jsonb_build_object('entry',to_jsonb(confirmed));
end;
$$;
revoke all on function public.mobile_correct_manual_report(uuid, uuid, uuid, uuid, timestamptz, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.mobile_correct_manual_report(uuid, uuid, uuid, uuid, timestamptz, uuid, uuid, jsonb) to service_role;
