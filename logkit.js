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
   08:00 대변 묽음 체온 37.4 메모 많이 토함
   기준 7시 / 몸무게 3.42 / 체온 아침 36.8 저녁 37.1 / 목욕 / 약 비타민D / 부족 분유 / 전할 말 배꼽 소독함   ← 시각 없는 하루 단위 줄 */
const COLOR_WORDS = [[/흰|회색|회백|연노랑/, 'pale'], [/빨|검정|검은|혈변|피/, 'red'], [/묽|물설사|설사/, 'watery'], [/정상|노랑|황색|갈색|녹색|초록/, 'normal']];
function parseText(text, fallbackYear = new Date().getFullYear()) {
  const days = []; let cur = null;
  const ensure = () => { if (!cur) { cur = { date: null, rows: [] }; days.push(cur); } return cur; };
  for (let line of String(text).split(/\r?\n/)) {
    line = line.replace(/^[\s\-*•·]+/, '').trim();
    if (!line) continue;
    const dm = line.match(/^(?:날짜\s*[:：]?\s*)?(?:(\d{4})\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?(?:\s*\(?[월화수목금토일]\)?(?:요일)?)?\s*$/);
    if (dm) { cur = { date: `${dm[1] || fallbackYear}-${pad(dm[2])}-${pad(dm[3])}`, rows: [] }; days.push(cur); continue; }
    // 시각 없는 하루 단위 줄 (기록지 머리·아래 칸)
    if (!/^(?:오전|오후|새벽|밤|아침\s*\d)?\s*\d{1,2}\s*(?:[:：.]|시)/.test(line)) {
      const d = ensure(); let hit = false;
      const sh = line.match(/^(?:하루\s*)?기준\s*(\d{1,2})\s*시?/); if (sh) { d.day_start_hour = +sh[1]; hit = true; }
      const wt = line.match(/몸무게\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(kg|g|그램)?/i); if (wt) { const v = +wt[1]; d.weight_kg = /^g|그램/.test(wt[2] || '') || v > 100 ? v / 1000 : v; hit = true; }
      const tmo = line.match(/아침\s*(\d{2}(?:\.\d)?)/), tev = line.match(/저녁\s*(\d{2}(?:\.\d)?)/);
      if (/체온/.test(line) && (tmo || tev)) { if (tmo) d.temp_morning = +tmo[1]; if (tev) d.temp_evening = +tev[1]; hit = true; }
      if (/^목욕\s*(?:함|O|ㅇ|✓)?\s*$/.test(line)) { d.bath = true; hit = true; }
      const md = line.match(/^약\s*[:：]?\s*(.+)$/); if (md) { d.med = md[1].trim(); hit = true; }
      const lo = line.match(/^(?:부족|떨어져\s*가요?)\s*[:：]?\s*(.+)$/); if (lo) { d.supplies_low = ['분유', '기저귀', '물티슈'].filter(x => lo[1].includes(x)); hit = true; }
      const ho = line.match(/^(?:전할\s*말|인수인계|전달)\s*[:：]?\s*(.+)$/); if (ho) { d.handoff_note = (d.handoff_note ? d.handoff_note + ' / ' : '') + ho[1].trim(); hit = true; }
      if (hit) continue;
    }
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
   기록지는 날짜 하루에서 시작해 자정을 넘겨 이어 쓸 수 있으므로, 시각이 6시간 넘게 거꾸로 가면 다음 날로 넘깁니다.
   opts.startHour(하루 기준 N시)가 있으면 N시 전 시각은 무조건 다음 날입니다. */
function rowsToEvents(rows, dateStr, opts = {}) {
  const base = parseYMD(dateStr);
  let offset = 0, last = null;
  const sh = opts.startHour || 0;
  const at = (t, ref) => {
    const p = parseTime(t); if (!p) return null;
    if (sh) return new Date(base.getFullYear(), base.getMonth(), base.getDate() + (p.h < sh ? 1 : 0), p.h, p.m);  // 하루 기준 N시 양식: N시 전은 다음 날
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

/* 기록지 머리·잠 띠 등 장(page) 단위 칸 → 기록. 잠 띠 시각은 하루 기준 시각(sh)보다 이르면 다음 날. */
function pageExtrasToEvents(page, dateStr, opts = {}) {
  const base = parseYMD(dateStr), sh = Number.isInteger(page.day_start_hour) ? page.day_start_hour : (opts.startHour || 0);
  const at = (t, dayOff = 0) => { const p = parseTime(t); if (!p) return null; const off = (p.h < sh ? 1 : 0) + dayOff; return new Date(base.getFullYear(), base.getMonth(), base.getDate() + off, p.h, p.m); };
  const fixed = h => new Date(base.getFullYear(), base.getMonth(), base.getDate() + (h < sh ? 1 : 0), h, 0);
  const out = [];
  for (const b of page.sleep_bands || []) {
    const s = at(b.start); let e = at(b.end); if (!s) continue;
    if (e && e <= s) e = new Date(e.getTime() + DAY);
    out.push({ type: 'sleep', t: s.toISOString(), t_end: e ? e.toISOString() : null, data: { src: 'sheet' }, warn: e ? null : '깬 시각 없음', band: true });
  }
  const approx = '시각은 대략(기록지에 시각 칸 없음)';
  if (page.temp_morning) out.push({ type: 'temp', t: fixed((sh + 1) % 24).toISOString(), data: { c: page.temp_morning, src: 'sheet' }, warn: approx });
  if (page.temp_evening) out.push({ type: 'temp', t: fixed((sh + 13) % 24).toISOString(), data: { c: page.temp_evening, src: 'sheet' }, warn: approx });
  if (page.weight_kg > 0) { const kg = page.weight_kg > 100 ? page.weight_kg / 1000 : page.weight_kg; out.push({ type: 'growth', t: fixed((sh + 3) % 24).toISOString(), data: { kg: Math.round(kg * 1000) / 1000, src: 'sheet' }, warn: kg < 1.5 || kg > 8 ? '몸무게가 신생아 범위를 벗어나요 — 사진 확인' : approx }); }
  if (page.bath) out.push({ type: 'bath', t: fixed((sh + 12) % 24).toISOString(), data: { src: 'sheet' }, warn: approx });
  if (page.med) out.push({ type: 'med', t: fixed((sh + 2) % 24).toISOString(), data: { med: page.med, src: 'sheet' }, warn: approx });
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
      day_start_hour: { ...nul('integer'), description: "맨 아래 '하루 기준 N시' 의 N" },
      sleep_bands: { type: 'array', description: '잠 띠에서 칠하거나 줄 그은 구간, 위 줄부터 순서대로', items: { type: 'object', additionalProperties: false,
        properties: { start: { type: 'string', description: '24시간 HH:MM' }, end: { type: 'string', description: '24시간 HH:MM' } }, required: ['start', 'end'] } },
      temp_morning: nul('number'), temp_evening: nul('number'), weight_kg: { ...nul('number'), description: 'kg. 그램(3420)으로 적었으면 3.42로' }, bath: { type: 'boolean' }, med: nul('string'),
      supplies_low: { type: 'array', items: { type: 'string', enum: ['분유', '기저귀', '물티슈'] } },
      rows: { type: 'array', items: ROW_SCHEMA },
    }, required: ['date', 'writer', 'handoff_note', 'day_start_hour', 'sleep_bands', 'temp_morning', 'temp_evening', 'weight_kg', 'bath', 'med', 'supplies_low', 'rows'] } },
  },
  required: ['pages'],
};
const SHEET_PROMPT = `사진은 신생아 돌봄 수기 기록지입니다. 이모님·할머니·할아버지도 쓰는 종이라 글씨가 서툴거나 형식이 제각각일 수 있어요. 적힌 그대로 성실히 옮기되 추측으로 채우지 마세요.
지금 양식(위에서 아래로):
1) 머리: 날짜(date). 쓴 사람 칸은 없어요 — 누가 썼는지 따로 적혀 있을 때만 writer, 아니면 null.
2) 😴 잠 띠: 30분 칸 24개짜리 줄 2개. 칸 위 숫자는 12시간 표기 시각이고 ☀️ 줄이 하루 시작 시각부터 12시간, 🌙 줄이 그다음 12시간입니다(맨 아래 '하루 기준 N시' 확인). 칠하거나 줄 그은 연속 구간마다 sleep_bands에 {start, end}를 24시간 HH:MM으로. 칸 하나 = 30분, 칸 왼쪽 굵은 선이 정시입니다. 반 칸만 칠했으면 15분 단위로 어림하세요. 띠 줄 끝에서 다음 줄 처음으로 이어 칠했으면 한 구간입니다.
3) 체온 아침/저녁(temp_morning/temp_evening, 숫자만), 몸무게(weight_kg; '3420'처럼 그램이면 3.42, '3.4kg'이면 3.4, 비어 있으면 null), 목욕 □(bath), 약 □ 옆 글씨(med).
4) 🍼 먹고·싸고 표: 줄마다 rows 하나. 칸: 시각 | 분유 ml | (있으면) 모유 왼/오 분 | 기저귀 | 메모.
   - 맨 위 연한 회색 '예시' 줄은 인쇄된 예시라 무시하세요.
   - 시각은 "오후 3:30", "3시반", "15:30", "3:30" 등 제각각입니다. 24시간 HH:MM로 바꾸세요. 오전/오후가 없으면 앞뒤 줄 흐름(신생아는 2~3시간마다 먹음)과 잠 띠로 판단하고, 애매하면 unsure에 적으세요. 자정 넘은 줄도 적힌 시각 그대로(날짜 계산은 앱이 합니다).
   - 기저귀 칸의 연한 회색 '소 대 정 묽 흰 빨'은 인쇄된 선택지입니다. 동그라미·체크·밑줄 친 글자만 표시로 보고 나머지는 무시. 소=pee, 대=poo, 정=normal, 묽=watery, 흰=pale, 빨=red. 손으로 "소변", "응가", "대" 등을 써도 같은 뜻.
   - 숫자만 있고 단위가 없으면 분유 칸이면 ml. 메모 칸의 체온·목욕·약도 해당 필드에.
   - 잠은 띠에 칠하는 게 기본이지만, 표에 "잠 3:00~5:20"처럼 적었으면 그 줄 sleep_start/sleep_end에 넣으세요.
5) 전할 말: '떨어져 가요' 체크된 물품은 supplies_low, 줄에 쓴 글은 handoff_note.
- 오른쪽 아래 '쓰는 법' 안내문은 기록이 아니니 무시. 뒷면에 이어 쓴 사진이면 같은 장의 rows 뒤에 이어 붙이세요.
- 예전 양식(잠든~깬 칸, 소변·대변 칸이 따로 있는 표)도 같은 필드로 옮기세요. 그때 sleep_bands는 빈 배열.
- '주간 패턴판'(7일짜리 격자) 사진이면 rows·sleep_bands는 비우고 handoff_note에 "주간 패턴판 — 가져오기 대상 아님".
- 읽을 수 없는 글자는 null로 두고 unsure에 무엇이 안 읽혔는지 적으세요. 여러 장이면 장마다 pages에 하나씩.`;

const api = { parseTime, parseText, rowsToEvents, markDuplicates, dayPattern, rangePattern, pageExtrasToEvents, SHEET_SCHEMA, SHEET_PROMPT, EMPTY_ROW, ymd, parseYMD };
if (typeof module !== 'undefined') module.exports = api; else root.LogKit = api;
})(typeof window !== 'undefined' ? window : globalThis);
