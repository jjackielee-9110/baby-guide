-- 말로 기록 (iPhone 단축어 "텍스트 받아쓰기" → 이 함수 → 가족 앱)
-- Supabase → SQL Editor → 이 파일 전체 붙여넣기 → Run (1회. 다시 실행해도 안전)
-- 기존 quick_log(현황·버튼 단축어)는 건드리지 않습니다. 새 함수만 추가합니다.
-- 호출: POST {SUPABASE_URL}/rest/v1/rpc/quick_say  헤더 apikey: {anon key}
--       본문 {"p_code":"가족코드","p_text":"2시에 분유 120 먹고 1시간 반 잤어","p_by":"엄마"}
--       p_dry: true 면 어떻게 알아들었는지만 답하고 저장하지 않음
-- 기록되는 것: 수유량 · 수면 시간 · 기저귀(소변/대변, 대변 색·상태)
-- 원칙: 한 군데라도 애매하면 아무것도 저장하지 않고 "⚠️ 기록 안 함"과 이유를 돌려줌

-- 못 알아들은 이유를 문장으로 던지는 함수 (quick_say가 받아서 그대로 돌려줌)
create or replace function _say_no(p text) returns void language plpgsql as $$
begin raise exception using errcode = 'SAY01', message = p; end $$;

-- 한글 수 → 정수 ("백이십" → 120, "오십" → 50)
create or replace function _say_num(p text) returns int language plpgsql immutable as $$
declare n int := 0; cur int := 0; c text;
begin
  foreach c in array regexp_split_to_array(p, '') loop
    if c = '백' then n := n + greatest(cur, 1) * 100; cur := 0;
    elsif c = '십' then n := n + greatest(cur, 1) * 10; cur := 0;
    else cur := position(c in '일이삼사오육칠팔구'); end if;
  end loop;
  return n + cur;
end $$;

-- 받아쓰기 표기 통일: 한글 수·단위 → 숫자
create or replace function _say_norm(p text) returns text language plpgsql immutable as $$
declare s text := ' ' || lower(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')) || ' '; m text[]; i int;
  hours text[] := array['열두','열한','다섯','여섯','일곱','여덟','아홉','열','한','두','세','네'];
  hv int[] := array[12,11,5,6,7,8,9,10,1,2,3,4];
begin
  s := regexp_replace(s, '반\s*시간', '30분', 'g');
  for i in 1..12 loop s := regexp_replace(s, '(^|[^가-힣])' || hours[i] || '\s*시', '\1' || hv[i] || '시', 'g'); end loop;
  s := replace(s, '정오', '낮 12시'); s := replace(s, '자정', '밤 12시');
  -- 분·ml 앞의 한글 수. 단위 없이 "분유 백이십"도 허용
  loop
    m := regexp_match(s, '(^|[\s유시간])(?=[일이삼사오육칠팔구백십])((?:[일이삼사오육칠팔구]?백)?(?:[일이삼사오육칠팔구]?십)?[일이삼사오육칠팔구]?)(\s*(?:분(?!유)|ml|밀리|미리|cc|씨씨|시시))');
    exit when m is null;
    s := replace(s, m[1] || m[2] || m[3], m[1] || _say_num(m[2]) || m[3]);
  end loop;
  loop
    m := regexp_match(s, '(^|[\s유])((?:[일이삼사오육칠팔구]?백(?:[일이삼사오육칠팔구]?십)?|[일이삼사오육칠팔구]?십)[일이삼사오육칠팔구]?)(?=[\s먹마,.])');
    exit when m is null;
    s := replace(s, m[1] || m[2], m[1] || _say_num(m[2]));
  end loop;
  s := regexp_replace(s, '(\d+)\.5\s*시간', '\1시간 30분', 'g');
  s := regexp_replace(s, '시간\s*반', '시간 30분', 'g');
  s := regexp_replace(s, '(\d)\s*시\s*반', '\1시 30분', 'g');
  return s;
end $$;

-- 시각 한 개를 {상대가 아닌 시각}으로 해석: 오전/오후가 없으면 12시간 주기(amb)로 두고 문맥으로 정함
create or replace function _say_clock(p text) returns jsonb language plpgsql immutable as $$
declare m text[] := regexp_match(p, '(어제|어젯|오늘)?\s*(오전|오후|새벽|아침|낮|점심|저녁|밤)?\s*(\d{1,2})\s*(?:시(?:\s*(\d{1,2})\s*분?)?|:\s*(\d{2}))');
  h int := m[3]::int; mi int := coalesce(m[4], m[5], '0')::int; mer text := m[2]; amb boolean := false; nextday boolean := false;
begin
  if h > 24 or mi > 59 then perform _say_no('시각을 못 알아들었어요: ' || trim(p)); end if;
  if mer is null then
    amb := h between 1 and 12 and not (m[5] is not null and left(m[3], 1) = '0');
    h := h % 24; if amb then h := h % 12; end if;
  elsif h <= 12 then
    if mer in ('오전', '새벽', '아침') then h := h % 12;
    elsif mer = '밤' then nextday := h = 12 or h < 6; h := case when nextday then h % 12 else h + 12 end;
    elsif mer in ('낮', '점심') then h := case when h >= 10 then h else h + 12 end;
    else h := h % 12 + 12; end if;
  else h := h % 24; end if;
  if m[1] in ('어제', '어젯') and amb then perform _say_no('어제 몇 시인지 오전/오후를 붙여 주세요.'); end if;
  return jsonb_build_object('min', h * 60 + mi, 'amb', amb, 'day', case when m[1] in ('어제', '어젯') then case when nextday then 0 else -1 end end);
end $$;

-- 기준 시각 이전(dir -1, 같음 포함) / 이후(dir 1)에서 가장 가까운 그 시각
create or replace function _say_near(c jsonb, ref timestamptz, dir int) returns timestamptz language plpgsql stable as $$
declare z text := 'Asia/Seoul'; r timestamp := date_trunc('minute', ref at time zone z); per int := case when (c->>'amb')::boolean then 720 else 1440 end;
  rm int := extract(hour from r)::int * 60 + extract(minute from r)::int; d int;
begin
  if c->>'day' is not null then
    return (date_trunc('day', now() at time zone z) + make_interval(days => (c->>'day')::int, mins => (c->>'min')::int)) at time zone z;
  end if;
  if dir < 0 then d := -(((rm - (c->>'min')::int) % per + per) % per);
  else d := (((c->>'min')::int - rm) % per + per) % per; if d = 0 then d := per; end if; end if;
  return (r + make_interval(mins => d)) at time zone z;
end $$;

-- 한 구절에서 시각·"N분 전"·길이를 뽑아냄 → {clocks, ago, dur, rest, tail(첫 시점 뒤의 말)}
create or replace function _say_times(p text) returns jsonb language plpgsql as $$
declare s text := p; m text[]; clocks jsonb := '[]'; ago int; dur int; tail text; n int;
  cre text := '((?:(?:어제|어젯|오늘)\s*)?(?:(?:오전|오후|새벽|아침|낮|점심|저녁|밤)\s*)?\d{1,2}\s*(?:시(?!간|시)(?:\s*\d{1,2}\s*분(?!유))?|:\s*\d{2}))';
  dre text := '(\d+)\s*시간(?:\s*(\d+)\s*분(?!유))?|(\d+)\s*분(?!유)';
begin
  loop
    m := regexp_match(s, '^(.*?)' || cre || '(.*)$'); exit when m is null;
    if tail is null then tail := m[3]; end if;
    clocks := clocks || _say_clock(m[2]); s := m[1] || ' ⏰ ' || m[3];
  end loop;
  loop
    m := regexp_match(s, dre); exit when m is null;
    n := coalesce(m[1]::int, 0) * 60 + coalesce(m[2], m[3], '0')::int;
    if s ~ ('^((?!' || dre || ').)*(' || dre || ')\s*(쯤|정도)?\s*전(?!부\s)') then
      if ago is not null then perform _say_no('"몇 분 전"이 두 번 들렸어요. 나눠서 말해 주세요.'); end if;
      ago := n; tail := coalesce(tail, substring(s from '(?:시간|분)\s*(?:쯤|정도)?\s*전(.*)$'));
    else
      if dur is not null then perform _say_no('시간 길이가 두 번 들렸어요. 나눠서 말해 주세요.'); end if;
      dur := n;
    end if;
    s := regexp_replace(s, dre, ' ');
  end loop;
  return jsonb_build_object('clocks', clocks, 'ago', ago, 'dur', dur, 'rest', s, 'tail', coalesce(tail, ''));
end $$;

create or replace function _say_hm(p timestamptz) returns text language sql stable as $$
  select case when (p at time zone 'Asia/Seoul')::date < (now() at time zone 'Asia/Seoul')::date then to_char(p at time zone 'Asia/Seoul', 'FMMM/FMDD ') else '' end || to_char(p at time zone 'Asia/Seoul', 'HH24:MI') $$;
create or replace function _say_dur(p interval) returns text language sql immutable as $$
  select case when p >= interval '1 hour' then floor(extract(epoch from p) / 3600)::int || '시간' else '' end
    || case when floor(extract(epoch from p) / 60)::int % 60 = 0 and p >= interval '1 hour' then '' else case when p >= interval '1 hour' then ' ' else '' end || (floor(extract(epoch from p) / 60)::int % 60) || '분' end $$;

-- 대변 구절에서 아는 말을 뺀 나머지 = 못 알아들은 말 (색·상태를 잘못 받아썼을 수 있어 조용히 버리지 않음)
create or replace function _say_left(p text) returns text language sql immutable as $$
  select string_agg(w, ' ' order by i) from regexp_split_to_table(trim(regexp_replace(p, '[^0-9a-z가-힣]+', ' ', 'g')), ' ') with ordinality x(w, i)
  where w <> '' and w !~ '^(쯤|정도|경)?(에|쯤|정도|경|부터|까지)$' and not (i = 1 and w ~ '^[가-힣]{2,4}(가|는)$')  -- 맨 앞의 "○○가"는 아기 이름으로 봄
    and w !~ ('^(기저귀|소변|대변|소대변|대소변|응가|오줌|똥|물똥|태변|변|쉬|색|색깔|상태|양|아기|애기|우리|오늘|아까|방금|지금|이제|전|한|번|조금|많이|살짝|약간|좀|또|다|둘|둘다|같이|그리고|그런데|근데|나서|잘'
      || '|정상|노란|노란색|노랑|황금색|갈색|녹색|초록색?|봤|쌌|갈았|갈|했|나왔|있|있었|보고|싸고|봄|쌈|함)'
      || '(이|가|은|는|을|를|도|만|에|쯤|이랑|랑|하고|고|어|어요|는데|는데요|습니다|음|이야|이에요|예요|이었어|이었어요|였어|였어요|부터)?$')
$$;

-- 기저귀 구절 → {kind, color, note} (앱의 기저귀 기록과 같은 값). 종류가 안 들리면 kind = null
create or replace function _say_diaper(p text) returns jsonb language plpgsql immutable as $$
declare
  both_ boolean := p ~ '소대변|대소변|둘\s*다';
  pee boolean := both_ or p ~ '소변|오줌|(^|\s)쉬(?=\s|야|했|를|하|랑|만|도|,)';
  poo boolean := both_ or p ~ '대변|응가|똥|태변|설사|(^|\s)변(?=\s|을|이|은|도|만|,)';
  color text := case
    when p ~ '태변' then 'normal'  -- 출생 직후의 검은 태변은 정상이라 혈변 경고 대상이 아님
    when p ~ '흰|하얀|하얗|회색|회백|연노랑|연노란|연한\s*노' then 'pale'
    when p ~ '빨(?!리)|붉|검정|검은|까만|까맣|혈변|선홍|(^|\s)피(?=\s|가|도|나|섞|똥)' then 'red'
    when p ~ '묽|설사|물똥|(^|\s)물\s?(거|꺼|커|근|거써|거서|것어|겄어)(요|서|야)?(?=[\s.,!?|]|$)' then 'watery'  -- "묽어"[물거]·"묽은"[물근]이 "물 거"처럼 소리대로 받아써짐
    else 'normal' end;
begin
  if pee and not poo and color <> 'normal' then perform _say_no('소변 색은 말로 저장할 수 없어요. 앱의 메모에 남겨 주세요.'); end if;
  return jsonb_build_object('kind', case when pee and poo then 'both' when poo then 'poo' when pee then 'pee' end, 'color', color, 'note', case when p ~ '태변' then '태변' end);
end $$;

-- 문장 → [{type, ml 또는 kind·color, t, t_end}] (DB는 읽지 않음)
create or replace function _say_parse(p_text text) returns jsonb language plpgsql as $$
declare
  s text := _say_norm(p_text); segs text[]; seg text; items jsonb := '[]'; cur text := ''; cls text; ccls text := '';
  groups text[] := '{}'; gcls text[] := '{}'; k int := 0; i int;
  x jsonb; amt int; nums text[]; nowt timestamptz := now(); tail text; role text; pt timestamptz; a timestamptz; b timestamptz;
  is_feed boolean; is_sleep boolean; is_diaper boolean; dp jsonb; has_wake boolean; has_start boolean; dur interval; nc int; ty text; c1 jsonb; c2 jsonb;
  feed_re text := '분유|수유|유축|모유|직수|젖병|맘마|먹|마셨|마시|ml|밀리|미리|cc|씨씨|시시';
  wake_re text := '깼|깨(?!끗)|깬|깸|일어나|일어났|기상';
  start_re text := '잠\s*들|잠\s*듦|재웠|재워|재우|재움|자기 시작|자고 ?있|자는 ?중|잔다|자요|째';
  diaper_re text := '기저귀|소변|대변|소대변|응가|오줌|똥|태변|설사|묽|(^|\s)쉬(?=\s|야|했|를|하|랑|만|도|,)|(^|\s)변(?=\s|을|이|은|도|만|,)';
  left_ text;
  sleep_re text := '잤|자고|자는|자서|잔|자요|자기 시작|잠(?!깐|시)|재웠|재워|재우|재움|수면';
begin
  if s ~ '(^|\s)(안|못)\s*(먹|자|잤|깼|깨|잠|마|봤|보|쌌|싸|갈|했|나)|지\s*(않|못)|거부' then perform _say_no('"안/못"이 들려서 저장하지 않았어요.'); end if;
  if s ~ '먹일|먹을|재울|갈아야|갈아\s*줘야|예정|남겼|남김|남았' then perform _say_no('이미 한 일과 실제로 먹은 양(ml)만 말해 주세요.'); end if;
  if s ~ '체온|몸무게|목욕' then perform _say_no('말로는 수유·수면·기저귀만 기록돼요. 나머지는 앱에서 기록해 주세요.'); end if;
  if s ~ '그제|그저께|내일|모레' then perform _say_no('오늘과 어제 기록만 말로 할 수 있어요. 앱에서 입력해 주세요.'); end if;
  if s ~ '\d{5,}' then perform _say_no('숫자가 너무 커요. 다시 말해 주세요.'); end if;
  if s ~ '\d\s*\.\s*\d' then perform _say_no('소수점은 못 알아들어요. "1시간 30분"처럼 말해 주세요.'); end if;
  if s ~ '\d\s*[일이삼사오육칠팔구]?[백십]|[백십]\s*\d' then perform _say_no('숫자가 정확히 안 들렸어요. 다시 말해 주세요.'); end if;

  -- 구절 나누기: "먹고", "자고", "그리고" 등
  s := regexp_replace(s, '(먹고서|먹고|먹였고|먹이고|먹었고|먹은\s*(?:뒤|후|다음)에?|먹여서|먹자마자|먹다가?|마시고|수유하고|(?:ml|밀리리터|밀리|미리|cc|씨씨|시시)(?:\s*하고)?|먹었어요?|먹였어요?|먹음|먹임|먹었습니다|자고(?!\s*있)|잤고|잤어요?|깼고|깨서|깨고|깼어요?|일어나서|그리고|그\s*다음에?|,|\.)', '\1|', 'g');
  s := regexp_replace(s, '(보고\s*나서|보고|봤고|봤는데|쌌고|싸고|갈고\s*나서|갈고|갈았고|갈았는데|했고|봤어요?|쌌어요?|갈았어요?|했어요?)(?=[\s,.|])', '\1|', 'g');
  s := regexp_replace(s, '((?:분유|유축|수유)\s*\d+)\s+(?=소변|대변|대소변|소대변|응가|오줌|똥|쉬|기저귀)', '\1|', 'g');  -- "분유 120 소변"
  s := regexp_replace(s, '(소변|대변|응가|오줌|똥|기저귀)\s+(?=분유|유축|수유)', '\1|', 'g');                       -- "소변 분유 120"
  segs := string_to_array(s, '|');
  foreach seg in array segs loop
    if trim(seg, ' .,?!') = '' then continue; end if;
    is_feed := seg ~ feed_re; is_sleep := seg ~ sleep_re or seg ~ wake_re; is_diaper := seg ~ diaper_re;
    if is_feed::int + is_sleep::int + is_diaper::int > 1 then perform _say_no('수유·수면·기저귀를 "먹고", "그리고"로 이어서 말하거나 한 번에 하나씩 말해 주세요.'); end if;
    cls := case when is_feed then 'f' when is_sleep then 's' when is_diaper then 'd' else '' end;
    if k = 0 or not (cls = '' or gcls[k] = '' or (cls = gcls[k] and (cls = 's'
         -- 기저귀는 따로 시각을 말했을 때만 두 건으로 ("소변 보고 대변도 봤어" = 한 건)
         or (cls = 'd' and (_say_diaper(groups[k])->>'kind' is null or not (seg ~ '방금|지금' or _say_times(seg)->'clocks' <> '[]' or _say_times(seg)->>'ago' is not null)))
         -- 양이 아직 안 나온 수유 구절끼리는 하나로 ("2시에 먹였는데, 120ml")
         or (cls = 'f' and (not (_say_times(groups[k])->>'rest' ~ '\d') or not (_say_times(seg)->>'rest' ~ '\d')))))) then
      k := k + 1; groups[k] := seg; gcls[k] := cls;
    else
      groups[k] := groups[k] || ' ' || seg; if gcls[k] = '' then gcls[k] := cls; end if;
    end if;
  end loop;
  if k = 0 then perform _say_no('말소리가 안 들렸어요.'); end if;

  for i in 1..k loop
    seg := groups[i]; x := _say_times(seg); nc := jsonb_array_length(x->'clocks'); tail := x->>'tail'; c1 := x->'clocks'->0; c2 := x->'clocks'->1;
    if x->>'rest' ~ '어제|어젯' then perform _say_no('"어제 오후 2시"처럼 어제 바로 뒤에 시각을 말해 주세요.'); end if;
    pt := null; a := null; b := null;
    if nc = 1 and x->>'ago' is not null then perform _say_no('시각이 두 가지로 들렸어요. 하나만 말해 주세요.'); end if;
    if nc = 1 then pt := _say_near(c1, nowt, -1);
    elsif x->>'ago' is not null then pt := nowt - make_interval(mins => (x->>'ago')::int); end if;
    if pt > nowt then perform _say_no('아직 안 지난 시각이에요: ' || _say_hm(pt)); end if;
    dur := make_interval(mins => (x->>'dur')::int);

    if gcls[i] = 'f' then
      if nc > 1 then perform _say_no('수유 시각이 두 개로 들렸어요. 먹기 시작한 시각 하나만 말해 주세요.'); end if;
      select array_agg(r[1]) into nums from regexp_matches(x->>'rest', '\d+', 'g') r;
      if nums is null then perform _say_no(case when seg ~ '모유|직수' then '모유 직수는 앱에서 기록해 주세요. 유축은 "유축 80"처럼 양을 말하면 돼요.' else '몇 ml 먹었는지 안 들렸어요. "분유 120"처럼 말해 주세요.' end); end if;
      if array_length(nums, 1) > 1 then perform _say_no('수유량 숫자가 여러 개로 들렸어요: ' || array_to_string(nums, ', ')); end if;
      if length(nums[1]) > 3 or nums[1]::int not between 1 and 400 then perform _say_no('수유량이 이상해요: ' || nums[1] || 'ml (1~400만 가능)'); end if;
      if nc = 1 and c1->>'day' is null and pt < nowt - interval '12 hours' then perform _say_no('시각이 아직 안 지났거나 너무 오래됐어요. 어제라면 "어제"를 붙여 주세요.'); end if;
      items := items || jsonb_build_object('type', case when seg ~ '유축|모유' then 'pumped' else 'formula' end, 'ml', nums[1]::int, 't', pt, 'said', pt is not null);

    elsif gcls[i] = 'd' then
      if nc > 1 then perform _say_no('기저귀 시각이 두 개로 들렸어요. 하나씩 나눠서 말해 주세요.'); end if;
      if seg ~ '없' then perform _say_no('"없"이 들려서 저장하지 않았어요. 본 것만 말해 주세요.'); end if;
      if seg ~ '(두|세|네|여러|\d)\s*번' then perform _say_no('기저귀는 한 번에 한 건씩 말해 주세요.'); end if;
      if x->>'rest' ~ '\d' or dur is not null then perform _say_no('기저귀 기록에서 숫자를 못 알아들었어요. "30분 전에 소변"처럼 말해 주세요.'); end if;
      if nc = 1 and c1->>'day' is null and pt < nowt - interval '12 hours' then perform _say_no('시각이 아직 안 지났거나 너무 오래됐어요. 어제라면 "어제"를 붙여 주세요.'); end if;
      dp := _say_diaper(seg);
      if dp->>'kind' is null then perform _say_no('소변인지 대변인지 안 들렸어요. "소변", "대변", "소변 대변"처럼 말해 주세요.'); end if;
      if dp->>'kind' <> 'pee' and dp->>'color' = 'normal' and dp->>'note' is null then
        left_ := _say_left(replace(x->>'rest', '전', ' '));
        if left_ is not null then dp := dp || jsonb_build_object('note', '못 알아들은 말: ' || left_, 'left', left_);
        elsif seg !~ '정상|노란|노랑|노랗|황금|갈색|녹색|초록' then dp := dp || '{"nocolor": true}'; end if;
      end if;
      items := items || (jsonb_strip_nulls(dp) || jsonb_build_object('type', 'diaper', 't', pt, 'said', pt is not null));

    elsif gcls[i] = 's' then
      if x->>'rest' ~ '\d' then perform _say_no('수면 시간의 숫자를 못 알아들었어요. "1시간 30분 잤어"처럼 말해 주세요.'); end if;
      has_wake := seg ~ wake_re; has_start := seg ~ start_re; role := null;
      if nc > 2 then perform _say_no('시각이 너무 많이 들렸어요. 한 번에 수면 하나만 말해 주세요.'); end if;
      if nc = 2 then
        if dur is not null or x->>'ago' is not null then perform _say_no('시각과 길이가 섞여 들렸어요. "2시부터 3시 반까지 잤어"처럼 말해 주세요.'); end if;
        if (c1->>'amb')::boolean then b := _say_near(c2, nowt, -1); a := _say_near(c1, b - interval '1 minute', -1);
        else
          a := _say_near(c1, nowt, -1); b := case when c2->>'day' is not null then _say_near(c2, nowt, -1) else _say_near(c2, a, 1) end;
          if b > nowt and c1->>'day' is null then a := a - interval '1 day'; b := b - interval '1 day'; end if;
        end if;
        if c1->>'day' is null and c2->>'day' is null and b < nowt - interval '12 hours' then perform _say_no('시각이 아직 안 지났거나 너무 오래됐어요. 어제라면 "어제"를 붙여 주세요.'); end if;
      elsif pt is not null then
        if nc = 1 and c1->>'day' is null and pt < nowt - interval '12 hours' then perform _say_no('시각이 아직 안 지났거나 너무 오래됐어요. 어제라면 "어제"를 붙여 주세요.'); end if;
        role := substring(tail from '(부터|까지|' || start_re || '|' || wake_re || ')');
        role := case when role is null then null when role = '까지' or role ~ ('^(' || wake_re || ')') then 'end' else 'start' end;
        if role = 'start' then
          a := pt;
          if dur is not null then b := a + dur;
          elsif has_wake or tail ~ '(지금|방금|이제)\s*까지' then b := nowt;
          elsif not has_start then perform _say_no('언제 깼는지 안 들렸어요. 아직 자면 "자고 있어"라고 말해 주세요.'); end if;
        elsif role = 'end' then
          b := pt; if dur is not null then a := b - dur; elsif not has_wake then perform _say_no('언제 잠들었는지 안 들렸어요.'); end if;
        else perform _say_no('잠든 시각인지 깬 시각인지 모르겠어요. "3시에 잠들었어" 또는 "3시에 깼어"처럼 말해 주세요.'); end if;
      elsif dur is not null then
        if seg ~ '째|자고 ?있|자는 ?중' then a := nowt - dur; else b := nowt; a := b - dur; end if;
      elsif has_wake and not has_start then b := nowt;
      elsif has_start and not has_wake then a := nowt;
      else perform _say_no('얼마나 잤는지 안 들렸어요. "1시간 반 잤어", "잠들었어", "깼어"처럼 말해 주세요.'); end if;
      if b > nowt then perform _say_no('깬 시각이 아직 안 지났어요: ' || _say_hm(b)); end if;
      if a is not null and coalesce(b, nowt) - a > interval '16 hours' then perform _say_no('수면이 16시간을 넘어요. 시각을 다시 말해 주세요.'); end if;
      if a is not null and b is not null and b - a < interval '1 minute' then perform _say_no('수면 시간이 0분으로 들렸어요.'); end if;
      items := items || jsonb_build_object('type', 'sleep', 't', a, 't_end', b, 'free', nc = 0 and x->>'ago' is null and dur is not null and b is not null);
    else perform _say_no('수유·수면·기저귀 내용을 못 알아들었어요. "분유 120", "1시간 반 잤어", "소변"처럼 말해 주세요.');
    end if;
  end loop;
  if (select count(*) from jsonb_array_elements(items) e where e->>'type' = 'sleep') > 1 then perform _say_no('수면이 두 번 들렸어요. 한 번에 하나씩 말해 주세요.'); end if;

  -- 시각을 말하지 않은 쪽은 이어지는 순서로 맞춤
  for i in 0..k - 1 loop
    if items->i->>'type' = 'sleep' and (items->i->>'free')::boolean and (items->(i + 1)->>'said')::boolean then  -- "1시간 자고 3시에 120"
      b := (items->(i + 1)->>'t')::timestamptz; dur := (items->i->>'t_end')::timestamptz - (items->i->>'t')::timestamptz;
      items := jsonb_set(jsonb_set(items, array[i::text, 't_end'], to_jsonb(b)), array[i::text, 't'], to_jsonb(b - dur));
    end if;
  end loop;
  for i in reverse k - 1..0 loop
    if items->i->>'type' <> 'sleep' and items->i->>'t' is null then  -- "120 먹고 1시간 잤어" → 수유는 잠든 시각
      items := jsonb_set(items, array[i::text, 't'], to_jsonb(coalesce((items->(i + 1)->>'t')::timestamptz, nowt)));
    end if;
  end loop;
  for i in 0..k - 2 loop
    if coalesce(items->i->>'t_end', items->i->>'t')::timestamptz > coalesce(items->(i + 1)->>'t', items->(i + 1)->>'t_end')::timestamptz then
      perform _say_no('말한 순서와 시각이 안 맞아요. 하나씩 나눠서 말해 주세요.'); end if;
  end loop;
  return items;
end $$;

create or replace function quick_say(p_code text, p_text text, p_by text default '음성', p_dry boolean default false) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  f uuid := _fid(p_code); who text := coalesce(nullif(trim(p_by), ''), '음성'); said text := trim(left(coalesce(p_text, ''), 200));
  dry boolean := coalesce(p_dry, false); batch text; items jsonb; it jsonb; run record; ov record; a timestamptz; b timestamptz; out text := ''; n int; ml_sum int; meta jsonb;
begin
  begin
    -- "취소" = 이 사람이 30분 안에 말로 남긴 마지막 기록 되돌리기
    if said ~ '^(방금\s*)?(기록\s*|거\s*|것\s*)?취소(\s*해\s*(줘|주세요)?)?[\s.]*$' then
      select max(greatest(case when data->>'vby' = who then (data->>'vb')::bigint end, case when data->>'vwby' = who then (data->>'vw')::bigint end))::text
        into batch from events where family_id = f and not deleted;
      if batch is null or batch::bigint < extract(epoch from now() - interval '30 minutes') * 1000 then perform _say_no('취소할 음성 기록이 없어요(30분 안에 말로 남긴 것만). 앱의 기록 탭에서 지워 주세요.'); end if;
      if dry then return '🔎 테스트: 마지막 음성 기록을 취소해요 (저장 안 함)'; end if;
      select count(*) into n from events where family_id = f and not deleted and (data->>'vb' = batch or data->>'vw' = batch);
      update events set t_end = null, data = data - 'vw' - 'vwby', updated_at = clock_timestamp() where family_id = f and not deleted and data->>'vw' = batch;
      update events set deleted = true, updated_at = clock_timestamp() where family_id = f and not deleted and data->>'vb' = batch and data->>'vby' = who;
      return '↩️ 마지막 음성 기록 ' || n || '건을 취소했어요';
    end if;

    items := _say_parse(said);
    batch := floor(extract(epoch from now()) * 1000)::bigint::text;
    meta := jsonb_build_object('src', 'voice', 'vb', batch, 'vby', who, 'say', said);
    perform pg_advisory_xact_lock(hashtext(f::text));  -- 두 폰이 동시에 말해도 중복 확인이 맞게
    for it in select * from jsonb_array_elements(items) loop
      a := (it->>'t')::timestamptz; b := (it->>'t_end')::timestamptz;
      if it->>'type' = 'diaper' then
        if exists (select 1 from events where family_id = f and not deleted and type = 'diaper' and data->>'kind' = it->>'kind' and abs(extract(epoch from t - a)) <= 180) then
          perform _say_no(_say_hm(a) || '쯤 같은 기저귀 기록이 이미 있어요 (중복 방지).'); end if;
        insert into events(id, family_id, type, data, t, by_name) values (gen_random_uuid(), f, 'diaper', meta || (it - 'type' - 't' - 'said' - 'left' - 'nocolor'), a, who);
        out := out || '🧷 ' || case it->>'kind' when 'pee' then '소변' when 'poo' then '대변' else '소변+대변' end
          || case when it->>'note' = '태변' then '(태변)' when it ? 'nocolor' then '(색 말 없음, 정상으로 저장)' else case it->>'color' when 'watery' then '(묽음)' when 'pale' then '(흰색·회색·연노랑)' when 'red' then '(빨강·검정)' else '' end end || ' · ' || _say_hm(a) || E'\n'
          || case when it ? 'left' then '❓ "' || (it->>'left') || E'"은(는) 못 알아들어서 대변 상태를 정상으로 뒀어요. 앱에서 확인해 주세요.\n' else '' end
          -- 앱에서 직접 기록할 때 뜨는 경고와 같은 내용
          || case it->>'color' when 'pale' then E'⚠️ 담즙정체(담도폐쇄 등) 신호일 수 있어요. 기저귀 사진을 찍고 빨리 진료받으세요.\n'
               when 'red' then E'⚠️ 혈변 가능성. 진료받으세요(철분제·특정 음식 때문일 수도 있음).\n' else '' end;
      elsif it->>'type' <> 'sleep' then
        if exists (select 1 from events where family_id = f and not deleted and type = it->>'type' and (data->>'ml')::numeric = (it->>'ml')::numeric and abs(extract(epoch from t - a)) <= 180) then
          perform _say_no(_say_hm(a) || '쯤 ' || (it->>'ml') || 'ml가 이미 있어요 (중복 방지).'); end if;
        insert into events(id, family_id, type, data, t, by_name) values (gen_random_uuid(), f, it->>'type', meta || jsonb_build_object('ml', (it->>'ml')::int), a, who);
        out := out || case when it->>'type' = 'pumped' then '🍼 유축 ' else '🍼 분유 ' end || (it->>'ml') || 'ml · ' || _say_hm(a) || E'\n';
      else
        select * into run from events where family_id = f and not deleted and type = 'sleep' and t_end is null and t > now() - interval '24 hours' order by t desc limit 1;
        if a is null then
          if run.id is null then perform _say_no('자는 중인 기록이 없어요. "1시간 반 잤어"처럼 잔 시간을 말해 주세요.'); end if;
          if b <= run.t then perform _say_no('깬 시각이 잠든 시각(' || _say_hm(run.t) || ')보다 빨라요.'); end if;
          update events set t_end = b, data = data || jsonb_build_object('vw', batch, 'vwby', who), updated_at = clock_timestamp() where id = run.id;
          out := out || '🌤 깼어요 · ' || _say_hm(run.t) || '~' || _say_hm(b) || ' (' || _say_dur(b - run.t) || E')\n';
        else
          if run.id is not null and coalesce(b, now()) > run.t then perform _say_no(_say_hm(run.t) || '부터 자는 중으로 기록돼 있어요. 깼으면 "깼어"라고 말해 주세요.'); end if;
          select * into ov from events where family_id = f and not deleted and type = 'sleep' and t_end is not null
            and least(t_end, coalesce(b, now())) - greatest(t, a) > interval '5 minutes' order by t desc limit 1;
          if ov.id is not null then perform _say_no('이미 있는 수면 ' || _say_hm(ov.t) || '~' || _say_hm(ov.t_end) || '과 겹쳐요.'); end if;
          insert into events(id, family_id, type, data, t, t_end, by_name) values (gen_random_uuid(), f, 'sleep', meta, a, b, who);
          out := out || case when b is null then '😴 잠듦 · ' || _say_hm(a) || '부터 자는 중' else '😴 수면 ' || _say_hm(a) || '~' || _say_hm(b) || ' (' || _say_dur(b - a) || ')' end || E'\n';
        end if;
      end if;
    end loop;
    select count(*), coalesce(sum((data->>'ml')::numeric), 0)::int into n, ml_sum from events where family_id = f and not deleted
      and type in ('formula', 'breast', 'pumped') and t >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
    out := out || '오늘 수유 ' || n || '회 ' || ml_sum || 'ml';
    if dry then perform _say_no('DRY' || out); end if;  -- 위 저장을 모두 되돌림
    return '✅ 기록했어요' || E'\n' || out;
  exception when sqlstate 'SAY01' then  -- 이 블록에서 저장한 것은 전부 취소됨
    if left(sqlerrm, 3) = 'DRY' then return '🔎 이렇게 기록돼요 (테스트라 저장 안 함)' || E'\n' || substr(sqlerrm, 4); end if;
    return '⚠️ 기록 안 함: ' || sqlerrm || E'\n들은 말: "' || said || '"';
  end;
end $$;

revoke execute on function _say_no(text), _say_num(text), _say_norm(text), _say_clock(text), _say_near(jsonb, timestamptz, int),
  _say_times(text), _say_diaper(text), _say_left(text), _say_hm(timestamptz), _say_dur(interval), _say_parse(text) from public, anon, authenticated;
revoke execute on function quick_say(text, text, text, boolean) from public;
grant execute on function quick_say(text, text, text, boolean) to anon;
notify pgrst, 'reload schema';
select 'OK: 말로 기록(quick_say · 기저귀 v2) 준비 완료' as result;
