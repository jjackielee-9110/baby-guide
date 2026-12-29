/* 육아 가이드 앱 — UI */
(() => {
const $ = s => document.querySelector(s);
const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 86400000;

/* ───── 날짜 유틸 ───── */
const parseYMD = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addAge = (base, a) => new Date(base.getFullYear(), base.getMonth() + (a.m || 0), base.getDate() + (a.d || 0));
const fmtMD = d => `${d.getMonth() + 1}/${d.getDate()}`;
const fmtYMD = d => `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
const fmtHM = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const toLocalInput = iso => { const d = new Date(iso); return `${ymd(d)}T${fmtHM(d)}`; };
const fromLocalInput = v => new Date(v).toISOString();
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); if (m < 1) return '방금'; if (m < 60) return `${m}분 전`; const hh = Math.floor(m / 60); return hh < 24 ? `${hh}시간 ${m % 60}분 전` : `${Math.floor(hh / 24)}일 전`; };
const dur = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간 ${m % 60}분`; };
function ageMonthsFloat(birth, at = new Date()) { return (at - birth) / (DAY * 30.4375); }
function ageText(birth, now = new Date()) {
  const days = Math.floor((startOfDay(now) - birth) / DAY);
  if (days < 0) return `출생 D${days}`;
  let m = (now.getFullYear() - birth.getFullYear()) * 12 + now.getMonth() - birth.getMonth();
  if (now.getDate() < birth.getDate()) m--;
  const rem = Math.floor((startOfDay(now) - addAge(birth, { m })) / DAY);
  return `D+${days} (${days + 1}일째) · ${m}개월 ${rem}일`;
}

/* ───── 기록 유형 ───── */
const TYPES = {
  formula: { icon: '🍼', label: '분유', fields: ['ml'] },
  breast: { icon: '🤱', label: '모유', fields: ['side'], timer: true },
  pumped: { icon: '🥛', label: '유축모유', fields: ['ml'] },
  sleep: { icon: '😴', label: '수면', timer: true },
  diaper: { icon: '🧷', label: '기저귀', fields: ['kind', 'color'] },
  bath: { icon: '🛁', label: '목욕' },
  nail: { icon: '✂️', label: '손톱' },
  temp: { icon: '🌡️', label: '체온', fields: ['c'] },
  med: { icon: '💊', label: '약', fields: ['med', 'dose'] },
  growth: { icon: '📏', label: '성장', fields: ['kg', 'cm', 'head'] },
  memo: { icon: '📝', label: '메모' },
};
const KIND = { pee: '소변', poo: '대변', both: '소변+대변' };
const COLOR = { normal: '정상(노랑·갈색·녹색)', pale: '흰색·회색·연노랑 ⚠️', red: '빨강·검정 ⚠️', watery: '묽음·물설사' };
const SIDE = { L: '왼쪽', R: '오른쪽', B: '양쪽' };

function evDetail(e) {
  const d = e.data || {};
  const parts = [];
  if (e.type === 'formula' || e.type === 'pumped') parts.push(d.ml ? `${d.ml} ml` : '');
  if (e.type === 'breast') parts.push(SIDE[d.side] || '');
  if (TYPES[e.type]?.timer) parts.push(e.t_end ? dur(Date.parse(e.t_end) - Date.parse(e.t)) : '진행 중');
  if (e.type === 'diaper') { parts.push(KIND[d.kind] || ''); if (d.color && d.color !== 'normal') parts.push(COLOR[d.color]); }
  if (e.type === 'temp') parts.push(d.c ? `${d.c}℃` : '');
  if (e.type === 'med') parts.push([d.med, d.dose].filter(Boolean).join(' '));
  if (e.type === 'growth') parts.push([d.kg && `${d.kg}kg`, d.cm && `${d.cm}cm`, d.head && `두위 ${d.head}cm`].filter(Boolean).join(' · '));
  if (d.note) parts.push(d.note);
  return parts.filter(Boolean).join(' · ');
}

/* ───── 앱 상태 ───── */
let tab = localStorage.getItem('bg.tab') || 'today';
let logDay = ymd(new Date());
let guideCat = 'all', guideAgeOnly = true, guideQ = '';
let guideMode = 'month', monthSel = null;
const role = () => localStorage.getItem('bg.role') || 'parent';
let schedFilter = 'all';
const S = () => Store.state;
const fam = () => S().family || {};
const birth = () => parseYMD(fam().birth_date);
const base = () => birth() || parseYMD(fam().due_date);
const born = () => !!birth() && birth() <= new Date();

/* ───── 렌더 ───── */
function render() {
  Talk.showFab(Store.remote && S().family && S().me);
  if (!S().family) return renderOnboarding();
  if (!S().me) return renderAskName();
  $('#nav').hidden = false;
  if (role() === 'nanny' && tab === 'sched') tab = 'today';
  document.querySelectorAll('#nav button').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.hidden = role() === 'nanny' && b.dataset.tab === 'sched'; });
  renderHeader();
  const v = { today: viewToday, log: viewLog, sched: viewSchedule, guide: viewGuide, settings: viewSettings }[tab] || viewToday;
  const open = new Set([...document.querySelectorAll('#view details[open]')].map(d => d.id).filter(Boolean));
  const top = $('#view').scrollTop;
  $('#view').innerHTML = v();
  open.forEach(id => { const d = document.getElementById(id); if (d) d.open = true; });
  afterRender();
  if ($('#view').scrollTop !== top) $('#view').scrollTop = top; // 30초마다 다시 그려도 보던 자리 유지
}

function renderHeader() {
  const f = fam();
  const b = birth();
  let sub = '';
  if (b) sub = ageText(b);
  else if (f.due_date) { const dd = Math.ceil((parseYMD(f.due_date) - startOfDay(new Date())) / DAY); sub = `출산예정일 ${fmtYMD(parseYMD(f.due_date))} · D-${dd}`; }
  const st = Store.status();
  const sync = !st.remote ? '<span class="pill gray" title="이 기기에만 저장 중">기기 저장</span>'
    : st.lastError ? '<span class="pill red" title="동기화 오류">오프라인</span>'
    : st.pending ? `<span class="pill amber">전송 대기 ${st.pending}</span>` : '<span class="pill green">공유 중</span>';
  $('#hdr').innerHTML = `<div><div class="hname">${h(f.baby_name || '우리 아기')}</div><div class="hsub">${h(sub)}</div></div>${sync}`;
}

/* ── 진행 중 타이머 ── */
function running() { return Store.events().filter(e => TYPES[e.type]?.timer && !e.t_end); }
function runningBanner() {
  return running().map(e => `<div class="banner"><span>${TYPES[e.type].icon} ${TYPES[e.type].label}${e.data?.side ? ' ' + SIDE[e.data.side] : ''} 중 · ${dur(Date.now() - Date.parse(e.t))}</span><button class="btn sm" data-stop="${e.id}">종료</button></div>`).join('');
}

/* ───── 오늘 ───── */
const PREBIRTH = [
  { key: 'pre-carseat', name: '카시트 설치 (퇴원 때부터 필요)' },
  { key: 'pre-crib', name: '아기 침대: 단단하고 평평한 매트리스, 베개·범퍼·인형 없이', src: 'safeSleep' },
  { key: 'pre-sleepsack', name: '수면조끼(속싸개 대신 이불 X)' },
  { key: 'pre-thermo', name: '체온계 (귀/항문)' },
  { key: 'pre-vitd', name: '비타민D 드롭 구매 (모유수유 시 첫 며칠부터 400 IU)', src: 'vitD' },
  { key: 'pre-ped', name: '집 근처 소아청소년과 정하기 (영유아검진·접종 지정기관 확인)' },
  { key: 'pre-docs', name: '출생신고 서류·절차 확인 (출생 후 1개월 이내)', src: 'birthReg' },
  { key: 'pre-share', name: '배우자·이모님 폰에 이 앱 설치 (설정 → 초대 링크)' },
  { key: 'pre-redflag', name: '위험 신호 7가지 같이 읽어두기 (가이드 탭 맨 위)' },
];

function windowItems() {
  const b = base(); if (!b) return [];
  const all = [
    ...VACCINES.map(v => ({ ...v, kind: 'vax' })),
    ...CHECKUPS.map(c => ({ ...c, kind: 'check', conf: 95 })),
    ...MILESTONE_TASKS.map(t => ({ ...t, kind: 'task' })),
  ];
  const GN = { '2m': '2개월 접종', '4m': '4개월 접종', '6m': '6개월 접종', '12m': '12~15개월 접종', '4y': '만 4~6세 접종' };
  const out = [], groups = {};
  for (const it0 of all) {
    const it = { ...it0, start: addAge(b, it0.w[0]), end: addAge(b, it0.w[1]), done: S().tasks[it0.key] };
    if (!it.group) { out.push(it); continue; }
    let g = groups[it.group];
    if (!g) { g = groups[it.group] = { key: 'grp-' + it.group, kind: 'vax', name: GN[it.group], members: [], start: it.start, end: it.end }; out.push(g); }
    g.members.push(it);
    if (!it.optional && it.end < g.end) g.end = it.end; // 묶음 마감은 가장 이른 접종 기준
  }
  for (const g of Object.values(groups)) {
    const req = g.members.filter(m => !m.optional);
    g.done = req.every(m => m.done) ? req[0].done : null;
    g.name = `${g.name} (${g.members.length}종)`;
    g.note = g.members.map(m => `• ${m.name}${m.note ? ' — ' + m.note : ''}`).join('\n');
    g.keys = g.members.map(m => m.key).join(',');
  }
  return out.sort((a, b2) => a.start - b2.start);
}

function viewToday() {
  const now = new Date(), today = startOfDay(now), key = ymd(today);
  let html = runningBanner();
  if (!born()) {
    html += `<section class="card"><h2>출생 전 준비</h2><p class="muted">출생일을 입력하면(설정) 접종·검진·매일 할 일이 자동으로 바뀝니다.</p>
      ${PREBIRTH.map(p => checkRow(p.key, p.name, '', p.src)).join('')}</section>`;
  } else {
    // 최근 상태 요약
    const ev = Store.events();
    const lastOf = types => ev.find(e => types.includes(e.type));
    const lf = lastOf(['formula', 'breast', 'pumped']), ld = lastOf(['diaper']), ls = lastOf(['sleep']);
    html += `<section class="stats3">
      ${statTile('🍼', '마지막 수유', lf ? ago(lf.t) : '기록 없음', lf ? evDetail(lf) : '')}
      ${statTile('🧷', '마지막 기저귀', ld ? ago(ld.t) : '기록 없음', ld ? evDetail(ld) : '')}
      ${statTile('😴', '마지막 수면', ls ? (ls.t_end ? ago(ls.t_end) + ' 깸' : '자는 중') : '기록 없음', ls ? evDetail(ls) : '')}
    </section>`;
    html += `<div class="quick">${['formula', 'breast', 'sleep', 'diaper'].map(t => `<button class="qbtn" data-new="${t}"><span>${TYPES[t].icon}</span>${TYPES[t].label}</button>`).join('')}</div>`;
    html += handoffCard() + dischargeCard(birth()) + weekendCard();
  }

  // 일정 (접종·검진·할 일)
  const soon = windowItems().filter(it => !it.done && !it.optional && it.start <= addAge(today, { d: 14 }) && it.end >= addAge(today, { d: -90 }));
  if (soon.length && role() !== 'nanny') {
    html += `<section class="card"><h2>다가오는 일정 <small>2주 이내·지남</small></h2>${soon.map(schedRow).join('')}</section>`;
  }

  if (born()) {
    const b = birth();
    const daily = DAILY.filter(d => today >= addAge(b, d.from) && today < addAge(b, d.to));
    html += `<section class="card"><h2>오늘 매일 할 일 <small>${fmtMD(today)}</small></h2>${daily.map(d => checkRow(`${d.key}@${key}`, d.name, d.note, d.src?.[0], d.conf)).join('')}</section>`;
    html += flowCard(b) + playCard(b);

    // 기록 기반 알림
    const nudges = NUDGES.filter(n => today >= addAge(b, n.from)).map(n => {
      const last = Store.events().find(e => e.type === n.type);
      const days = last ? Math.floor((today - startOfDay(new Date(last.t))) / DAY) : null;
      return { ...n, last, days, due: days === null || days >= n.everyDays };
    }).filter(n => n.due);
    if (nudges.length) html += `<section class="card"><h2>해줄 때가 됐어요</h2>${nudges.map(n => `<div class="row"><div class="grow"><b>${TYPES[n.type].icon} ${n.name}</b><div class="muted sm">${n.last ? `마지막 ${n.days}일 전` : '아직 기록 없음'} · ${h(n.note)}</div></div><button class="btn sm" data-quick="${n.type}">했어요</button></div>`).join('')}</section>`;

    // 이번 달 가이드
    const am = ageMonthsFloat(b);
    const g = GUIDE.filter(x => am >= x.age[0] && am < x.age[1]).sort((x, y) => (y.pin ? 1 : 0) - (x.pin ? 1 : 0)).slice(0, 3);
    const MM = MONTHS[monthIndexFor(b)];
    html += `<button class="card mlink" data-gotomonth="1"><b>📅 ${h(MM.title)} 가이드</b><span class="muted sm">${h(MM.theme)} — 발달·수면·먹기·놀이·챙길 일 보기 ›</span></button>`;
    html += `<section class="card"><h2>지금 월령에 읽어둘 것</h2>${g.map(x => `<button class="link-row" data-guide="${x.id}"><b>${h(x.title)}</b><span class="muted sm">${h(x.sum)}</span></button>`).join('')}</section>`;
  }
  html += `<button class="redbtn" data-tab="guide" data-red="1">🚨 이럴 땐 바로 병원 — 위험 신호 보기</button>`;
  return html;
}

function statTile(icon, label, big, small) {
  return `<div class="tile"><div class="tl">${icon} ${label}</div><div class="tb">${h(big)}</div><div class="ts">${h(small)}</div></div>`;
}

function checkRow(key, name, note, src, conf) {
  const done = S().tasks[key];
  return `<label class="row check ${done ? 'done' : ''}"><input type="checkbox" data-task="${h(key)}" ${done ? 'checked' : ''}>
    <div class="grow"><b>${h(name)}</b>${note ? `<div class="muted sm">${h(note)}</div>` : ''}
    ${done ? `<div class="by sm">✓ ${h(done.by_name || '')} ${fmtHM(new Date(done.done_at))}</div>` : ''}
    ${src && SRC[src] ? `<a class="src sm" href="${SRC[src].u}" target="_blank" rel="noopener">출처: ${h(SRC[src].t)}</a>` : ''}</div></label>`;
}

function schedRow(it) {
  const today = startOfDay(new Date());
  const dd = Math.round((it.start - today) / DAY);
  let badge;
  if (it.done) badge = '<span class="pill green">완료</span>';
  else if (today > it.end) badge = '<span class="pill red">기간 지남</span>';
  else if (today >= it.start) badge = '<span class="pill amber">지금</span>';
  else badge = `<span class="pill gray">D-${dd}</span>`;
  const icon = { vax: '💉', check: '🩺', task: '📌' }[it.kind];
  const range = +it.start === +it.end ? fmtYMD(it.start) : `${fmtYMD(it.start)} ~ ${fmtYMD(it.end)}`;
  const srcs = it.kind === 'vax' ? (it.src || ['nip', 'nipGuide']) : it.kind === 'check' ? ['checkup'] : (it.src || []);
  const conf = it.kind === 'vax' ? `<span class="conf">${h(VAX_NOTE)}</span>` : it.conf && it.conf < 95 ? `<span class="conf">확신도 ${it.conf}%</span>` : '';
  return `<details class="sched ${it.done ? 'done' : ''}" id="s-${it.key}"><summary><input type="checkbox" ${it.keys ? `data-tasks="${it.keys}"` : `data-task="${it.key}"`} ${it.done ? 'checked' : ''}>
      <span class="grow">${icon} ${h(it.name)}<br><span class="muted sm">${range}</span></span>${badge}</summary>
    <div class="det">${it.note ? `<p class="pre">${h(it.note)}</p>` : ''}${conf}
      ${srcs.map(s => `<a class="src sm" href="${SRC[s].u}" target="_blank" rel="noopener">출처: ${h(SRC[s].t)}</a>`).join('')}
      ${it.done ? `<p class="by sm">✓ ${h(it.done.by_name || '')} · ${fmtYMD(new Date(it.done.done_at))}</p>` : ''}</div></details>`;
}

/* ───── 기록 ───── */
function dayEvents(dayStr) {
  const d0 = parseYMD(dayStr), d1 = addAge(d0, { d: 1 });
  return Store.events().filter(e => { const t = new Date(e.t); return t >= d0 && t < d1; });
}
function sleepMsInDay(d0) {
  const d1 = addAge(d0, { d: 1 });
  return Store.events().filter(e => e.type === 'sleep').reduce((s, e) => {
    const a = Math.max(Date.parse(e.t), +d0), b = Math.min(e.t_end ? Date.parse(e.t_end) : Date.now(), +d1);
    return s + Math.max(0, b - a);
  }, 0);
}
function daySummary(dayStr) {
  const ev = dayEvents(dayStr), d0 = parseYMD(dayStr);
  const feeds = ev.filter(e => ['formula', 'breast', 'pumped'].includes(e.type));
  const ml = feeds.reduce((s, e) => s + (+e.data?.ml || 0), 0);
  const pee = ev.filter(e => e.type === 'diaper' && ['pee', 'both'].includes(e.data?.kind)).length;
  const poo = ev.filter(e => e.type === 'diaper' && ['poo', 'both'].includes(e.data?.kind)).length;
  return { feeds: feeds.length, ml, sleepH: sleepMsInDay(d0) / 3600000, pee, poo };
}

let logMode = localStorage.getItem('bg.logmode') || 'log';
function viewLog() {
  const seg = `<div class="seg">${[['log', '✍️ 기록'], ['pattern', '📊 패턴·정리']].map(([k, l]) => `<label><input type="radio" name="lm" value="${k}" ${logMode === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  if (logMode === 'pattern') return seg + viewPattern();
  return seg + viewLogDay();
}
function viewLogDay() {
  const s = daySummary(logDay);
  const ev = dayEvents(logDay);
  const isToday = logDay === ymd(new Date());
  return `${runningBanner()}
  <div class="grid4">${Object.entries(TYPES).map(([k, t]) => `<button class="tbtn" data-new="${k}"><span>${t.icon}</span>${t.label}</button>`).join('')}</div>
  <div class="daynav"><button class="btn sm ghost" data-day="-1">◀</button><b>${isToday ? '오늘' : fmtYMD(parseYMD(logDay))}</b><button class="btn sm ghost" data-day="1" ${isToday ? 'disabled' : ''}>▶</button></div>
  <section class="stats3">
    ${statTile('🍼', '수유', `${s.feeds}회`, s.ml ? `분유·유축 ${s.ml} ml` : '')}
    ${statTile('😴', '수면', `${s.sleepH.toFixed(1)}시간`, '')}
    ${statTile('🧷', '기저귀', `소${s.pee} · 대${s.poo}`, '')}
  </section>
  <section class="card"><h2>타임라인</h2>${ev.length ? ev.map(e => `<button class="evrow" data-edit="${e.id}"><span class="t">${fmtHM(new Date(e.t))}</span><span class="i">${TYPES[e.type]?.icon || '•'}</span><span class="grow"><b>${TYPES[e.type]?.label || e.type}</b> <span class="muted">${h(evDetail(e))}</span></span><span class="by sm">${h(e.by_name || '')}</span></button>`).join('') : '<p class="muted">아직 기록이 없어요. 위 버튼을 눌러 기록하세요.</p>'}</section>
  ${importCard()}
  ${growthCard()}`;
}

function weekCharts() {
  const end = parseYMD(logDay);
  const days = [...Array(7)].map((_, i) => addAge(end, { d: i - 6 }));
  const rows = days.map(d => ({ d, ...daySummary(ymd(d)) }));
  const chart = (title, key, unit, color, fmt = v => v) => {
    const max = Math.max(1, ...rows.map(r => r[key]));
    const W = 320, H = 110, bw = 30, gap = (W - 7 * bw) / 8;
    const bars = rows.map((r, i) => {
      const bh = (r[key] / max) * 70, x = gap + i * (bw + gap), y = 85 - bh;
      return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${color}"/>
        <text x="${x + bw / 2}" y="${y - 4}" text-anchor="middle" class="cv">${r[key] ? fmt(r[key]) : ''}</text>
        <text x="${x + bw / 2}" y="102" text-anchor="middle" class="cl">${fmtMD(r.d)}</text>`;
    }).join('');
    return `<div class="chart"><div class="ct">${title} <span class="muted sm">(${unit})</span></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}"><line x1="0" y1="85" x2="${W}" y2="85" class="axis"/>${bars}</svg></div>`;
  };
  return chart('수유 횟수', 'feeds', '회', 'var(--c1)') + chart('수면', 'sleepH', '시간', 'var(--c2)', v => v.toFixed(1)) + chart('대변', 'poo', '회', 'var(--c3)');
}

/* ───── 패턴·정리 (24시간 막대) ───── */
const P_FEED = { formula: 'var(--c1)', pumped: '#d9a441', breast: '#c76b98' };
function viewPattern() {
  const n = +(localStorage.getItem('bg.pn') || 7), sh = +(localStorage.getItem('bg.psh') || 0);
  const today = ymd(new Date());
  const R = LogKit.rangePattern(Store.events(), today, n, { startHour: sh });
  const W = 340, L = 40, RW = W - L - 6, rh = 20, gap = 6, top = 18;
  const H = top + n * (rh + gap) + 8;
  const X = (t, d) => L + RW * (t - d.start) / DAY;
  const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(k => { const x = L + RW * k / 24; const hh = (sh + k) % 24; return `<line x1="${x}" y1="${top - 3}" x2="${x}" y2="${H - 6}" class="grid"/><text x="${x}" y="11" text-anchor="middle" class="cl">${hh}</text>`; }).join('');
  const rows = R.days.map((d, i) => {
    const y = top + i * (rh + gap), dd = parseYMD(d.day);
    const wd = '일월화수목금토'[dd.getDay()];
    const sl = d.sleeps.map(([a, b]) => `<rect x="${X(a, d).toFixed(1)}" y="${y + 2}" width="${Math.max(1.5, X(b, d) - X(a, d)).toFixed(1)}" height="${rh - 4}" rx="3" fill="var(--c2)" opacity=".75"><title>수면 ${fmtHM(new Date(a))}~${fmtHM(new Date(b))} (${dur(b - a)})</title></rect>`).join('');
    const fd = d.feeds.map(f => `<rect x="${(X(f.t, d) - 1.3).toFixed(1)}" y="${y}" width="2.6" height="${rh}" rx="1.3" fill="${P_FEED[f.type]}"><title>${TYPES[f.type].label} ${fmtHM(new Date(f.t))}${f.ml ? ' ' + f.ml + 'ml' : ''}</title></rect>`).join('');
    const dp = d.diapers.map(p => `<circle cx="${X(p.t, d).toFixed(1)}" cy="${y + rh + 1.5}" r="2.2" fill="${p.kind === 'pee' ? '#e8c547' : p.color && p.color !== 'normal' ? 'var(--red)' : '#8a5a2b'}"><title>${KIND[p.kind] || '기저귀'} ${fmtHM(new Date(p.t))}</title></circle>`).join('');
    const now = Date.now(), nowL = now >= d.start && now < d.end ? `<line x1="${X(now, d)}" y1="${y - 2}" x2="${X(now, d)}" y2="${y + rh + 2}" stroke="var(--red)" stroke-width="1.5"/>` : '';
    return `<g class="prow" data-pday="${d.day}"><rect x="0" y="${y - 2}" width="${W}" height="${rh + 4}" fill="transparent"/><rect x="${L}" y="${y}" width="${RW}" height="${rh}" rx="4" class="pbg"/>
      <text x="2" y="${y + 9}" class="cv">${fmtMD(dd)}</text><text x="2" y="${y + 19}" class="cl">${wd}${d.logged ? '' : ' ·'}</text>${sl}${fd}${dp}${nowL}</g>`;
  }).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${n}일 수면·수유 패턴">${ticks}${rows}</svg>
    <div class="legend sm"><span><i style="background:var(--c2)"></i>수면</span><span><i style="background:var(--c1)"></i>분유</span><span><i style="background:#c76b98"></i>모유</span><span><i style="background:#d9a441"></i>유축</span><span><i class="dot" style="background:#8a5a2b"></i>대변</span><span><i class="dot" style="background:#e8c547"></i>소변</span></div>`;
  const s = R.summary;
  const hm = ms => ms == null ? '-' : dur(ms);
  const tiles = s ? `<section class="stats3">
    ${statTile('🍼', '수유/일', `${s.feedCount.toFixed(1)}회`, s.avgGapMs ? `간격 ${hm(s.avgGapMs)}` : '')}
    ${statTile('😴', '수면/일', `${(s.sleepMs / 3600000).toFixed(1)}시간`, `최장 ${hm(s.longestMs)}`)}
    ${statTile('🍶', '분유·유축/일', s.ml ? `${Math.round(s.ml)} ml` : '-', s.ml && s.feedCount ? `1회 약 ${Math.round(s.ml / s.feedCount)} ml` : '')}
  </section>` : '';
  return `<div class="chips">${[7, 14].map(k => `<button class="chip ${n === k ? 'on' : ''}" data-pn="${k}">${k}일</button>`).join('')}
    <span class="muted sm" style="align-self:center;margin-left:6px">하루 시작</span>${[0, 6, 8].map(k => `<button class="chip ${sh === k ? 'on' : ''}" data-psh="${k}">${k}시</button>`).join('')}</div>
  ${tiles}
  <section class="card"><h2>수면·수유 패턴 <small>날짜를 누르면 그날 기록</small></h2>${svg}</section>
  <section class="card"><h2>자동 정리 <small>최근 ${n}일 중 기록 있는 ${s ? s.days : 0}일</small></h2>${s ? `<ul class="sum">${patternLines(R).map(t => `<li>${h(t)}</li>`).join('')}</ul><button class="btn ghost sm" id="p-copy">카톡용으로 복사</button>` : '<p class="muted">아직 기록이 없어요. 기록하거나 수기 기록지를 가져오면 여기에 정리돼요.</p>'}
    <p class="muted sm">밤잠 = 20시~08시 사이 수면. 수유 간격은 20분 이내로 이어진 수유를 한 번으로 봐요. 기록이 빠진 날은 평균에서 빠집니다.</p></section>
  <section class="card"><h2>최근 7일 막대</h2>${weekCharts()}</section>`;
}
function patternLines(R) {
  const s = R.summary, t = R.trend; if (!s) return [];
  const hm = ms => ms == null ? '-' : dur(ms);
  const arrow = (x, unit, fmt, eps) => x && Math.abs(x.d) >= eps ? ` (최근 3일 ${fmt(x.r)}${unit}, 그 전보다 ${x.d > 0 ? '↑' : '↓'} ${fmt(Math.abs(x.d))}${unit})` : '';
  const out = [];
  out.push(`수유: 하루 평균 ${s.feedCount.toFixed(1)}회, 평균 간격 ${hm(s.avgGapMs)}${arrow(t?.feedCount, '회', v => v.toFixed(1), 0.8)}`);
  if (s.ml) out.push(`분유·유축량: 하루 평균 ${Math.round(s.ml)} ml${arrow(t?.ml, ' ml', v => Math.round(v), 40)}`);
  out.push(`수면: 하루 평균 ${(s.sleepMs / 3600000).toFixed(1)}시간 (밤 ${(s.nightMs / 3600000).toFixed(1)} · 낮 ${(s.dayMs / 3600000).toFixed(1)})${arrow(t?.sleepMs, '시간', v => (v / 3600000).toFixed(1), 3600000)}`);
  out.push(`가장 길게 이어 잔 시간: 평균 ${hm(s.longestMs)}, 최장 ${hm(s.longestMaxMs)}${t?.longestMs && Math.abs(t.longestMs.d) >= 20 * 60000 ? ` — 최근 ${t.longestMs.d > 0 ? '늘어나는' : '줄어드는'} 중` : ''}`);
  out.push(`기저귀: 소변 평균 ${s.pee.toFixed(1)}회, 대변 ${s.poo.toFixed(1)}회`);
  const last = R.days[R.days.length - 1];
  if (last.logged && last.feeds.length) out.push(`오늘 마지막 수유 ${fmtHM(new Date(last.feeds[last.feeds.length - 1].t))}`);
  return out;
}

/* ───── 수기 기록지 가져오기 (사진 → Claude / 텍스트 붙여넣기) ───── */
function importCard() {
  const key = !!localStorage.getItem('bg.akey');
  return `<section class="card"><h2>📝 수기 기록지 <small>이모님이 손으로 쓴 기록 옮기기</small></h2>
    <div class="btnrow"><a class="btn ghost sm" href="sheet.html" target="_blank" rel="noopener">🖨️ 기록지 인쇄</a>
    <button class="btn sm" id="imp-photo">📷 사진으로 가져오기</button>
    <button class="btn ghost sm" id="imp-text">⌨️ 텍스트 붙여넣기</button></div>
    ${key ? '' : '<p class="muted sm">사진 자동 인식은 설정 → "기록지 사진 인식"에 Claude API 키를 넣으면 켜져요. 키가 없으면 사진을 Claude 대화에 올려 받은 텍스트를 붙여넣어도 돼요.</p>'}
    <input type="file" id="imp-file" accept="image/*" multiple hidden></section>`;
}

async function shrinkImage(file, max = 1800) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}

let _anthropic = null;
async function readSheetPhotos(files) {
  const apiKey = localStorage.getItem('bg.akey');
  if (!apiKey) throw new Error('설정에서 Claude API 키를 먼저 넣어주세요.');
  if (!_anthropic) _anthropic = (await import('https://esm.sh/@anthropic-ai/sdk@1.22.0')).default;
  const client = new _anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const images = [];
  for (const f of files) images.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await shrinkImage(f) } });
  const req = {
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    output_config: { effort: 'high', format: { type: 'json_schema', schema: LogKit.SHEET_SCHEMA } },
    messages: [{ role: 'user', content: [...images, { type: 'text', text: LogKit.SHEET_PROMPT + `\n오늘 날짜: ${ymd(new Date())} (기록지에 연도가 없으면 이 연도로)` }] }],
  };
  let res;
  try {
    // 안전 분류기가 거절하면 서버가 다른 모델로 이어서 처리 (server-side fallback)
    res = await client.beta.messages.create({ ...req, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof _anthropic.BadRequestError && /fallback/i.test(e.message)) res = await client.messages.create(req);
    else if (e instanceof _anthropic.AuthenticationError) throw new Error('API 키가 맞지 않아요. 설정에서 다시 확인해주세요.');
    else if (e instanceof _anthropic.RateLimitError) throw new Error('요청이 많아 잠시 막혔어요. 1분 뒤 다시 해주세요.');
    else throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error('사진을 읽지 못했어요(거절됨). 텍스트 붙여넣기를 이용해주세요.');
  if (res.stop_reason === 'max_tokens') throw new Error('기록이 너무 길어 끊겼어요. 사진을 한 장씩 올려주세요.');
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  return JSON.parse(text);
}

function pagesToPreview(pages) {
  const existing = Store.events(), psh = +(localStorage.getItem('bg.psh') || 0);
  const build = p => {
    const sh = Number.isInteger(p.day_start_hour) ? p.day_start_hour : psh;
    if (!p.date) return [];
    const o = { existing, startHour: sh };
    return [...LogKit.pageExtrasToEvents(p, p.date, o), ...LogKit.rowsToEvents(p.rows || [], p.date, o)]
      .map((it, i) => ({ ...it, _i: i })).sort((a, b) => (a.t ? Date.parse(a.t) : 9e15) - (b.t ? Date.parse(b.t) : 9e15) || a._i - b._i);
  };
  return pages.map(p => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : null;
    const pg = { ...p, date, writer: p.writer, handoff: p.handoff_note || p.handoff || null, supplies: p.supplies_low || [], rows: p.rows || [],
      day_start_hour: Number.isInteger(p.day_start_hour) ? p.day_start_hour : psh };
    pg.rebuild = () => { pg.items = build(pg); };
    pg.rebuild();
    return pg;
  });
}

/* 가져온 하루를 한눈에: 숫자 타일 + 24시간 띠 + 주의 신호 */
const shortDur = ms => { const m = Math.round(ms / 60000), hh = Math.floor(m / 60), mm = m % 60; return hh ? `${hh}시간${mm ? ` ${mm}분` : ''}` : `${mm}분`; };
function importDigest(p, picked) {
  const its = p.items.filter((it, i) => it.t && picked(i));
  const feeds = its.filter(i => ['formula', 'pumped', 'breast'].includes(i.type));
  const ml = feeds.reduce((s, i) => s + (+i.data.ml || 0), 0);
  const di = its.filter(i => i.type === 'diaper');
  const pee = di.filter(i => i.data.kind !== 'poo').length, poo = di.filter(i => i.data.kind !== 'pee').length;
  const sl = its.filter(i => i.type === 'sleep' && i.t_end).map(i => [Date.parse(i.t), Date.parse(i.t_end)]);
  const slMs = sl.reduce((s, [a, b]) => s + (b - a), 0), longest = sl.reduce((m, [a, b]) => Math.max(m, b - a), 0);
  const sh = p.day_start_hour || 0, d0 = parseYMD(p.date), start = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate(), sh).getTime();
  const W = 340, L = 6, RW = W - 12, X = t => L + RW * Math.min(1, Math.max(0, (t - start) / DAY));
  const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(k => `<line x1="${L + RW * k / 24}" y1="14" x2="${L + RW * k / 24}" y2="58" class="grid"/><text x="${L + RW * k / 24}" y="10" text-anchor="middle" class="cl">${(sh + k) % 24}</text>`).join('');
  const night = [...Array(24)].map((_, k) => { const hh = (sh + k) % 24; return hh >= 20 || hh < 7 ? `<rect x="${L + RW * k / 24}" y="16" width="${RW / 24 + .2}" height="40" fill="var(--c2)" opacity=".06"/>` : ''; }).join('');
  const bars = sl.map(([a, b]) => `<rect x="${X(a).toFixed(1)}" y="18" width="${Math.max(2, X(b) - X(a)).toFixed(1)}" height="14" rx="4" fill="var(--c2)" opacity=".8"><title>수면 ${fmtHM(new Date(a))}~${fmtHM(new Date(b))}</title></rect>`).join('');
  const fd = feeds.map(f => { const x = X(Date.parse(f.t)).toFixed(1); return `<rect x="${x - 1.4}" y="36" width="2.8" height="12" rx="1.4" fill="${P_FEED[f.type]}"/>${f.data.ml ? `<text x="${x}" y="57" text-anchor="middle" class="ml">${f.data.ml}</text>` : ''}`; }).join('');
  const dp = di.map(p2 => `<circle cx="${X(Date.parse(p2.t)).toFixed(1)}" cy="64" r="2.6" fill="${p2.data.kind === 'pee' ? '#e8c547' : ['pale', 'red'].includes(p2.data.color) ? 'var(--red)' : '#8a5a2b'}"/>`).join('');
  const flags = [];
  di.filter(x => ['pale', 'red'].includes(x.data.color)).forEach(x => flags.push(`${fmtHM(new Date(x.t))} 대변 색 ${x.data.color === 'pale' ? '흰색·회색' : '빨강·검정'}`));
  its.filter(x => x.type === 'temp' && +x.data.c >= 38).forEach(x => flags.push(`체온 ${x.data.c}도`));
  const ft = feeds.map(f => Date.parse(f.t)).sort((a, b) => a - b), gaps = ft.slice(1).map((t, i) => t - ft[i]).filter(g => g > 20 * 60000);
  const nightMs = sl.reduce((s2, [a, b]) => { let m = 0; for (let t = a; t < b; t += 300000) { const hh = new Date(t).getHours(); if (hh >= 20 || hh < 7) m += Math.min(300000, b - t); } return s2 + m; }, 0);
  const line = [gaps.length ? `수유 간격 평균 <b>${shortDur(gaps.reduce((a, b) => a + b, 0) / gaps.length)}</b>` : '', nightMs ? `밤잠(20~07시) <b>${shortDur(nightMs)}</b>` : '', ft.length ? `마지막 수유 <b>${fmtHM(new Date(ft[ft.length - 1]))}</b>` : ''].filter(Boolean).join(' · ');
  const unsure = new Set(p.items.filter(i => i.warn && !/대략/.test(i.warn)).map(i => i.row || i)).size;
  const wt = its.find(i => i.type === 'growth' && i.data.kg);
  const tile = (ic, big, lab) => `<div class="dg-t"><span class="ic">${ic}</span><b>${big}</b><small>${lab}</small></div>`;
  return `${flags.length ? `<div class="dg-flag">🚨 확인해 주세요: ${flags.map(h).join(' · ')}</div>` : ''}
    <div class="dg-tiles">
      ${tile('🍼', ml ? `${ml}<i>ml</i>` : `${feeds.length}<i>회</i>`, ml ? `${feeds.length}회 먹음` : '수유')}
      ${tile('😴', slMs ? `${(slMs / 3600000).toFixed(1)}<i>시간</i>` : '–', longest ? `최장 ${shortDur(longest)}` : '잠')}
      ${tile('💧', `${pee}`, '소변')}
      ${tile('💩', `${poo}`, '대변')}
    </div>
    <svg class="dg-svg" viewBox="0 0 ${W} 70" role="img" aria-label="하루 흐름">${night}${ticks}${bars}${fd}${dp}</svg>
    ${line ? `<p class="dg-line">${line}</p>` : ''}
    <div class="legend sm"><span><i style="background:var(--c2)"></i>잠</span><span><i style="background:var(--c1)"></i>분유(숫자 ml)</span><span><i class="dot" style="background:#e8c547"></i>소변</span><span><i class="dot" style="background:#8a5a2b"></i>대변</span></div>
    ${wt ? `<p class="dg-line">⚖️ 몸무게 <b>${wt.data.kg} kg</b>${(() => { const t0 = Date.parse(wt.t), prev = Store.events().filter(e => !e.deleted && e.type === 'growth' && e.data?.kg && Date.parse(e.t) < t0 - 3600000).sort((a, b) => Date.parse(b.t) - Date.parse(a.t))[0];
      if (!prev) return ''; const g = Math.round((wt.data.kg - prev.data.kg) * 1000), days = Math.max(1, Math.round((t0 - Date.parse(prev.t)) / DAY));
      return ` <span class="muted sm">· ${fmtMD(new Date(prev.t))} ${prev.data.kg}kg보다 ${g >= 0 ? '+' : ''}${g}g (${days}일, 하루 ${g >= 0 ? '+' : ''}${Math.round(g / days)}g)</span>`; })()}</p>` : ''}
    ${p.supplies.length || p.handoff || unsure ? `<div class="dg-notes">
      ${p.supplies.length ? `<div>🛒 떨어져 가요: ${p.supplies.map(s => `<span class="pill amber">${h(s)}</span>`).join(' ')}</div>` : ''}
      ${p.handoff ? `<div>💬 ${h(p.handoff)}</div>` : ''}
      ${unsure ? `<div class="muted sm">⚠️ 읽기 애매한 칸 ${unsure}개 — 아래 목록에서 노란 표시를 확인해 주세요</div>` : ''}</div>` : ''}`;
}

function openImportPreview(pages, sourceLabel) {
  const dlg = $('#sheet');
  const sel = pages.map(p => p.items.map(it => !it.dup && !!it.t));
  const birth = fam().birth_date ? parseYMD(fam().birth_date) : null;
  const draw = () => {
    const total = sel.flat().filter(Boolean).length;
    dlg.innerHTML = `<form method="dialog" class="sheet">
      <h2>📝 ${h(sourceLabel)} 정리</h2>
      ${pages.map((p, pi) => { const d = p.date ? parseYMD(p.date) : null; const dp = d && birth ? Math.round((d - birth) / DAY) : null;
        return `<div class="imp-page">
        <div class="dg-head"><div><b class="dg-date">${d ? `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})` : '날짜를 골라주세요'}</b>${dp != null && dp >= 0 ? ` <span class="pill gray">D+${dp}</span>` : ''}</div>${p.writer ? `<span class="pill green">✍️ ${h(p.writer)}</span>` : ''}</div>
        ${p.date ? importDigest(p, i => sel[pi][i]) : '<p class="note">기록지 날짜를 읽지 못했어요. 아래에서 날짜를 골라주세요.</p>'}
        <details class="dg-list" ${p.date ? '' : 'open'}><summary>항목 ${p.items.length}개 · 하나씩 보고 고르기 <span class="muted sm">(${sel[pi].filter(Boolean).length}개 저장 예정)</span></summary>
          <label class="fld">기록지 날짜 <span class="muted sm">· ${p.day_start_hour ? `${p.day_start_hour}시 전 시각은 다음 날로` : '자정 넘은 시각은 다음 날로'} 자동 계산</span><input type="date" data-pdate="${pi}" value="${h(p.date || '')}"></label>
          ${p.items.map((it, ii) => `<label class="imp-row ${it.dup ? 'dup' : ''}"><input type="checkbox" data-pi="${pi}" data-ii="${ii}" ${sel[pi][ii] ? 'checked' : ''} ${it.t ? '' : 'disabled'}>
            <span class="t">${it.t ? fmtHM(new Date(it.t)) + (it.t_end ? '<br>~' + fmtHM(new Date(it.t_end)) : '') : '--:--'}</span><span class="ic">${TYPES[it.type].icon}</span>
            <span class="grow"><b>${TYPES[it.type].label}</b> <span class="muted">${h(evDetail({ ...it, t_end: it.t_end }))}</span>${it.warn ? (/대략/.test(it.warn) ? ' <span class="muted sm">· 시각 대략</span>' : ` <span class="warn">⚠️ ${h(it.warn)}</span>`) : ''}${it.dup ? ' <span class="pill gray">이미 있음</span>' : ''}</span></label>`).join('') || '<p class="muted">읽은 항목이 없어요.</p>'}
        </details></div>`; }).join('')}
      <div class="actions"><button type="button" class="btn ghost" id="imp-cancel">취소</button><button type="submit" class="btn" id="imp-ok">${total}건 저장</button></div></form>`;
    dlg.querySelectorAll('[data-pdate]').forEach(inp => inp.onchange = () => { const p = pages[+inp.dataset.pdate]; p.date = inp.value || null; p.rebuild(); sel[+inp.dataset.pdate] = p.items.map(it => !it.dup && !!it.t); draw(); });
    dlg.querySelectorAll('[data-ii]').forEach(cb => cb.onchange = () => { sel[+cb.dataset.pi][+cb.dataset.ii] = cb.checked; const open = [...dlg.querySelectorAll('details.dg-list')].map(x => x.open); const top = dlg.scrollTop; draw(); dlg.querySelectorAll('details.dg-list').forEach((x, i) => x.open = open[i]); dlg.scrollTop = top; });
    $('#imp-cancel').onclick = () => dlg.close();
    dlg.querySelector('form').onsubmit = () => {
      let n = 0;
      pages.forEach((p, pi) => p.items.forEach((it, ii) => {
        if (!sel[pi][ii] || !it.t) return;
        Store.upsertEvent({ type: it.type, data: it.data, t: it.t, t_end: it.t_end ?? null, by_name: (p.writer || S().me) + ' (기록지)' });
        n++;
      }));
      pages.forEach(p => {
        const note = [p.supplies.length ? `떨어져 가요: ${p.supplies.join(', ')}` : '', p.handoff || ''].filter(Boolean).join(' · ');
        if (note && p.date) { Store.upsertEvent({ type: 'memo', data: { note: '[기록지 전할 말] ' + note, src: 'sheet' }, t: new Date(parseYMD(p.date).getTime() + ((p.day_start_hour || 0) + 23.9) * 3600000).toISOString(), by_name: (p.writer || S().me) + ' (기록지)' }); n++; }
      });
      if (pages[0]?.date) { logDay = pages[0].date; logMode = 'pattern'; localStorage.setItem('bg.logmode', 'pattern'); }
      toast(`${n}건 저장했어요`);
    };
  };
  draw();
  if (!dlg.open) dlg.showModal();
}

function openTextImport() {
  const dlg = $('#sheet');
  dlg.innerHTML = `<form method="dialog" class="sheet"><h2>⌨️ 텍스트로 가져오기</h2>
    <p class="muted sm">기록지 내용을 아래 형식으로 붙여넣으세요. Claude 대화에 기록지 사진을 올리면 이 형식으로 정리해 드려요.</p>
    <textarea id="imp-ta" rows="10" class="ta" placeholder="날짜 2027-01-20
07:10 분유 80 소변
08:00~09:30 수면
09:40 모유 좌10 우5 대변 묽음
22:40~01:10 잠
01:30 분유 90
03:10 분유 120 소대 메모 많이 토함"></textarea>
    <label class="fld">날짜 줄이 없을 때 쓸 날짜<input type="date" id="imp-d" value="${logDay}"></label>
    <div class="actions"><button type="button" class="btn ghost" id="imp-c">취소</button><button type="button" class="btn" id="imp-go">확인하기</button></div></form>`;
  $('#imp-c').onclick = () => dlg.close();
  $('#imp-go').onclick = () => {
    const days = LogKit.parseText($('#imp-ta').value, +($('#imp-d').value || logDay).slice(0, 4));
    if (!days.length) return toast('읽을 수 있는 줄이 없어요');
    const pages = days.map(d => ({ ...d, date: d.date || $('#imp-d').value, writer: null, handoff_note: d.handoff_note || null, rows: d.rows }));
    openImportPreview(pagesToPreview(pages), '붙여넣은 기록');
  };
  dlg.showModal();
}

/* ───── 일정 ───── */
function viewSchedule() {
  const items = windowItems();
  if (!items.length) return `<section class="card"><p>설정에서 출생일 또는 출산예정일을 입력하세요.</p></section>`;
  const f = schedFilter;
  const list = items.filter(it => f === 'all' || it.kind === f);
  const today = startOfDay(new Date());
  const groups = [
    ['지금 / 지남', list.filter(it => !it.done && it.start <= today)],
    ['예정', list.filter(it => !it.done && it.start > today)],
    ['완료', list.filter(it => it.done)],
  ];
  return `${!born() ? '<p class="note">⚠️ 아직 출생 전이라 <b>출산예정일 기준</b>으로 계산했어요. 출생일을 입력하면 다시 계산됩니다.</p>' : ''}
  ${timelineSVG(items)}
  <div class="chips">${[['all', '전체'], ['vax', '💉 접종'], ['check', '🩺 검진'], ['task', '📌 할 일']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-sf="${k}">${l}</button>`).join('')}</div>
  ${groups.map(([t, arr]) => arr.length ? `<section class="card"><h2>${t} <small>${arr.length}</small></h2>${(t === '예정' && !window.__schedAll ? arr.filter(it => it.start <= addAge(today, { m: 6 })) : arr).map(schedRow).join('')}
    ${t === '예정' && !window.__schedAll && arr.some(it => it.start > addAge(today, { m: 6 })) ? '<button class="btn ghost sm" data-schedall="1">6개월 이후 일정 모두 보기</button>' : ''}</section>` : '').join('')}
  <p class="muted sm">접종 일정은 질병관리청 표준예방접종일정 기반이며, 실제 접종일은 소아과 예진 결과를 따르세요. 선택접종(수막구균 등)은 소아과와 상의.</p>`;
}

function timelineSVG(items) {
  // 0~24개월 가로 타임라인 (접종·검진 마커 + 오늘 선)
  const b = base(); const W = 340, H = 92, L = 14, R = 326; items = items.flatMap(it => it.members || [it]);
  const x = d => L + (R - L) * Math.min(1, Math.max(0, (d - b) / (addAge(b, { m: 24 }) - b)));
  const ticks = [0, 2, 4, 6, 9, 12, 15, 18, 24].map(m => { const xx = x(addAge(b, { m })); return `<line x1="${xx}" y1="44" x2="${xx}" y2="50" class="axis"/><text x="${xx}" y="62" text-anchor="middle" class="cl">${m}</text>`; }).join('');
  const marks = items.filter(it => it.start <= addAge(b, { m: 24 })).map(it => {
    const xx = x(it.start), y = it.kind === 'vax' ? 30 : it.kind === 'check' ? 20 : 10;
    const c = it.done ? 'var(--ok)' : it.kind === 'vax' ? 'var(--c1)' : it.kind === 'check' ? 'var(--c2)' : 'var(--c3)';
    return `<circle cx="${xx}" cy="${y}" r="4" fill="${c}"><title>${h(it.name)} ${fmtYMD(it.start)}</title></circle>`;
  }).join('');
  const tx = x(new Date());
  return `<div class="card tl"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="0~24개월 일정 타임라인">
    <line x1="${L}" y1="47" x2="${R}" y2="47" class="axis"/>${ticks}${marks}
    <line x1="${tx}" y1="4" x2="${tx}" y2="52" stroke="var(--red)" stroke-width="2"/><text x="${tx}" y="76" text-anchor="middle" class="cv" fill="var(--red)">오늘</text>
    <text x="${L}" y="88" class="cl">개월 →</text>
    <circle cx="200" cy="85" r="4" fill="var(--c1)"/><text x="207" y="88" class="cl">접종</text>
    <circle cx="240" cy="85" r="4" fill="var(--c2)"/><text x="247" y="88" class="cl">검진</text>
    <circle cx="280" cy="85" r="4" fill="var(--c3)"/><text x="287" y="88" class="cl">할 일</text>
  </svg></div>`;
}



/* ───── 인수인계 · 다음 수유 · 주말 교대 · 조리원 퇴소 ───── */
function handoffSummary(hours) {
  const since = Date.now() - hours * 3600000;
  const ev = Store.events().filter(e => Date.parse(e.t) >= since);
  const feeds = ev.filter(e => ['formula', 'breast', 'pumped'].includes(e.type));
  const ml = feeds.reduce((a, e) => a + (+e.data?.ml || 0), 0);
  const sleepMs = ev.filter(e => e.type === 'sleep').reduce((a, e) => a + Math.max(0, (e.t_end ? Date.parse(e.t_end) : Date.now()) - Math.max(Date.parse(e.t), since)), 0);
  const pee = ev.filter(e => e.type === 'diaper' && ['pee', 'both'].includes(e.data?.kind)).length;
  const poo = ev.filter(e => e.type === 'diaper' && ['poo', 'both'].includes(e.data?.kind)).length;
  const lastFeed = Store.events().find(e => ['formula', 'breast', 'pumped'].includes(e.type));
  const notes = ev.filter(e => ['temp', 'med', 'memo'].includes(e.type) || e.data?.note).slice(0, 5);
  const lines = [
    `🍼 수유 ${feeds.length}회${ml ? ` (분유·유축 ${ml} ml)` : ''}${lastFeed ? ` · 마지막 ${fmtHM(new Date(lastFeed.t))}` : ''}`,
    `😴 수면 ${dur(sleepMs)}${running().some(e => e.type === 'sleep') ? ' · 지금 자는 중' : ''}`,
    `🧷 소변 ${pee} · 대변 ${poo}`,
    ...notes.map(e => `${TYPES[e.type]?.icon || '•'} ${fmtHM(new Date(e.t))} ${TYPES[e.type]?.label || ''} ${evDetail(e)}`),
  ];
  return lines;
}
function nextFeedGuess() {
  const fs = Store.events().filter(e => ['formula', 'breast', 'pumped'].includes(e.type)).slice(0, 7);
  if (fs.length < 3) return null;
  const gaps = []; for (let i = 0; i < fs.length - 1; i++) gaps.push(Date.parse(fs[i].t) - Date.parse(fs[i + 1].t));
  gaps.sort((a, b) => a - b); const med = gaps[Math.floor(gaps.length / 2)];
  if (med < 30 * 60000 || med > 8 * 3600000) return null;
  return { at: new Date(Date.parse(fs[0].t) + med), gap: med };
}
function handoffCard() {
  let hrs = +(localStorage.getItem('bg.hoff') || 12);
  const lines = handoffSummary(hrs);
  const nf = nextFeedGuess();
  return `<section class="card handoff"><h2>🔄 인수인계 <small>최근 ${hrs}시간 · 교대할 때 이것만 보세요</small></h2>
    <div class="chips">${[6, 12, 24].map(x => `<button class="chip ${x === hrs ? 'on' : ''}" data-hoff="${x}">${x}시간</button>`).join('')}<button class="chip" id="hoff-copy">📋 복사</button></div>
    <ul class="hl">${lines.map(l => `<li>${h(l)}</li>`).join('')}</ul>
    ${nf ? `<p class="nextfeed">⏱ 다음 수유 예상 <b>${fmtHM(nf.at)}</b> 전후 <span class="muted sm">(최근 간격 중앙값 ${dur(nf.gap)} · 배고픔 신호가 우선)</span></p>` : ''}</section>`;
}
const DISCHARGE = [
  { key: 'dc-feed', name: '조리원에서 마지막 1~2일 수유량·간격 기록 받아오기 (분유 종류·1회량)' },
  { key: 'dc-formula', name: '같은 분유·젖병·젖꼭지 단계 집에 준비' },
  { key: 'dc-bath', name: '퇴소 전 목욕 한 번 직접 해보기 (선생님 옆에서)' },
  { key: 'dc-vax', name: 'BCG(4주 이내) 접종 여부, 1개월 B형간염(6가 계획이면 생략), 영유아검진 1차(14~35일) 일정 확인' },
  { key: 'dc-carseat', name: '카시트 장착 확인 (뒤보기, 패딩 벗기고)' },
  { key: 'dc-crib', name: '집 아기 침대: 평평·단단·빈 침대 / 실내 온도·가습 확인' },
  { key: 'dc-nanny', name: '이모님 첫 출근 전: 앱 초대, 수유·수면 루틴·안전 수면 원칙 공유' },
  { key: 'dc-night', name: '첫 주 밤 수유 교대표 정하기 (한 사람 4~5시간 연속 수면)' },
];
function dischargeCard(b) {
  const d = Math.floor((startOfDay(new Date()) - b) / DAY);
  if (d < 7 || d > 21) return '';
  const done = DISCHARGE.filter(x => S().tasks[x.key]).length;
  if (done === DISCHARGE.length) return '';
  return `<section class="card"><h2>🏠 조리원 퇴소 준비 <small>${done}/${DISCHARGE.length} · 보통 2주 전후</small></h2>${DISCHARGE.map(x => checkRow(x.key, x.name)).join('')}</section>`;
}
function weekendCard() {
  const now = new Date(), dow = now.getDay();
  if (![5, 6, 0].includes(dow)) return '';
  const sat = addAge(startOfDay(now), { d: dow === 5 ? 1 : dow === 6 ? 0 : -1 });
  const key = `wk-${ymd(sat)}`;
  return `<section class="card"><h2>🛌 주말 교대 수면 <small>${fmtMD(sat)}~${fmtMD(addAge(sat, { d: 1 }))}</small></h2>
    <p class="sm">이모님이 쉬는 주말엔 부모 둘이 오전을 나눠 한 사람씩 늦잠(최소 4~5시간 연속)을 보장하세요. 수면 부족은 산후우울의 위험 요인입니다.</p>
    ${checkRow(key + '-plan', '토요일 오전 / 일요일 오전 담당 정함')}${checkRow(key + '-sat', '토요일 교대 수면 했음')}${checkRow(key + '-sun', '일요일 교대 수면 했음')}</section>`;
}

/* ───── 하루 흐름 ───── */
const hm2min = v => { const [a, b] = (v || '07:00').split(':').map(Number); return a * 60 + b; };
const min2hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
function seedRand(seed) { let x = seed % 2147483647; if (x <= 0) x += 2147483646; return () => (x = x * 16807 % 2147483647) / 2147483647; }
function playsFor(am, n, seed) {
  const pool = PLAYS.filter(p => am >= p.a[0] && am < p.a[1]);
  const r = seedRand(seed), doms = Object.keys(DOMAIN), out = [];
  const shuffled = pool.map(p => [r(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  for (let i = 0; out.length < n && i < 50; i++) { const d = doms[(i + Math.floor(r() * 5)) % 5]; const p = shuffled.find(q => q.d === d && !out.includes(q)); if (p) out.push(p); }
  return out;
}
function dayFlow(b, day) {
  const am = ageMonthsFloat(b, day);
  const F = FLOW.find(f => am >= f.from && am < f.to) || FLOW[FLOW.length - 1];
  const W = hm2min(localStorage.getItem('bg.wake') || '07:00'), B = hm2min(localStorage.getItem('bg.bed') || '20:00');
  const span = (B > W ? B - W : B + 1440 - W);
  const seed = +ymd(day).replace(/-/g, '') + (+localStorage.getItem('bg.shuffle') || 0);
  const nPlay = F.slots.filter(x => x[1] === 'play').length;
  const plays = playsFor(am, nPlay, seed);
  let pi = 0;
  const items = F.slots.map(([f, type, label], i) => {
    const p = type === 'play' ? plays[pi++] : null;
    return { i, t: W + f * span, type, label: p ? p.t : label, play: p };
  });
  return { F, items, am };
}
const FLOW_ICON = { feed: '🍼', nap: '😴', play: '🎈', meal: '🍚', walk: '🚶', bath: '🛁', bed: '🌙', snack: '🍎' };
function flowCard(b) {
  const now = new Date(), key = ymd(now), { F, items } = dayFlow(b, now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const next = items.find(x => x.t >= nowMin) || items[items.length - 1];
  const done = items.filter(x => S().tasks[`flow-${key}-${x.i}`]).length;
  return `<details class="card flow" id="flowcard"><summary><h2>⏰ 오늘의 하루 흐름 <small>${F.label} · ${done}/${items.length}</small></h2>
      <div class="muted sm">다음: <b>${min2hm(next.t)} ${FLOW_ICON[next.type]} ${h(next.label)}</b> · 펼치기 ▾</div></summary>
    <p class="sm muted">${h(F.note)}</p>
    <div class="flowmeta"><span>😴 낮잠 ${h(F.naps)}</span><span>🍼 ${h(F.feeds)}</span><span>⏱ 깨어있는 시간 ${h(F.awake)}</span></div>
    <div class="timeset"><label>☀️ 기상 <input type="time" id="fw" value="${h(localStorage.getItem('bg.wake') || '07:00')}"></label><label>🌙 밤잠 <input type="time" id="fb" value="${h(localStorage.getItem('bg.bed') || '20:00')}"></label><button class="btn sm ghost" id="fshuffle">🔀 놀이 바꾸기</button></div>
    ${items.map(x => { const k = `flow-${key}-${x.i}`, d = S().tasks[k]; return `<label class="row check flowrow ${d ? 'done' : ''} ${x === next ? 'nextup' : ''}"><input type="checkbox" data-task="${k}" ${d ? 'checked' : ''}><span class="ft">${min2hm(x.t)}</span><div class="grow"><b>${FLOW_ICON[x.type]} ${h(x.label)}</b>${x.play ? `<div class="sm muted">${DOMAIN[x.play.d]} · ${h(x.play.h)}</div>` : ''}${d ? `<div class="by sm">✓ ${h(d.by_name || '')}</div>` : ''}</div></label>`; }).join('')}
    <p class="sm muted">시각은 예시입니다. 순서(먹기 → 놀기 → 자기)를 일정하게 유지하는 것이 핵심이고, 아기의 배고픔·졸음 신호가 항상 우선입니다. 체크는 가족과 공유됩니다.</p></details>`;
}
function playCard(b) {
  const am = ageMonthsFloat(b);
  const ps = playsFor(am, 3, +ymd(new Date()).replace(/-/g, '') * 7 + (+localStorage.getItem('bg.shuffle') || 0));
  return `<section class="card"><h2>🎈 오늘의 놀이 3가지 <small>매일 바뀜</small></h2>${ps.map(p => `<div class="row"><div class="grow"><b>${h(p.t)}</b> <span class="pill gray">${DOMAIN[p.d]}</span><div class="sm muted">${h(p.h)}</div></div></div>`).join('')}</section>`;
}

/* ───── 성장 곡선 (WHO LMS) ───── */
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const pnorm = z => 0.5 * (1 + erf(z / Math.SQRT2));
function lmsAt(tab, m) { const a = WHO_LMS[tab]; const i = Math.max(0, Math.min(a.length - 2, Math.floor(m))); const f = Math.min(1, Math.max(0, m - i)); return a[i].map((v, k) => v + (a[i + 1][k] - v) * f); }
function zOf(tab, m, x) { const [L, M, S2] = lmsAt(tab, m); return L === 0 ? Math.log(x / M) / S2 : (Math.pow(x / M, L) - 1) / (L * S2); }
function valAt(tab, m, z) { const [L, M, S2] = lmsAt(tab, m); return L === 0 ? M * Math.exp(S2 * z) : M * Math.pow(1 + L * S2 * z, 1 / L); }
let growthKind = 'wfa';
function growthCard() {
  const b = birth(); if (!b) return '';
  const sex = localStorage.getItem('bg.sex') || 'g';
  const field = { wfa: 'kg', lfa: 'cm', hcfa: 'head' }[growthKind];
  const unit = { wfa: 'kg', lfa: 'cm', hcfa: 'cm' }[growthKind];
  const tab = `${growthKind}_${sex}`;
  const pts = Store.events().filter(e => e.type === 'growth' && +e.data?.[field] > 0)
    .map(e => ({ m: ageMonthsFloat(b, new Date(e.t)), v: +e.data[field] })).filter(p => p.m >= 0 && p.m <= 24).sort((a, c) => a.m - c.m);
  const maxM = Math.min(24, Math.max(6, Math.ceil(Math.max(ageMonthsFloat(b), ...pts.map(p => p.m)) / 3) * 3 + 3));
  const W = 340, H = 220, L = 34, R = 330, T = 10, Bt = 190;
  const zs = [[-1.881, 'P3'], [-1.036, 'P15'], [0, 'P50'], [1.036, 'P85'], [1.881, 'P97']];
  const lo = valAt(tab, 0, -2.2), hi = valAt(tab, maxM, 2.2);
  const X = m => L + (R - L) * m / maxM, Y = v => Bt - (Bt - T) * (v - lo) / (hi - lo);
  const curve = z => { let d = ''; for (let m = 0; m <= maxM + 1e-9; m += maxM / 48) d += `${d ? 'L' : 'M'}${X(m).toFixed(1)},${Y(valAt(tab, m, z)).toFixed(1)}`; return d; };
  const band = (z1, z2) => { let d = '', back = []; for (let m = 0; m <= maxM + 1e-9; m += maxM / 48) { d += `${d ? 'L' : 'M'}${X(m).toFixed(1)},${Y(valAt(tab, m, z2)).toFixed(1)}`; back.unshift(`L${X(m).toFixed(1)},${Y(valAt(tab, m, z1)).toFixed(1)}`); } return d + back.join('') + 'Z'; };
  const yt = []; const step = (hi - lo) > 20 ? 5 : (hi - lo) > 8 ? 2 : 1; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) yt.push(v);
  const xt = []; for (let m = 0; m <= maxM; m += maxM > 12 ? 3 : 1) xt.push(m);
  const last = pts[pts.length - 1];
  const pct = last ? pnorm(zOf(tab, last.m, last.v)) * 100 : null;
  return `<section class="card"><h2>📈 성장 곡선 <small>WHO 성장표준 · ${sex === 'g' ? '여아' : '남아'}</small></h2>
    <div class="chips">${[['wfa', '체중'], ['lfa', '키'], ['hcfa', '머리둘레']].map(([k, l]) => `<button class="chip ${growthKind === k ? 'on' : ''}" data-gk="${k}">${l}</button>`).join('')}</div>
    ${last ? `<p>최근 ${h(last.v)} ${unit} → <b>${pct < 1 ? '1 미만' : pct > 99 ? '99 초과' : pct.toFixed(0)} 백분위</b> <span class="muted sm">(같은 월령 ${sex === 'g' ? '여아' : '남아'} 100명 중 ${pct.toFixed(0)}번째 정도)</span></p>` : '<p class="muted sm">기록 탭 → 📏 성장에서 체중·키·머리둘레를 입력하면 곡선에 표시됩니다.</p>'}
    <svg viewBox="0 0 ${W} ${H}" class="gchart" role="img" aria-label="성장 곡선">
      <path d="${band(-1.881, 1.881)}" class="band1"/><path d="${band(-1.036, 1.036)}" class="band2"/>
      ${zs.map(([z, n]) => `<path d="${curve(z)}" class="pl ${z === 0 ? 'p50' : ''}"/><text x="${R + 2}" y="${Y(valAt(tab, maxM, z)) + 3}" class="cl" text-anchor="end" dx="-2">${n}</text>`).join('')}
      ${yt.map(v => `<text x="${L - 4}" y="${Y(v) + 3}" class="cl" text-anchor="end">${v}</text>`).join('')}
      ${xt.map(m => `<text x="${X(m)}" y="${Bt + 14}" class="cl" text-anchor="middle">${m}</text>`).join('')}
      <line x1="${L}" y1="${Bt}" x2="${R}" y2="${Bt}" class="axis"/>
      ${pts.length > 1 ? `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.m).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')}" class="mine"/>` : ''}
      ${pts.map(p => `<circle cx="${X(p.m)}" cy="${Y(p.v)}" r="4" class="dot"><title>${p.m.toFixed(1)}개월 ${p.v}${unit}</title></circle>`).join('')}
      <text x="${R}" y="${H - 2}" class="cl" text-anchor="end">개월</text><text x="4" y="${T + 4}" class="cl">${unit}</text>
    </svg>
    <p class="sm muted">진한 띠 15~85 백분위, 연한 띠 3~97 백분위. 한 번의 값보다 곡선을 따라 크는지가 중요합니다. 3 미만·97 초과이거나 백분위 선을 2개 이상 가로질러 떨어지면 소아과 상담 [확인필요 80%].</p>
    <a class="src sm" href="${SRC.whoGrowth.u}" target="_blank" rel="noopener">출처: ${h(SRC.whoGrowth.t)}</a></section>`;
}

/* ───── FAQ ───── */
let faqCat = 'all', faqQ = '';
function viewFAQ() {
  const q = faqQ.trim();
  const list = FAQ.filter(f => (faqCat === 'all' || f.c === faqCat) && (!q || (f.q + f.a).includes(q)));
  return `<input class="search" placeholder="질문 검색 (예: 통잠, 열)" value="${h(faqQ)}" id="fq">
  <div class="chips">${Object.entries(FAQ_CAT).map(([k, l]) => `<button class="chip ${faqCat === k ? 'on' : ''}" data-fc="${k}">${l}</button>`).join('')}</div>
  ${list.map((f, i) => `<details class="card guide" id="faq-${FAQ.indexOf(f)}"><summary><h3>Q. ${h(f.q)}</h3></summary><p>${h(f.a)}</p>${f.s.map(s => SRC[s] ? `<a class="src sm" href="${SRC[s].u}" target="_blank" rel="noopener">출처: ${h(SRC[s].t)}</a>` : '').join('')}</details>`).join('') || '<p class="muted">해당 질문이 없어요.</p>'}
  <p class="muted sm">${FAQ.length}개 질문 · 개인 상황은 소아과와 상담하세요.</p>`;
}

/* ───── 월령별 가이드 ───── */
function monthIndexFor(b) {
  if (!b) return 0;
  const am = ageMonthsFloat(b);
  let idx = 0; MONTHS.forEach((x, i) => { if (am >= x.m) idx = i; });
  return idx;
}
function viewMonths() {
  const b = birth();
  const cur = monthIndexFor(b);
  const i = monthSel ?? cur;
  const M = MONTHS[i];
  const msDone = M.ms.filter((_, k) => S().tasks[`ms-${M.m}-${k}`]).length;
  const pct = M.ms.length ? msDone / M.ms.length : 0;
  const ring = M.ms.length ? `<svg viewBox="0 0 44 44" class="ring"><circle cx="22" cy="22" r="18" class="rbg"/><circle cx="22" cy="22" r="18" class="rfg" stroke-dasharray="${(pct * 113.1).toFixed(1)} 113.1" transform="rotate(-90 22 22)"/><text x="22" y="26" text-anchor="middle">${msDone}/${M.ms.length}</text></svg>` : '';
  const sec = (icon, t, body) => `<div class="msec"><div class="mh">${icon} ${t}</div>${body}</div>`;
  const ul = arr => `<ul>${arr.map(x => `<li>${h(x)}</li>`).join('')}</ul>`;
  return `<div class="mstrip">${MONTHS.map((x, k) => `<button class="mchip ${k === i ? 'on' : ''} ${k === cur && b ? 'cur' : ''}" data-msel="${k}">${x.m}${k === cur && b ? '<i>지금</i>' : ''}</button>`).join('')}</div>
  <section class="card month">
    <div class="mtop"><div class="grow"><h2>${h(M.title)}</h2><p class="sum">${h(M.theme)}</p></div>${ring}</div>
    ${M.ms.length ? sec('🌱', '발달 이정표 <small>(CDC 2022: 이 월령 아이 75% 이상이 하는 것 — 보이면 체크, 가족과 공유)</small>', M.ms.map((t, k) => checkRow(`ms-${M.m}-${k}`, t)).join('')) : sec('🌱', '발달', '<p class="muted sm">이 시기는 공식 체크 시점(2·4·6·9·12·15·18·24개월) 사이입니다. 앞뒤 달의 이정표를 참고하세요.</p>')}
    ${sec('😴', '수면', `<p>${h(M.sleep)}</p>`)}
    ${sec('🍼', '먹기', `<p>${h(M.feed)}</p>`)}
    ${sec('🧸', '놀이·상호작용', ul(M.play) + (() => { const am = M.m + 0.5; const ps = PLAYS.filter(p => am >= p.a[0] && am < p.a[1]); return ps.length ? `<details class="more"><summary>발달 영역별 놀이 ${ps.length}가지 더 보기 ▾</summary>${Object.keys(DOMAIN).map(d => { const xs = ps.filter(p => p.d === d); return xs.length ? `<div class="sm"><b>${DOMAIN[d]}</b><ul>${xs.map(p => `<li><b>${h(p.t)}</b> — ${h(p.h)}</li>`).join('')}</ul></div>` : ''; }).join('')}</details>` : ''; })())}
    ${(() => { const B = BOOKS.find(x => M.m >= x.a[0] && M.m < x.a[1]); return B ? sec('📚', '이 시기 책', `<p class="sm">${h(B.how)}</p><ul>${B.list.map(([t, a]) => `<li><b>${h(t)}</b> <span class="muted">— ${h(a)}</span></li>`).join('')}</ul><p class="sm muted">비싼 전집 불필요. 도서관·북스타트(무료 첫 책 꾸러미) 활용. 제목·작가는 확인했고 판본은 서점·도서관에서 고르세요.</p>`) : ''; })()}
    ${sec('📌', '이 시기에 챙길 일', ul(M.todo))}
    ${sec('🚩', '이럴 땐 상담', ul(M.watch))}
    <div class="mtip">💡 ${h(M.tip)}</div>
    ${M.src.map(s => SRC[s] ? `<a class="src sm" href="${SRC[s].u}" target="_blank" rel="noopener">출처: ${h(SRC[s].t)}</a>` : '').join('')}
    <div class="conf">발달 이정표·수면·분유량: 원문 확인 90% · 놀이·팁: 일반적 권고 기반 80%</div>
  </section>
  <div class="daynav"><button class="btn sm ghost" data-msel="${Math.max(0, i - 1)}" ${i === 0 ? 'disabled' : ''}>◀ 이전 달</button><button class="btn sm ghost" data-msel="${Math.min(MONTHS.length - 1, i + 1)}" ${i === MONTHS.length - 1 ? 'disabled' : ''}>다음 달 ▶</button></div>`;
}

/* ───── 가이드 ───── */
function viewGuide() {
  const modeBar = `<div class="seg mode">${[['month', '📅 월령별'], ['topic', '📚 주제별'], ['faq', '❓ FAQ']].map(([k, l]) => `<label><input type="radio" name="gm" value="${k}" ${guideMode === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  if (guideMode === 'month' && !window.__openRed && !window.__openGuide) return modeBar + viewMonths();
  if (guideMode === 'faq') return modeBar + viewFAQ();
  return modeBar + viewTopics();
}
function viewTopics() {
  const b = birth();
  const am = b ? ageMonthsFloat(b) : 0;
  const q = guideQ.trim();
  const list = GUIDE.filter(g => (guideCat === 'all' || g.cat === guideCat)
    && (!guideAgeOnly || (am >= g.age[0] && am < g.age[1]))
    && (!q || (g.title + g.sum + g.body.join(' ')).includes(q)))
    .sort((x, y) => (y.pin ? 1 : 0) - (x.pin ? 1 : 0));
  return `<details class="card red" id="redflags" ${window.__openRed ? 'open' : ''}><summary><h2>🚨 이럴 땐 바로 병원</h2></summary>
    ${RED_FLAGS.map(r => `<div class="rf"><b>${h(r.t)}</b><div class="sm">${h(r.d)}</div>${r.src ? `<a class="src sm" href="${SRC[r.src].u}" target="_blank" rel="noopener">출처: ${h(SRC[r.src].t)}</a>` : ''}</div>`).join('')}
    <p class="sm muted">응급: 119 · 야간·휴일 진료 소아과는 지역 보건소/응급의료포털(e-gen) 검색</p></details>
  <input class="search" placeholder="검색 (예: 목욕, 수면교육)" value="${h(guideQ)}" id="gq">
  <div class="chips">${Object.entries(CAT_LABEL).map(([k, l]) => `<button class="chip ${guideCat === k ? 'on' : ''}" data-gc="${k}">${l}</button>`).join('')}
    <label class="chip toggle"><input type="checkbox" id="gage" ${guideAgeOnly ? 'checked' : ''}> 지금 월령만</label></div>
  ${list.map(g => `<details class="card guide" id="g-${g.id}" ${window.__openGuide === g.id ? 'open' : ''}><summary><h3>${g.pin ? '📌 ' : ''}${h(g.title)}</h3><p class="sum">${h(g.sum)}</p><span class="muted sm">${g.age[0]}~${g.age[1]}개월 · ${CAT_LABEL[g.cat]}</span></summary>
    <ul>${g.body.map(x => `<li>${h(x)}</li>`).join('')}</ul>
    <div class="conf">확신도 ${g.conf}%${g.conf < 85 ? ' [확인필요]' : ''}</div>
    ${(g.src || []).map(s => `<a class="src sm" href="${SRC[s].u}" target="_blank" rel="noopener">출처: ${h(SRC[s].t)}</a>`).join('')}</details>`).join('') || '<p class="muted">해당하는 글이 없어요. "지금 월령만"을 꺼보세요.</p>'}
  <p class="muted sm">확신도: 공식 가이드라인 원문을 확인한 항목은 90% 이상, 일반적 임상 관행·2차 자료 기반은 70~85%. 이 앱은 진료를 대체하지 않습니다.</p>`;
}

/* ───── 설정 ───── */
function viewSettings() {
  const f = fam(), st = Store.status();
  const link = `${location.origin}${location.pathname}?f=${S().code}`;
  return `<section class="card"><h2>아기 정보</h2>
    <label class="fld">이름(태명)<input id="s-name" value="${h(f.baby_name || '')}"></label>
    <label class="fld">출산예정일<input type="date" id="s-due" value="${h(f.due_date || '')}"></label>
    <label class="fld">출생일 <span class="muted sm">(태어나면 입력)</span><input type="date" id="s-birth" value="${h(f.birth_date || '')}"></label>
    <label class="fld">성별 <span class="muted sm">(성장 곡선 기준, 이 기기에 저장)</span><select id="s-sex"><option value="g" ${(localStorage.getItem('bg.sex') || 'g') === 'g' ? 'selected' : ''}>여아</option><option value="b" ${localStorage.getItem('bg.sex') === 'b' ? 'selected' : ''}>남아</option></select></label>
    <button class="btn" id="s-save">저장</button></section>
  <section class="card"><h2>나</h2><label class="fld">기록에 표시될 내 이름<input id="s-me" value="${h(S().me)}"></label><button class="btn ghost" id="s-me-save">변경</button>
    <label class="fld" style="margin-top:12px">화면 모드 <span class="muted sm">(이 폰에만 적용)</span><select id="s-role"><option value="parent" ${role() === 'parent' ? 'selected' : ''}>부모 모드 — 전체 기능</option><option value="nanny" ${role() === 'nanny' ? 'selected' : ''}>이모님 모드 — 오늘·기록·가이드 중심, 일정 관리 숨김</option></select></label></section>
  <section class="card"><h2>가족 공유</h2>
    ${st.remote ? `<p>배우자·이모님에게 아래 링크를 보내면 같은 기록을 함께 봅니다. <b>링크를 가진 사람은 누구나 기록을 볼 수 있으니</b> 가족에게만 보내세요.</p>
      <div class="code">${h(S().code)}</div><button class="btn" id="s-share">초대 링크 보내기</button> <button class="btn ghost" id="s-share-and">안드로이드 설치 안내 보내기</button>
      <p class="sm muted">안드로이드 폰에는 설치 안내를 보내세요. 가족 참여부터 말로 기록·위젯까지 순서대로 할 수 있어요.</p>
      <p class="sm muted">동기화: ${st.lastError ? '⚠️ ' + h(st.lastError) : st.lastSyncOk ? fmtHM(st.lastSyncOk) + ' 완료' : '대기'} ${st.pending ? `· 전송 대기 ${st.pending}건` : ''}</p>`
      : `<p class="muted">아직 공유 DB가 연결되지 않아 <b>이 기기에만</b> 저장됩니다. 연결되면 지금 기록은 내보내기로 옮길 수 있어요.</p>`}
    <input type="hidden" id="s-link" value="${h(link)}"></section>
  ${st.remote ? QuickLog.card({ code: S().code, me: S().me, cfg: window.BG_CONFIG || {}, h }) : ''}
  ${st.remote ? VoiceLog.card({ code: S().code, me: S().me, cfg: window.BG_CONFIG || {}, h }) : ''}
  ${st.remote ? WidgetCard.card({ code: S().code, cfg: window.BG_CONFIG || {}, h }) : ''}
  <section class="card"><h2>폰 홈 화면에 앱으로 설치</h2>
    <p><b>iPhone:</b> Safari로 열기 → 공유 버튼 → <b>홈 화면에 추가</b></p>
    <p><b>Android:</b> Chrome 메뉴(⋮) → <b>앱 설치</b> 또는 홈 화면에 추가</p></section>
  ${role() === 'nanny' ? '' : `<section class="card"><h2>기록지 사진 인식 <small>이 기기에만 저장</small></h2>
    <p class="sm">수기 기록지 사진을 Claude가 읽어 기록으로 옮겨요. <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">Claude Console</a>에서 만든 API 키가 필요해요(claude.ai 구독과 별도, 사용량만큼 과금). 키는 이 폰 브라우저에만 저장되고 가족과 공유되지 않아요. 월 사용 한도를 걸어둔 키를 쓰세요.</p>
    <label class="fld">Claude API 키<input id="s-akey" type="password" autocomplete="off" placeholder="sk-ant-..." value="${localStorage.getItem('bg.akey') ? '••••••••' : ''}"></label>
    <button class="btn ghost" id="s-akey-save">저장</button> ${localStorage.getItem('bg.akey') ? '<button class="btn ghost danger" id="s-akey-del">키 지우기</button>' : ''}</section>`}
  <section class="card"><h2>데이터</h2><button class="btn ghost" id="s-export">기록 내보내기 (JSON)</button> <button class="btn ghost danger" id="s-leave">이 기기에서 가족 나가기</button></section>`;
}

/* ───── 온보딩 ───── */
function renderOnboarding() {
  $('#nav').hidden = true;
  $('#hdr').innerHTML = '<div><div class="hname">육아 가이드</div><div class="hsub">오늘 할 일을 알려주는 우리 가족 육아 앱</div></div>';
  const code = new URLSearchParams(location.search).get('f') || '';
  $('#view').innerHTML = `
  ${code ? '' : `<section class="card"><h2>처음 시작 (부모 1명만)</h2>
    <label class="fld">내 이름 (예: 엄마, 아빠)<input id="o-me"></label>
    <label class="fld">아기 이름/태명<input id="o-name"></label>
    <label class="fld">출산예정일<input type="date" id="o-due"></label>
    <label class="fld">출생일 <span class="muted sm">(이미 태어났다면)</span><input type="date" id="o-birth"></label>
    <button class="btn" id="o-create">시작하기</button></section>`}
  <section class="card"><h2>초대받았어요 (배우자·이모님)</h2>
    <label class="fld">내 이름 (예: 이모님)<input id="j-me"></label>
    <label class="fld">가족 코드<input id="j-code" value="${h(code)}" autocapitalize="characters"></label>
    <button class="btn" id="o-join">참여하기</button>
    ${Store.remote ? '' : '<p class="sm muted">공유 DB 연결 전이라 아직 참여 기능은 동작하지 않아요.</p>'}</section>`;
  $('#o-create')?.addEventListener('click', async () => {
    const me = $('#o-me').value.trim(); if (!me) return toast('내 이름을 입력하세요');
    const f = { baby_name: $('#o-name').value.trim(), due_date: $('#o-due').value || null, birth_date: $('#o-birth').value || null };
    try { Store.setMe(me); await Store.createFamily(f); history.replaceState(null, '', location.pathname); render(); }
    catch (e) { toast('생성 실패: ' + e.message); }
  });
  $('#o-join').addEventListener('click', async () => {
    const me = $('#j-me').value.trim(); if (!me) return toast('내 이름을 입력하세요');
    const code = $('#j-code').value;
    if (/이모|도우미|선생님/.test(me)) localStorage.setItem('bg.role', 'nanny');
    try { Store.setMe(me); await Store.joinFamily(code);
      if (new URLSearchParams(location.search).has('g')) return location.replace('android.html'); // 안드로이드 설치 안내에서 왔으면 안내로 돌아감
      history.replaceState(null, '', location.pathname); render(); }
    catch (e) { toast(e.message); }
  });
}
function renderAskName() {
  $('#view').innerHTML = `<section class="card"><h2>내 이름</h2><label class="fld">기록에 표시될 이름<input id="n-me"></label><button class="btn" id="n-ok">확인</button></section>`;
  $('#n-ok').onclick = () => { const v = $('#n-me').value.trim(); if (v) { Store.setMe(v); render(); } };
}

/* ───── 기록 입력 시트 ───── */
function openSheet(type, existing) {
  const T = TYPES[type]; const e = existing || { type, data: {}, t: new Date().toISOString(), t_end: null };
  const d = e.data || {};
  const timer = T.timer;
  const f = T.fields || [];
  const dlg = $('#sheet');
  dlg.innerHTML = `<form method="dialog" class="sheet">
    <h2>${T.icon} ${T.label} ${existing ? '수정' : '기록'}</h2>
    ${f.includes('ml') ? `<label class="fld">양 (ml)<input type="number" inputmode="numeric" id="f-ml" value="${h(d.ml || '')}"></label><div class="chips">${[40, 60, 80, 100, 120, 150, 180].map(v => `<button type="button" class="chip" data-ml="${v}">${v}</button>`).join('')}</div>` : ''}
    ${f.includes('side') ? `<div class="seg">${Object.entries(SIDE).map(([k, l]) => `<label><input type="radio" name="side" value="${k}" ${(d.side || 'L') === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>` : ''}
    ${f.includes('kind') ? `<div class="seg">${Object.entries(KIND).map(([k, l]) => `<label><input type="radio" name="kind" value="${k}" ${(d.kind || 'pee') === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <label class="fld">대변 색·상태<select id="f-color">${Object.entries(COLOR).map(([k, l]) => `<option value="${k}" ${(d.color || 'normal') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
    ${f.includes('c') ? `<label class="fld">체온 (℃)<input type="number" step="0.1" inputmode="decimal" id="f-c" value="${h(d.c || '')}"></label>` : ''}
    ${f.includes('med') ? `<label class="fld">약 이름<input id="f-med" value="${h(d.med || '')}"></label><label class="fld">용량 (처방·설명서대로)<input id="f-dose" value="${h(d.dose || '')}"></label>` : ''}
    ${f.includes('kg') ? `<label class="fld">체중 (kg)<input type="number" step="0.01" inputmode="decimal" id="f-kg" value="${h(d.kg || '')}"></label><label class="fld">키 (cm)<input type="number" step="0.1" inputmode="decimal" id="f-cm" value="${h(d.cm || '')}"></label><label class="fld">머리둘레 (cm)<input type="number" step="0.1" inputmode="decimal" id="f-head" value="${h(d.head || '')}"></label>` : ''}
    <label class="fld">${timer ? '시작' : '시각'}<input type="datetime-local" id="f-t" value="${toLocalInput(e.t)}"></label>
    ${timer ? `<label class="fld">종료 <span class="muted sm">(비워두면 진행 중 타이머)</span><input type="datetime-local" id="f-tend" value="${e.t_end ? toLocalInput(e.t_end) : ''}"></label>` : ''}
    <label class="fld">메모<input id="f-note" value="${h(d.note || '')}"></label>
    ${d.say ? `<p class="sm muted" id="f-say">🎙 말로 기록할 때 들은 말: “${h(d.say)}”<br>내용이 다르면 위에서 고치고 저장하세요.</p>` : ''}
    <div class="actions">
      ${existing ? '<button type="button" class="btn ghost danger" id="f-del">삭제</button>' : ''}
      <button type="button" class="btn ghost" id="f-cancel">취소</button>
      <button type="submit" class="btn" id="f-ok">${timer && !existing ? '저장 / 시작' : '저장'}</button>
    </div></form>`;
  dlg.querySelectorAll('[data-ml]').forEach(b => b.onclick = () => { $('#f-ml').value = b.dataset.ml; });
  $('#f-cancel').onclick = () => dlg.close();
  if (existing) $('#f-del').onclick = () => { Store.deleteEvent(existing.id); dlg.close(); toast('삭제했어요'); };
  dlg.querySelector('form').onsubmit = () => {
    const nd = {};
    for (const k of ['src', 'say']) if (d[k] != null) nd[k] = d[k]; // 고쳐도 어디서 온 기록인지·들은 말은 남긴다
    const val = id => $(id)?.value?.trim();
    if (f.includes('ml')) nd.ml = val('#f-ml') ? Number(val('#f-ml')) : null;
    if (f.includes('side')) nd.side = dlg.querySelector('input[name=side]:checked')?.value;
    if (f.includes('kind')) { nd.kind = dlg.querySelector('input[name=kind]:checked')?.value; nd.color = val('#f-color'); }
    if (f.includes('c')) nd.c = val('#f-c') ? Number(val('#f-c')) : null;
    if (f.includes('med')) { nd.med = val('#f-med'); nd.dose = val('#f-dose'); }
    if (f.includes('kg')) { nd.kg = val('#f-kg'); nd.cm = val('#f-cm'); nd.head = val('#f-head'); }
    nd.note = val('#f-note');
    const t = val('#f-t') ? fromLocalInput(val('#f-t')) : new Date().toISOString();
    const t_end = timer ? (val('#f-tend') ? fromLocalInput(val('#f-tend')) : null) : null;
    Store.upsertEvent({ id: existing?.id, by_name: existing?.by_name, type, data: nd, t, t_end });
    alerts(type, nd);
    if (!existing) toast(`${T.label} 기록했어요`);
  };
  dlg.showModal();
}

function alerts(type, d) {
  const b = birth();
  if (type === 'temp' && d.c >= 38 && b && ageMonthsFloat(b) < 3) alertBox('🚨 생후 3개월 미만 38.0℃ 이상', '해열제를 먹이지 말고 바로 소아청소년과 또는 응급실로 가세요.');
  else if (type === 'temp' && d.c >= 39) alertBox('체온 39℃ 이상', '아이 상태(처짐·수분 섭취·호흡)를 확인하고, 걱정되면 진료받으세요. 해열제 용량은 체중 기준·처방대로.');
  if (type === 'diaper' && d.color === 'pale') alertBox('⚠️ 흰색·회색·연노랑 변', '담즙정체(담도폐쇄 등) 신호일 수 있어요. 기저귀 사진을 찍고 빨리 진료받으세요.');
  if (type === 'diaper' && d.color === 'red') alertBox('⚠️ 빨강·검정 변', '혈변 가능성. 진료받으세요(철분제·특정 음식 때문일 수도 있음).');
}
function alertBox(title, msg) {
  const dlg = $('#alert');
  dlg.innerHTML = `<div class="sheet"><h2>${h(title)}</h2><p>${h(msg)}</p><div class="actions"><button class="btn" id="al-ok">확인</button></div></div>`;
  $('#al-ok').onclick = () => dlg.close();
  setTimeout(() => dlg.showModal(), 50);
}

function quickLog(type) {
  Store.upsertEvent({ type, data: {} });
  toast(`${TYPES[type].label} 기록했어요`);
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ───── 이벤트 연결 ───── */
function afterRender() {
  const v = $('#view');
  v.querySelectorAll('[data-task]').forEach(cb => cb.addEventListener('change', ev => { ev.stopPropagation(); Store.setTask(cb.dataset.task, cb.checked); }));
  v.querySelectorAll('[data-tasks]').forEach(cb => cb.addEventListener('change', ev => { ev.stopPropagation(); cb.dataset.tasks.split(',').forEach(k => Store.setTask(k, cb.checked)); }));
  v.querySelectorAll('summary input[type=checkbox]').forEach(cb => cb.addEventListener('click', ev => ev.stopPropagation()));
  v.querySelectorAll('[data-new]').forEach(b => b.onclick = () => {
    const t = b.dataset.new;
    const run = running().find(e => e.type === t);
    if (run) return openSheet(t, run);
    openSheet(t);
  });
  v.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => { const e = S().events[b.dataset.stop]; Store.upsertEvent({ ...e, t_end: new Date().toISOString() }); toast('종료했어요'); });
  v.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => quickLog(b.dataset.quick));
  v.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const e = S().events[b.dataset.edit]; openSheet(e.type, e); });
  v.querySelectorAll('input[name=lm]').forEach(r => r.onchange = () => { logMode = r.value; localStorage.setItem('bg.logmode', logMode); render(); });
  v.querySelectorAll('[data-pn]').forEach(b => b.onclick = () => { localStorage.setItem('bg.pn', b.dataset.pn); render(); });
  v.querySelectorAll('[data-psh]').forEach(b => b.onclick = () => { localStorage.setItem('bg.psh', b.dataset.psh); render(); });
  v.querySelectorAll('[data-pday]').forEach(g => g.onclick = () => { logDay = g.dataset.pday; logMode = 'log'; localStorage.setItem('bg.logmode', 'log'); render(); toTop(); });
  $('#p-copy')?.addEventListener('click', async () => { const n = +(localStorage.getItem('bg.pn') || 7); const R = LogKit.rangePattern(Store.events(), ymd(new Date()), n, { startHour: +(localStorage.getItem('bg.psh') || 0) }); const t = `[${fam().baby_name || '아기'} 최근 ${n}일 정리]\n` + patternLines(R).map(x => '• ' + x).join('\n'); try { await navigator.clipboard.writeText(t); toast('복사했어요'); } catch { toast('복사 실패'); } });
  $('#imp-text')?.addEventListener('click', openTextImport);
  $('#imp-photo')?.addEventListener('click', () => { if (!localStorage.getItem('bg.akey')) { toast('설정에서 Claude API 키를 먼저 넣어주세요'); return setTab('settings'); } $('#imp-file').click(); });
  $('#imp-file')?.addEventListener('change', async ev => {
    const files = [...ev.target.files]; ev.target.value = ''; if (!files.length) return;
    const dlg = $('#sheet');
    dlg.innerHTML = `<div class="sheet"><h2>📷 기록지 읽는 중…</h2><p class="muted">사진 ${files.length}장을 Claude가 읽고 있어요. 30초~1분 걸릴 수 있어요.</p><div class="spin"></div></div>`;
    dlg.showModal();
    try { const out = await readSheetPhotos(files); openImportPreview(pagesToPreview(out.pages || []), `사진 ${files.length}장`); }
    catch (e) { dlg.innerHTML = `<div class="sheet"><h2>읽기 실패</h2><p>${h(e.message || e)}</p><div class="actions"><button class="btn" id="imp-x">닫기</button></div></div>`; $('#imp-x').onclick = () => dlg.close(); }
  });
  $('#s-akey-save')?.addEventListener('click', () => { const k = $('#s-akey').value.trim(); if (!k || k.startsWith('•')) return toast('키를 입력하세요'); if (!k.startsWith('sk-ant-')) return toast('sk-ant- 로 시작하는 키가 아니에요'); localStorage.setItem('bg.akey', k); toast('저장했어요'); render(); });
  $('#s-akey-del')?.addEventListener('click', () => { localStorage.removeItem('bg.akey'); toast('지웠어요'); render(); });
  v.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { logDay = ymd(addAge(parseYMD(logDay), { d: +b.dataset.day })); render(); });
  v.querySelectorAll('[data-schedall]').forEach(b => b.onclick = () => { window.__schedAll = true; render(); });
  v.querySelectorAll('[data-hoff]').forEach(b => b.onclick = () => { localStorage.setItem('bg.hoff', b.dataset.hoff); render(); });
  $('#hoff-copy')?.addEventListener('click', async () => { const t = `[${fam().baby_name || '아기'} 인수인계 · 최근 ${localStorage.getItem('bg.hoff') || 12}시간]\n` + handoffSummary(+(localStorage.getItem('bg.hoff') || 12)).join('\n'); try { await navigator.clipboard.writeText(t); toast('복사했어요 — 카톡에 붙여넣기'); } catch { toast('복사 실패'); } });
  $('#s-role')?.addEventListener('change', ev => { localStorage.setItem('bg.role', ev.target.value); toast('바꿨어요'); render(); });
  v.querySelectorAll('[data-gk]').forEach(b => b.onclick = () => { growthKind = b.dataset.gk; render(); });
  v.querySelectorAll('[data-fc]').forEach(b => b.onclick = () => { faqCat = b.dataset.fc; render(); });
  const fq = $('#fq'); if (fq) fq.oninput = () => { faqQ = fq.value; const pos = fq.selectionStart; render(); const n = $('#fq'); n.focus(); n.setSelectionRange(pos, pos); };
  const fw = $('#fw'), fb = $('#fb');
  if (fw) fw.onchange = () => { localStorage.setItem('bg.wake', fw.value); render(); };
  if (fb) fb.onchange = () => { localStorage.setItem('bg.bed', fb.value); render(); };
  $('#fshuffle')?.addEventListener('click', ev => { ev.preventDefault(); localStorage.setItem('bg.shuffle', (+localStorage.getItem('bg.shuffle') || 0) + 1); render(); });
  $('#s-sex')?.addEventListener('change', ev => { localStorage.setItem('bg.sex', ev.target.value); toast('저장했어요'); });
  v.querySelectorAll('[data-msel]').forEach(b => b.onclick = () => { monthSel = +b.dataset.msel; render(); toTop(); });
  v.querySelectorAll('input[name=gm]').forEach(r => r.onchange = () => { guideMode = r.value; window.__openRed = false; window.__openGuide = null; render(); });
  v.querySelectorAll('[data-sf]').forEach(b => b.onclick = () => { schedFilter = b.dataset.sf; render(); });
  v.querySelectorAll('[data-gc]').forEach(b => b.onclick = () => { guideCat = b.dataset.gc; render(); });
  v.querySelectorAll('[data-guide]').forEach(b => b.onclick = () => { window.__openGuide = b.dataset.guide; guideMode = 'topic'; guideAgeOnly = false; guideCat = 'all'; setTab('guide'); setTimeout(() => $('#g-' + b.dataset.guide)?.scrollIntoView({ behavior: 'smooth' }), 50); });
  v.querySelectorAll('[data-gotomonth]').forEach(b => b.onclick = () => { guideMode = 'month'; monthSel = null; window.__openGuide = null; window.__openRed = false; setTab('guide'); });
  v.querySelectorAll('[data-red]').forEach(b => b.onclick = () => { window.__openRed = true; guideMode = 'topic'; setTab('guide'); });
  const gq = $('#gq'); if (gq) gq.oninput = () => { guideQ = gq.value; const pos = gq.selectionStart; render(); const n = $('#gq'); n.focus(); n.setSelectionRange(pos, pos); };
  const ga = $('#gage'); if (ga) ga.onchange = () => { guideAgeOnly = ga.checked; render(); };
  // 설정
  $('#s-save')?.addEventListener('click', async () => { try { await Store.saveFamily({ baby_name: $('#s-name').value.trim(), due_date: $('#s-due').value || null, birth_date: $('#s-birth').value || null }); toast('저장했어요'); } catch (e) { toast('저장 실패: ' + e.message); } });
  $('#s-me-save')?.addEventListener('click', () => { Store.setMe($('#s-me').value.trim()); toast('변경했어요'); });
  if (tab === 'settings') QuickLog.bind({ code: S().code, me: S().me, cfg: window.BG_CONFIG || {}, rerender: render, toast });
  if (tab === 'settings') VoiceLog.bind({ code: S().code, me: S().me, cfg: window.BG_CONFIG || {}, rerender: render, toast });
  if (tab === 'settings') WidgetCard.bind({ code: S().code, cfg: window.BG_CONFIG || {}, rerender: render, toast });
  $('#s-share')?.addEventListener('click', async () => {
    const link = $('#s-link').value, text = `우리 아기 육아 앱에 초대해요. 링크를 열고 이름만 입력하면 돼요.\n가족 코드: ${S().code}`;
    if (navigator.share) { try { await navigator.share({ title: '육아 가이드 초대', text, url: link }); } catch {} }
    else { await navigator.clipboard.writeText(`${text}\n${link}`); toast('초대 링크를 복사했어요'); }
  });
  $('#s-share-and')?.addEventListener('click', async () => {
    const link = new URL(`android.html?f=${encodeURIComponent(S().code)}`, location.origin + location.pathname).href, text = '우리 아기 육아 앱 설치 안내예요. 안드로이드 폰의 Chrome에서 열고 1번부터 따라 하면 돼요.';
    if (navigator.share) { try { await navigator.share({ title: '육아 가이드 설치 안내', text, url: link }); } catch {} }
    else { await navigator.clipboard.writeText(`${text}\n${link}`); toast('설치 안내 링크를 복사했어요'); }
  });
  $('#s-export')?.addEventListener('click', () => {
    const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `baby-log-${ymd(new Date())}.json`; a.click();
  });
  $('#s-leave')?.addEventListener('click', () => { if (confirm('이 기기에서 가족 연결을 해제할까요? (공유 DB의 기록은 남아 있어요)')) { Store.leave(); render(); } });
}

const toTop = () => { $('#view').scrollTop = 0; };
function setTab(t) { tab = t; localStorage.setItem('bg.tab', t); render(); toTop(); window.__openRed = false; }
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { window.__openGuide = null; setTab(b.dataset.tab); });

const typing = () => { const a = document.activeElement; return a && ((a.tagName === 'INPUT' && !['checkbox', 'radio'].includes(a.type)) || a.tagName === 'SELECT'); };
// iOS가 키보드 때문에 밀어 올린 화면을 닫은 뒤 되돌리지 않으면 직접 되돌린다
const keyboardUp = () => typing() || document.activeElement?.tagName === 'TEXTAREA';
const fit = () => { const px = $('#fit').getBoundingClientRect().height; if (px && !keyboardUp()) document.documentElement.style.setProperty('--app-h', px + 'px'); };
const unshift = () => setTimeout(() => {
  if (keyboardUp() || (window.visualViewport?.scale ?? 1) !== 1) return;
  if (window.scrollY || window.visualViewport?.offsetTop) window.scrollTo(0, 0);
  fit();
}, 150);
fit();
new ResizeObserver(fit).observe($('#fit'));
document.addEventListener('focusout', unshift);
window.visualViewport?.addEventListener('resize', unshift);
Store.on(() => { if (!$('#sheet').open && !typing()) render(); else renderHeader(); });
$('#sheet').addEventListener('close', () => render());

// 주기적 갱신·동기화
setInterval(() => { if (!document.hidden && !$('#sheet').open && !typing()) render(); }, 30000);
setInterval(() => { if (!document.hidden) Store.sync(); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) Store.sync(); });

render();
Talk.init({ h, get: () => ({ cfg: window.BG_CONFIG || {}, code: S().code, me: S().me, ready: Store.remote && !!S().family && !!S().me }) });
Store.sync();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
