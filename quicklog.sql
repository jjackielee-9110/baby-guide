-- 잠금화면·단축어 빠른 기록 (iPhone 단축어 / Android HTTP Shortcuts에서 호출)
-- Supabase → SQL Editor → 이 파일 전체 붙여넣기 → Run (1회. 다시 실행해도 안전)
-- 호출: POST {SUPABASE_URL}/rest/v1/rpc/quick_log  헤더 apikey: {anon key}
--       본문 {"p_code":"가족코드","p_kind":"formula","p_ml":120,"p_by":"엄마"}
-- p_kind: formula(분유, p_ml) · pee(소변) · poo(대변) · both(소변+대변) · sleep(잠듦) · wake(깼어요) · status(현황만)
-- 반환: 화면 알림에 띄울 한두 줄 문장

create or replace function _ql_ago(p timestamptz) returns text
language sql stable as $$
  select case when p is null then '-' else
    to_char(p at time zone 'Asia/Seoul', 'HH24:MI') || ' (' ||
    case when now() - p < interval '1 minute' then '방금'
         when now() - p < interval '1 hour' then extract(minute from now() - p)::int || '분 전'
         else floor(extract(epoch from now() - p) / 3600)::int || '시간 ' || (floor(extract(epoch from now() - p) / 60)::int % 60) || '분 전' end || ')'
  end $$;

create or replace function quick_log(p_code text, p_kind text, p_ml int default null, p_by text default '단축어') returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  f uuid := _fid(p_code);
  k text := lower(coalesce(p_kind, 'status'));
  who text := coalesce(nullif(trim(p_by), ''), '단축어');
  d0 timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  head text; prev_feed record; run_sleep record; last_diaper timestamptz; n int; ml_sum int;
begin
  select * into prev_feed from events where family_id = f and not deleted and type in ('formula', 'breast', 'pumped') order by t desc limit 1;
  select * into run_sleep from events where family_id = f and not deleted and type = 'sleep' and t_end is null and t > now() - interval '24 hours' order by t desc limit 1;

  if k = 'formula' then
    if p_ml is null or p_ml <= 0 or p_ml > 400 then return '⚠️ 분유 양(ml)이 없어요. 단축어 본문의 p_ml을 확인하세요.'; end if;
    if exists (select 1 from events where family_id = f and not deleted and type = 'formula' and t > now() - interval '90 seconds' and (data->>'ml')::numeric = p_ml) then
      return '이미 방금 분유 ' || p_ml || 'ml 기록됨 (중복 방지)';
    end if;
    insert into events(id, family_id, type, data, t, by_name) values (gen_random_uuid(), f, 'formula', jsonb_build_object('ml', p_ml, 'src', 'shortcut'), now(), who);
    head := '🍼 분유 ' || p_ml || 'ml 기록 · 직전 수유 ' || _ql_ago(prev_feed.t);
  elsif k in ('pee', 'poo', 'both') then
    if exists (select 1 from events where family_id = f and not deleted and type = 'diaper' and t > now() - interval '90 seconds' and data->>'kind' = k) then
      return '이미 방금 기저귀 기록됨 (중복 방지)';
    end if;
    insert into events(id, family_id, type, data, t, by_name) values (gen_random_uuid(), f, 'diaper', jsonb_build_object('kind', k, 'color', 'normal', 'src', 'shortcut'), now(), who);
    head := '🧷 기저귀(' || case k when 'pee' then '소변' when 'poo' then '대변' else '소변+대변' end || ') 기록';
  elsif k = 'sleep' then
    if run_sleep.id is not null then return '😴 이미 자는 중 · ' || to_char(run_sleep.t at time zone 'Asia/Seoul', 'HH24:MI') || '부터'; end if;
    insert into events(id, family_id, type, data, t, by_name) values (gen_random_uuid(), f, 'sleep', jsonb_build_object('src', 'shortcut'), now(), who);
    head := '😴 잠듦 기록 (수면 타이머 시작)';
  elsif k = 'wake' then
    if run_sleep.id is null then return '진행 중인 수면이 없어요. 앱에서 확인하세요.'; end if;
    update events set t_end = now(), updated_at = clock_timestamp() where id = run_sleep.id;
    head := '🌤 깼어요 · ' || floor(extract(epoch from now() - run_sleep.t) / 3600)::int || '시간 ' || (floor(extract(epoch from now() - run_sleep.t) / 60)::int % 60) || '분 잠';
  elsif k = 'status' then
    head := '🍼 마지막 수유 ' || _ql_ago(prev_feed.t) || coalesce(' ' || (prev_feed.data->>'ml') || 'ml', '');
  else
    return '⚠️ 알 수 없는 p_kind: ' || p_kind || ' (formula·pee·poo·both·sleep·wake·status)';
  end if;

  select count(*), coalesce(sum((data->>'ml')::numeric), 0)::int into n, ml_sum from events
    where family_id = f and not deleted and type in ('formula', 'breast', 'pumped') and t >= d0;
  select max(t) into last_diaper from events where family_id = f and not deleted and type = 'diaper';
  return head || E'\n오늘 수유 ' || n || '회 ' || ml_sum || 'ml · 기저귀 ' || _ql_ago(last_diaper)
    || case when run_sleep.id is not null and k <> 'wake' then ' · 😴 ' || to_char(run_sleep.t at time zone 'Asia/Seoul', 'HH24:MI') || '부터 자는 중' else '' end;
end $$;

revoke execute on function _ql_ago(timestamptz) from public, anon, authenticated;
grant execute on function quick_log(text, text, int, text) to anon;
notify pgrst, 'reload schema';
select 'OK: 빠른 기록(quick_log) 준비 완료' as result;
