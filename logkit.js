/* 수기 기록지 → 기록 변환, 수면·수유 패턴 통계 (화면과 무관한 순수 함수 — node로 테스트 가능) */
(function (root) {
const DAY = 86400000, MIN = 60000;
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYMD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const FEEDS = ['formula', 'breast', 'pumped'];

/* ───── 시각 읽기: "3:10", "03:10", "15시 10분", "오후 3:10", "3시" → {h, m, pm?} ───── */
function parseTime(s) {
  if (s == null) return null;
  s = String(s).trim();
  let pm = null;
  if (/^(오후|pm|PM|밤)/.test(s)) pm = true; else if (/^(오전|am|AM|새벽|아침)/.test(s)) pm = false;
  s = s.replace(/^(오전|오후|am|pm|AM|PM|새벽|아침|밤)\s*/, '');
  const m = s.match(/^(\d{1,2})\s*(?:[:：.시]\s*(\d{1,2})?\s*분?)?$/);
  if (!m) return null;
  let hh = +m[1], mm = m[2] ? +m[2] : 0;
  if (hh > 24 || mm > 59) return null;
  if (pm === true && hh < 12) hh += 12;
  if (pm === false && hh === 12) hh = 0;
  if (hh === 24) hh = 0;
  return { h: hh, m: mm };
}

/* ───── 행(기록지 한 줄) 표준형 ─────
   { time, formula_ml, pumped_ml, breast_left_min, breast_right_min, pee, poo, poo_color,
     sleep_start, sleep_end, temp_c, bath, med, note, unsure }  — Claude 응답도 같은 모양 */
const EMPTY_ROW = () => ({ time: null, formula_ml: null, pumped_ml: null, breast_left_min: null, breast_right_min: null, pee: false, poo: false, poo_color: null, sleep_start: null, sleep_end: null, temp_c: null, bath: false, med: null, note: null, unsure: null });

/* ───── 텍스트 형식 읽기 ─────
   날짜 2027-01-20            ← 날짜 줄 (2027-01-20, 2027.1.20, 1/20, 1월 20일 모두 가능)
   03:10 분유 80 소변          ← 한 줄에 여러 개 가능
   04:10~06:30 수면            ← 잠든~깬
   07:00 모유 좌10 우5
   08:00 대변 묽음 체온 37.4 메모 많이 토함 */
const COLOR_WORDS = [[/흰|회색|회백|연노랑/, 'pale'], [/빨|검정|검은|혈변|피/, 'red'], [/묽|물설사|설사/, 'watery'], [/정상|노랑|황색|갈색|녹색|초록/, 'normal']];
function parseText(text, fallbackYear = new Date().getFullYear()) {
  const days = []; let cur = null;
  const ensure = () => { if (!cur) { cur = { date: null, rows: [] }; days.push(cur); } return cur; };
  for (let line of String(text).split(/\r?\n/)) {
    line = line.replace(/^[\s\-*•·]+/, '').trim();
    if (!line) continue;
    const dm = line.match(/^(?:날짜\s*[:：]?\s*)?(?:(\d{4})\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?(?:\s*\(?[월화수목금토일]\)?(?:요일)?)?\s*$/);
    if (dm) { cur = { date: `${dm[1] || fallbackYear}-${pad(dm[2])}-${pad(dm[3])}`, rows: [] }; days.push(cur); continue; }
    const tm = line.match(/^((?:오전|오후|새벽|밤|아침)?\s*\d{1,2}\s*(?:[:：.]\s*\d{1,2}|시(?:\s*\d{1,2}\s*분?)?))\s*(?:[~\-–]\s*((?:오전|오후|새벽|밤|아침)?\s*\d{1,2}\s*(?:[:：.]\s*\d{1,2}|시(?:\s*\d{1,2}\s*분?)?)))?\s*(.*)$/);
    const r = EMPTY_ROW();
    let rest = line;
    let t1 = null, t2 = null;
    if (tm) { t1 = parseTime(tm[1]); t2 = tm[2] ? parseTime(tm[2]) : null; rest = tm[3] || ''; }
    const fmt = t => t ? `${pad(t.h)}:${pad(t.m)}` : null;
    r.time = fmt(t1);
    // 메모 이후는 통째로 메모
    const memo = rest.match(/(?:메모|특이|note)\s*[:：]?\s*(.*)$/);
    if (memo) { r.note = memo[1].trim() || null; rest = rest.slice(0, memo.index); }
    const num = re => { const m = rest.match(re); return m ? Number(m[1]) : null; };
    const has = re => re.test(rest);
    if (has(/유축/)) r.pumped_ml = num(/유축\D{0,4}(\d{1,3})/) ?? num(/(\d{2,3})\s*(?:ml|cc|미리)/i);
    else if (has(/분유|젖병|🍼/)) r.formula_ml = num(/(?:분유|젖병|🍼)\D{0,4}(\d{1,3})/) ?? num(/(\d{2,3})\s*(?:ml|cc|미리)/i);
    else if (!has(/모유|직수|수유/) && num(/(\d{2,3})\s*(?:ml|cc|미리)/i)) r.formula_ml = num(/(\d{2,3})\s*(?:ml|cc|미리)/i);
    if (r.formula_ml == null && r.pumped_ml == null && !has(/모유|직수|체온|열|약/)) { const bare = rest.match(/^\s*(\d{2,3})(?!\s*(?:분|\.\d))\b/); if (bare && +bare[1] >= 10 && +bare[1] <= 300) r.formula_ml = +bare[1]; }
    if (has(/모유|직수|수유(?!.*분유)/) && !r.formula_ml && !r.pumped_ml) {
      r.breast_left_min = num(/(?:좌|왼|L)\s*(\d{1,2})/i);
      r.breast_right_min = num(/(?:우|오른|R)\s*(\d{1,2})/i);
      if (r.breast_left_min == null && r.breast_right_min == null) { const mm = num(/(\d{1,2})\s*분/); r.breast_left_min = mm ?? 0; if (has(/양쪽|양/)) r.breast_right_min = 0; }
    }
    if (has(/소대|소변\s*[+,/]\s*대변|대소변/)) { r.pee = true; r.poo = true; }
    else { if (has(/소변|쉬|오줌/)) r.pee = true; if (has(/대변|응가|똥|💩/)) r.poo = true; }
    if (r.poo) for (const [re, c] of COLOR_WORDS) if (re.test(rest)) { r.poo_color = c; break; }
    if (has(/수면|잠|낮잠|밤잠|재움|😴/)) { r.sleep_start = r.time; r.sleep_end = fmt(t2); }
    const tc = num(/(?:체온|열)\s*(\d{2}(?:\.\d)?)/); if (tc) r.temp_c = tc;
    if (has(/목욕|🛁/)) r.bath = true;
    const med = rest.match(/약\s*[:：]?\s*([^\s,]+(?:\s*\d+(?:\.\d+)?\s*(?:ml|mg|cc))?)/); if (med) r.med = med[1];
    const any = r.formula_ml != null || r.pumped_ml != null || r.breast_left_min != null || r.pee || r.poo || r.sleep_start || r.temp_c || r.bath || r.med;
    if (!any && !r.note) { r.note = rest.trim() || null; }
    if (!r.time && !r.note) continue;
    if (!r.time) r.unsure = '시각 없음';
    ensure().rows.push(r);
  }
  return days;
}

/* ───── 행 → 앱 기록(이벤트) ─────
   기록지는 날짜 하루에서 시작해 자정을 넘겨 이어 쓸 수 있으므로, 시각이 6시간 넘게 거꾸로 가면 다음 날로 넘깁니다. */
function rowsToEvents(rows, dateStr, opts = {}) {
  const base = parseYMD(dateStr);
  let offset = 0, last = null;
  const at = (t, ref) => {
    const p = parseTime(t); if (!p) return null;
    let d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, p.h, p.m);
    if (ref != null && d < ref - 6 * 3600000) { offset++; d = new Date(d.getTime() + DAY); }
    return d;
  };
  const out = [];
  for (const r of rows) {
    const anchorStr = r.time || r.sleep_start;
    const t = anchorStr ? at(anchorStr, last) : null;
    if (!t) { if (r.note) out.push({ type: 'memo', t: null, data: { note: r.note }, warn: '시각 없음 — 확인 필요', row: r }); continue; }
    last = t;
    const iso = t.toISOString();
    const warn = r.unsure || null;
    const note = r.note || null;
    const push = (type, data, extra = {}) => out.push({ type, t: iso, t_end: null, data: { ...data, src: 'sheet' }, warn, row: r, ...extra });
    if (r.formula_ml != null) push('formula', { ml: r.formula_ml, note });
    if (r.pumped_ml != null) push('pumped', { ml: r.pumped_ml, note });
    if (r.breast_left_min != null || r.breast_right_min != null) {
      const L = +r.breast_left_min || 0, R = +r.breast_right_min || 0;
      const side = r.breast_left_min != null && r.breast_right_min != null ? 'B' : r.breast_right_min != null ? 'R' : 'L';
      push('breast', { side, note: [L && `좌 ${L}분`, R && `우 ${R}분`, note].filter(Boolean).join(' · ') || null }, { t_end: L + R ? new Date(t.getTime() + (L + R) * MIN).toISOString() : null });
    }
    if (r.pee || r.poo) push('diaper', { kind: r.pee && r.poo ? 'both' : r.poo ? 'poo' : 'pee', color: r.poo ? (r.poo_color || 'normal') : 'normal' });
    if (r.sleep_start) {
      const s = r.time && r.sleep_start !== r.time ? at(r.sleep_start, t) : t;
      let e = r.sleep_end ? at(r.sleep_end, null) : null;
      if (e) { e = new Date(s.getFullYear(), s.getMonth(), s.getDate(), e.getHours(), e.getMinutes()); if (e <= s) e = new Date(e.getTime() + DAY); }
      out.push({ type: 'sleep', t: s.toISOString(), t_end: e ? e.toISOString() : null, data: { src: 'sheet' }, warn: warn || (e ? null : '깬 시각 없음'), row: r });
    }
    if (r.temp_c) push('temp', { c: r.temp_c });
    if (r.bath) push('bath', {});
    if (r.med) push('med', { med: r.med });
    const used = r.formula_ml != null || r.pumped_ml != null || r.breast_left_min != null || r.breast_right_min != null;
    if (note && !used) push('memo', { note });
  }
  if (opts.existing) markDuplicates(out, opts.existing);
  return out;
}

/* 이미 앱에 있는 기록과 같은 종류·비슷한 시각(±5분)이면 중복으로 표시 */
function markDuplicates(list, existing) {
  for (const e of list) {
    if (!e.t) continue;
    const t = Date.parse(e.t);
    e.dup = existing.some(x => !x.deleted && x.type === e.type && Math.abs(Date.parse(x.t) - t) <= 5 * MIN);
  }
  return list;
}

/* ───── 패턴 통계 ─────
   startHour: 하루의 시작 시각(0 또는 6 등). 밤잠을 끊기지 않게 보려면 6~8시 시작이 편합니다. */
function dayWindow(dayStr, startHour) { const d = parseYMD(dayStr); const a = new Date(d.getFullYear(), d.getMonth(), d.getDate(), startHour); return [a, new Date(a.getTime() + DAY)]; }
function clipSegs(events, a, b, now) {
  return events.filter(e => e.type === 'sleep').map(e => {
    const s = Date.parse(e.t), en = e.t_end ? Date.parse(e.t_end) : Math.min(now, s + 16 * 3600000);
    return [Math.max(s, +a), Math.min(en, +b), s, en];
  }).filter(([x, y]) => y > x);
}
function isNight(ms, nightStart = 20, nightEnd = 8) { const h = new Date(ms).getHours(); return nightStart > nightEnd ? (h >= nightStart || h < nightEnd) : (h >= nightStart && h < nightEnd); }

function dayPattern(events, dayStr, o = {}) {
  const startHour = o.startHour ?? 0, now = o.now ?? Date.now();
  const [a, b] = dayWindow(dayStr, startHour);
  const inDay = events.filter(e => { const t = Date.parse(e.t); return t >= a && t < b; });
  const sleeps = clipSegs(events, a, b, now);
  let sleepMs = 0, nightMs = 0;
  for (const [x, y] of sleeps) {
    sleepMs += y - x;
    for (let t = x; t < y; t += 5 * MIN) if (isNight(t)) nightMs += Math.min(5 * MIN, y - t);
  }
  const feeds = inDay.filter(e => FEEDS.includes(e.type)).sort((p, q) => p.t.localeCompare(q.t));
  const ml = feeds.reduce((s, e) => s + (+e.data?.ml || 0), 0);
  const gaps = feeds.slice(1).map((e, i) => Date.parse(e.t) - Date.parse(feeds[i].t)).filter(g => g > 20 * MIN);
  const longest = sleeps.reduce((m, [, , s, en]) => Math.max(m, en - s), 0);
  const diapers = inDay.filter(e => e.type === 'diaper');
  return {
    day: dayStr, start: +a, end: +b,
    sleeps: sleeps.map(([x, y]) => [x, y]),
    feeds: feeds.map(e => ({ t: Date.parse(e.t), type: e.type, ml: +e.data?.ml || 0, t_end: e.t_end ? Date.parse(e.t_end) : null })),
    diapers: diapers.map(e => ({ t: Date.parse(e.t), kind: e.data?.kind, color: e.data?.color })),
    sleepMs, nightMs, dayMs: sleepMs - nightMs, longestMs: longest, naps: sleeps.length,
    feedCount: feeds.length, ml, avgGapMs: gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : null,
    pee: diapers.filter(e => ['pee', 'both'].includes(e.data?.kind)).length,
    poo: diapers.filter(e => ['poo', 'both'].includes(e.data?.kind)).length,
    logged: inDay.length > 0 || sleeps.length > 0,
  };
}

function rangePattern(events, endDay, n, o = {}) {
  const end = parseYMD(endDay);
  const days = [...Array(n)].map((_, i) => dayPattern(events, ymd(new Date(end.getFullYear(), end.getMonth(), end.getDate() - (n - 1 - i))), o));
  const used = days.filter(d => d.logged);
  const avg = (arr, f) => { const v = arr.map(f).filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const summary = used.length ? {
    days: used.length,
    feedCount: avg(used, d => d.feedCount), ml: avg(used.filter(d => d.ml), d => d.ml), avgGapMs: avg(used, d => d.avgGapMs),
    sleepMs: avg(used, d => d.sleepMs), nightMs: avg(used, d => d.nightMs), dayMs: avg(used, d => d.dayMs),
    longestMs: avg(used, d => d.longestMs), longestMaxMs: Math.max(...used.map(d => d.longestMs)),
    pee: avg(used, d => d.pee), poo: avg(used, d => d.poo),
  } : null;
  // 추세: 최근 3일 vs 그 전
  let trend = null;
  if (used.length >= 5) {
    const recent = used.slice(-3), prev = used.slice(0, -3);
    const diff = f => { const r = avg(recent, f), p = avg(prev, f); return r != null && p != null ? { r, p, d: r - p } : null; };
    trend = { longestMs: diff(d => d.longestMs), feedCount: diff(d => d.feedCount), ml: diff(d => d.ml || null), sleepMs: diff(d => d.sleepMs), avgGapMs: diff(d => d.avgGapMs) };
  }
  return { days, summary, trend };
}

/* 기록지 '하루 합계'(사진 인식 시 handoff_note 앞에 "합계: ..."로 옮겨짐)를 줄 합계와 비교 — 다르면 안내 문구 */
function checkTotals(rows, note) {
  const m = /합계\s*[:：]([^\n]*)/.exec(note || ''); if (!m) return null;
  const g = re => { const x = re.exec(m[1]); return x ? +x[1] : null; };
  const said = { ml: g(/분유\s*(\d+)/), feeds: g(/수유\s*(\d+)/), pee: g(/소변\s*(\d+)/), poo: g(/대변\s*(\d+)/) };
  const rs = rows || [];
  const got = {
    ml: rs.reduce((a, r) => a + (r.formula_ml || 0) + (r.pumped_ml || 0), 0),
    feeds: rs.filter(r => r.formula_ml || r.pumped_ml || r.breast_left_min || r.breast_right_min).length,
    pee: rs.filter(r => r.pee).length, poo: rs.filter(r => r.poo).length,
  };
  const lab = { ml: ['분유', 'ml'], feeds: ['수유', '회'], pee: ['소변', '회'], poo: ['대변', '회'] };
  const diff = Object.keys(lab).filter(k => said[k] != null && said[k] !== got[k]).map(k => `${lab[k][0]} 합계 ${said[k]}${lab[k][1]} ↔ 줄 합 ${got[k]}${lab[k][1]}`);
  return diff.length ? diff.join(', ') : '';
}

/* Claude에게 보낼 응답 형식(JSON Schema) — 기록지 칸과 1:1 */
const nul = t => ({ type: [t, 'null'] });
const ROW_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    time: { ...nul('string'), description: '그 줄의 시각, 24시간 HH:MM' },
    formula_ml: nul('integer'), pumped_ml: nul('integer'),
    breast_left_min: nul('integer'), breast_right_min: nul('integer'),
    pee: { type: 'boolean' }, poo: { type: 'boolean' },
    poo_color: { type: ['string', 'null'], enum: ['normal', 'pale', 'red', 'watery', null] },
    sleep_start: nul('string'), sleep_end: nul('string'),
    temp_c: nul('number'), bath: { type: 'boolean' }, med: nul('string'), note: nul('string'),
    unsure: { ...nul('string'), description: '읽기 애매했던 부분 (없으면 null)' },
  },
  required: ['time', 'formula_ml', 'pumped_ml', 'breast_left_min', 'breast_right_min', 'pee', 'poo', 'poo_color', 'sleep_start', 'sleep_end', 'temp_c', 'bath', 'med', 'note', 'unsure'],
};
const SHEET_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    pages: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
      date: { ...nul('string'), description: '기록지 맨 위 날짜 YYYY-MM-DD, 안 적혀 있으면 null' },
      writer: nul('string'), handoff_note: nul('string'),
      rows: { type: 'array', items: ROW_SCHEMA },
    }, required: ['date', 'writer', 'handoff_note', 'rows'] } },
  },
  required: ['pages'],
};
const SHEET_PROMPT = `사진은 신생아 돌봄 수기 기록지(산후도우미·부모가 손으로 쓴 표)입니다. 표의 각 줄을 위에서 아래로, 적힌 순서 그대로 rows에 옮겨 주세요.
칸: 시각 | 분유(ml) | (있으면) 모유 왼/오(분) | 기저귀(인쇄된 '소' '대' '정묽흰빨' 글자에 동그라미) | 잠든~깬 시각 | 체온·목욕·약·메모.
(예전 양식은 소변 ✓ | 대변 ✓·색 칸이 따로 있어요. 둘 다 같은 규칙으로 읽으세요.)
규칙:
- 시각은 24시간 HH:MM. 오전/오후 표시가 없으면 앞뒤 줄 흐름(신생아는 2~3시간마다 수유)으로 판단하고, 판단이 애매하면 unsure에 적으세요.
- 자정을 넘겨 이어 쓴 줄도 적힌 시각 그대로 쓰세요(날짜 계산은 앱이 합니다).
- 잠 칸의 "~" 앞은 sleep_start, 뒤는 sleep_end. 잠만 적힌 줄은 time에 sleep_start를 넣으세요.
- 기저귀 칸의 연한 회색 글자는 인쇄된 선택지예요. 동그라미·체크·밑줄 친 글자만 표시한 것으로 보고, 표시 없는 회색 글자는 무시하세요. '소'에 표시=pee true, '대'에 표시=poo true, 색 글자에 표시=poo_color.
- 체크(✓, V, O, 동그라미)는 true. 빈칸은 null/false. 숫자만 있고 단위가 없으면 분유 칸이면 ml로 봅니다.
- 대변 색: 정상(노랑·갈색·녹색, 약자 '정')=normal, 흰색·회색·연노랑('흰')=pale, 빨강·검정('빨')=red, 묽음·물설사('묽')=watery. 색이 안 적혀 있으면 null.
- 오른쪽 아래 '작성 예시(기록 아님)' 상자와 '쓰는 법' 안내문은 기록이 아니니 무시하세요.
- 표 아래 '하루 합계' 줄은 rows에 넣지 마세요. 적힌 값이 있으면 handoff_note 맨 앞에 "합계: 분유 OOOml, 수유 O회, 소변 O, 대변 O, 최장 잠 O시간, 마지막 수유 HH:MM" 형식으로 옮기세요(앱이 줄 합계와 비교합니다).
- 머리의 '하루 기준 07:00 → 다음 날 07:00' 같은 안내와 '근무 ~' 시각은 기록이 아닙니다. 근무 시각이 적혀 있으면 writer 뒤에 괄호로 붙이세요(예: "이모님 (07:00~19:00)").
- '주간 패턴판'(칸을 칠한 30분 격자) 사진이면 rows는 비우고 handoff_note에 "주간 패턴판 — 가져오기 대상 아님"이라고 적으세요.
- 읽을 수 없는 글자는 추측해서 채우지 말고 null로 두고 unsure에 무엇이 안 읽혔는지 적으세요.
- 여러 장이면 장마다 pages에 하나씩. 표 아래 인수인계·특이사항 칸(다음 수유 예상, 떨어져 가는 물품 체크 포함)은 handoff_note에.`;

const api = { parseTime, parseText, rowsToEvents, markDuplicates, dayPattern, rangePattern, checkTotals, SHEET_SCHEMA, SHEET_PROMPT, EMPTY_ROW, ymd, parseYMD };
if (typeof module !== 'undefined') module.exports = api; else root.LogKit = api;
})(typeof window !== 'undefined' ? window : globalThis);
