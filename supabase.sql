-- 육아 가이드 앱 · Supabase 스키마
-- Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (1회만)
-- 보안 모델: 테이블은 RLS로 직접 접근을 막고, 가족코드를 아는 사람만 아래 함수로 읽고 쓴다.

create extension if not exists pgcrypto with schema extensions;

create table if not exists families (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  baby_name text,
  birth_date date,
  due_date date,
  created_at timestamptz default now()
);

create table if not exists events (
  id uuid primary key,
  family_id uuid not null references families(id) on delete cascade,
  type text not null,
  data jsonb not null default '{}',
  t timestamptz not null,
  t_end timestamptz,
  by_name text,
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists events_family_updated on events(family_id, updated_at);

create table if not exists tasks (
  family_id uuid not null references families(id) on delete cascade,
  key text not null,
  done_at timestamptz,
  by_name text,
  primary key (family_id, key)
);

alter table families enable row level security;
alter table events enable row level security;
alter table tasks enable row level security;
revoke all on families, events, tasks from anon, authenticated;

create or replace function _fid(p_code text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid;
begin
  select id into v from families where code = upper(p_code);
  if v is null then raise exception 'invalid family code'; end if;
  return v;
end $$;

create or replace function create_family(p_baby_name text, p_birth_date date, p_due_date date) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  loop
    c := upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 12));
    exit when not exists (select 1 from families where code = c);
  end loop;
  insert into families(code, baby_name, birth_date, due_date) values (c, p_baby_name, p_birth_date, p_due_date);
  return c;
end $$;

create or replace function get_family(p_code text) returns json
language sql security definer set search_path = public, extensions as $$
  select json_build_object('baby_name', baby_name, 'birth_date', birth_date, 'due_date', due_date)
  from families where code = upper(p_code);
$$;

create or replace function update_family(p_code text, p_baby_name text, p_birth_date date, p_due_date date) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  update families set baby_name = p_baby_name, birth_date = p_birth_date, due_date = p_due_date where id = _fid(p_code);
  return get_family(p_code);
end $$;

create or replace function upsert_event(p_code text, p_id uuid, p_type text, p_data jsonb, p_t timestamptz, p_t_end timestamptz, p_by text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare f uuid := _fid(p_code);
begin
  insert into events(id, family_id, type, data, t, t_end, by_name, deleted, updated_at)
  values (p_id, f, p_type, coalesce(p_data, '{}'), p_t, p_t_end, p_by, false, clock_timestamp())
  on conflict (id) do update set type = excluded.type, data = excluded.data, t = excluded.t, t_end = excluded.t_end,
    by_name = excluded.by_name, deleted = false, updated_at = clock_timestamp()
  where events.family_id = f;
end $$;

create or replace function delete_event(p_code text, p_id uuid) returns void
language sql security definer set search_path = public, extensions as $$
  update events set deleted = true, updated_at = clock_timestamp() where id = p_id and family_id = _fid(p_code);
$$;

create or replace function list_changes(p_code text, p_since timestamptz) returns setof json
language sql security definer set search_path = public, extensions as $$
  select json_build_object('id', id, 'type', type, 'data', data, 't', t, 't_end', t_end, 'by_name', by_name, 'deleted', deleted, 'updated_at', updated_at)
  from events where family_id = _fid(p_code) and updated_at > p_since
  order by updated_at limit 1000;
$$;

create or replace function set_task(p_code text, p_key text, p_done boolean, p_by text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare f uuid := _fid(p_code);
begin
  if p_done then
    insert into tasks(family_id, key, done_at, by_name) values (f, p_key, now(), p_by)
    on conflict (family_id, key) do update set done_at = now(), by_name = p_by;
  else
    delete from tasks where family_id = f and key = p_key;
  end if;
end $$;

create or replace function list_tasks(p_code text) returns setof json
language sql security definer set search_path = public, extensions as $$
  select json_build_object('key', key, 'done_at', done_at, 'by_name', by_name) from tasks where family_id = _fid(p_code);
$$;

revoke execute on function _fid(text) from public, anon, authenticated;
grant execute on function create_family(text, date, date), get_family(text), update_family(text, text, date, date),
  upsert_event(text, uuid, text, jsonb, timestamptz, timestamptz, text), delete_event(text, uuid),
  list_changes(text, timestamptz), set_task(text, text, boolean, text), list_tasks(text) to anon;

-- API 스키마 캐시 새로고침
notify pgrst, 'reload schema';

select 'OK: 육아 가이드 DB 준비 완료' as result;
