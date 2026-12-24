// Disposable PGlite fixture only. Never connects to a hosted project.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite(),
  id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
try {
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create schema private;
 create type public.organization_role as enum('admin','developer','scout');
 create table auth.users(id uuid primary key);
 create table organizations(id uuid primary key);
 create table events(id uuid primary key);
 create table organization_members(organization_id uuid,user_id uuid,role public.organization_role,primary key(organization_id,user_id));
 create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''test.user'',true),'''')::uuid';
 create function private.is_organization_member(org uuid) returns boolean language sql security definer set search_path='' as 'select exists(select 1 from public.organization_members where organization_id=org and user_id=auth.uid())';
 create function private.has_organization_role(org uuid,roles public.organization_role[]) returns boolean language sql security definer set search_path='' as 'select exists(select 1 from public.organization_members where organization_id=org and user_id=auth.uid() and role=any(roles))';
 grant usage on schema public,private,auth to authenticated,anon;grant execute on all functions in schema private,auth to authenticated;
 `);
  await db.exec(await readFile("supabase/migrations/20261018181327_content_safety_reports.sql", "utf8"));
  await db.exec(`insert into auth.users values('${id(1)}'),('${id(2)}'),('${id(3)}'),('${id(4)}');
 insert into organizations values('${id(10)}'),('${id(20)}');insert into events values('${id(30)}');
 insert into organization_members values('${id(10)}','${id(1)}','scout'),('${id(10)}','${id(2)}','scout'),('${id(10)}','${id(3)}','admin'),('${id(20)}','${id(4)}','admin');
 insert into content_reports(id,organization_id,event_id,reporter_id,target_kind,reason,details) values('${id(40)}','${id(10)}','${id(30)}','${id(1)}','workspace','privacy','Concern one'),('${id(41)}','${id(10)}','${id(30)}','${id(2)}','workspace','other','Concern two');
 set role authenticated;`);
  const count = async (user) => {
    await db.query("select set_config('test.user',$1,false)", [id(user)]);
    return (await db.query("select count(*)::int as n from content_reports")).rows[0].n;
  };
  assert.equal(await count(1), 1);
  assert.equal(await count(2), 1);
  assert.equal(await count(3), 2);
  assert.equal(await count(4), 0);
  assert.equal(
    (await db.query("select has_table_privilege('authenticated','public.content_reports','INSERT') allowed"))
      .rows[0].allowed,
    false,
  );
  assert.equal(
    (await db.query("select has_table_privilege('anon','public.content_reports','SELECT') allowed")).rows[0]
      .allowed,
    false,
  );
  await db.exec("reset role");
  await db.query("delete from auth.users where id=$1", [id(1)]);
  assert.equal((await db.query("select count(*)::int n from content_reports")).rows[0].n, 1);
  await db.exec(
    `insert into content_reports(id,organization_id,event_id,reporter_id,target_kind,reason,details) select gen_random_uuid(),'${id(10)}','${id(30)}','${id(2)}','workspace','other','Fixture only' from generate_series(1,49)`,
  );
  await assert.rejects(
    db.exec(
      `insert into content_reports(id,organization_id,event_id,reporter_id,target_kind,reason,details) values(gen_random_uuid(),'${id(10)}','${id(30)}','${id(2)}','workspace','other','Over quota')`,
    ),
    /Safety report rate limit/,
  );
  assert.equal((await db.query("select count(*)::int n from content_reports")).rows[0].n, 50);
  console.log(
    "Safety migration passed: reporter privacy, manager/org isolation, grants, account cascade and rate limit.",
  );
  await db.exec(`create table profiles(id uuid primary key references auth.users(id) on delete cascade);
 insert into auth.users values('${id(5)}');insert into profiles values('${id(2)}'),('${id(3)}'),('${id(4)}'),('${id(5)}');
 insert into organization_members values('${id(10)}','${id(5)}','developer'),('${id(20)}','${id(2)}','scout');`);
  const adminProtection = (
    await readFile("supabase/migrations/20260826063231_improve_auth_profiles_and_roles.sql", "utf8")
  ).match(/create or replace function private.prevent_last_admin_removal\(\)[\s\S]*?\$\$;/)?.[0];
  assert.ok(adminProtection);
  await db.exec(adminProtection);
  await db.exec(
    "create trigger protect_admin before delete on organization_members for each row execute function private.prevent_last_admin_removal()",
  );
  await db.exec(await readFile("supabase/migrations/20261018212457_member_suspensions.sql", "utf8"));
  const suspend = async (caller, target, restore = false) =>
    (
      await db.query("select mobile_set_member_suspension($1,$2,$3,$4,$5) result", [
        id(10),
        id(caller),
        id(target),
        restore,
        "Fixture review",
      ])
    ).rows[0].result;
  assert.equal((await suspend(2, 3)).code, "forbidden");
  assert.equal((await suspend(3, 3)).code, "forbidden");
  assert.equal((await suspend(3, 4)).code, "unavailable");
  await assert.rejects(suspend(5, 3), /at least one admin/);
  assert.equal((await db.query("select count(*)::int n from member_suspensions")).rows[0].n, 0);
  assert.equal((await suspend(3, 2)).suspended, true);
  assert.equal((await suspend(3, 2)).suspended, true);
  assert.deepEqual(
    (await db.query("select organization_id from organization_members where user_id=$1", [id(2)])).rows.map(
      (r) => r.organization_id,
    ),
    [id(20)],
  );
  assert.equal((await db.query("select count(*)::int n from content_reports")).rows[0].n, 50);
  assert.equal((await suspend(3, 2, true)).suspended, false);
  assert.equal(
    (
      await db.query("select role from organization_members where user_id=$1 and organization_id=$2", [
        id(2),
        id(10),
      ])
    ).rows[0].role,
    "scout",
  );
  assert.equal(
    (
      await db.query(
        "select has_function_privilege('authenticated','public.mobile_set_member_suspension(uuid,uuid,uuid,boolean,text)','EXECUTE') allowed",
      )
    ).rows[0].allowed,
    false,
  );
  console.log(
    "Suspension migration passed: role/org checks, self/last-admin protection, rollback, idempotency, restoration, other-team and report preservation.",
  );
} finally {
  await db.close();
}
