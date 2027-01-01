// 육아 가이드 위젯 (iPhone · Scriptable 앱) — 잠금화면: 요약, 홈 화면: 오늘 기록
// 앱 설정 → 📱 위젯 → "내 위젯 코드 복사"로 복사하면 아래 SET이 자동으로 채워집니다.
// 읽기만 합니다(list_changes RPC). 가족 코드가 들어 있으니 가족 폰에만 붙여넣으세요.
const SET = /*SET*/{ url: '', key: '', code: '', tap: '' }/*END*/;

// 잠금화면 두 칸 쓰기: 위젯 설정의 Parameter 칸에 "수유" 또는 "기저귀"를 적으면 그 내용만 크게 보여준다(비우면 한 칸 요약)
const PART = (p => /수유/.test(p) ? 'feed' : /기저귀|수면/.test(p) ? 'care' : '')(String(args.widgetParameter || '').normalize('NFC'));

const FEED = ['formula', 'breast', 'pumped'];
const ICON = { formula: '🍼', breast: '🤱', pumped: '🥛', sleep: '😴', diaper: '🧷', bath: '🛁', nail: '✂️', temp: '🌡️', med: '💊', growth: '📏', memo: '📝' };
const NAME = { bath: '목욕', nail: '손톱', memo: '메모', growth: '성장', med: '약' };
const KIND = { pee: '소변', poo: '대변', both: '소변+대변' };
const POO = { watery: '묽음', pale: '흰색·회색 ⚠️', red: '빨강·검정 ⚠️' };
const DROP = { pee: '💧', poo: '💩', both: '💧💩' };
const SIDE = { L: '왼쪽', R: '오른쪽', B: '양쪽' };
const HOUR = 3600000;

const ms = s => new Date(s).getTime();
const hm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const dur = x => { const m = Math.max(0, Math.round(x / 60000)); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
const midnight = now => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); };

/* ── 서버에서 읽기 ── */
async function rpc(fn, args) {
  const r = new Request(`${SET.url}/rest/v1/rpc/${fn}`);
  r.method = 'POST';
  r.headers = { 'Content-Type': 'application/json', apikey: SET.key };
  r.body = JSON.stringify(args);
  r.timeoutInterval = 12;
  const out = await r.loadJSON();
  const code = r.response && r.response.statusCode;
  if (code && code >= 400) throw new Error((out && out.message) || `서버 오류 ${code}`);
  return out;
}
async function fetchEvents(now) {
  // 고친 시각(updated_at) 기준 조회라 이틀치를 받으면 오늘 기록과 직전 수유·수면이 모두 들어온다
  const map = {};
  let since = new Date(now - 48 * HOUR).toISOString();
  for (let i = 0; i < 5; i++) {
    const rows = await rpc('list_changes', { p_code: SET.code, p_since: since });
    if (!Array.isArray(rows)) throw new Error('응답 형식 오류');
    for (const e of rows) { map[e.id] = e; since = e.updated_at; }
    if (rows.length < 1000) break;
  }
  return Object.values(map).filter(e => !e.deleted);
}
async function load(now) {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.cacheDirectory(), 'babyguide-widget.json');
  try {
    if (!SET.code) throw new Error('앱에서 복사한 코드가 아니에요');
    const events = await fetchEvents(now);
    const keep = events.filter(e => ms(e.t) > now - 48 * HOUR || (e.t_end && ms(e.t_end) > now - 48 * HOUR));
    try { fm.writeString(path, JSON.stringify({ code: SET.code, at: now, events: keep })); } catch (x) { /* 캐시 실패는 무시 */ }
    return { events: keep, at: now, offline: false };
  } catch (err) {
    try {
      if (fm.fileExists(path)) {
        const c = JSON.parse(fm.readString(path));
        if (c.code === SET.code) return { events: c.events, at: c.at, offline: true };
      }
    } catch (x) { /* 캐시가 깨졌으면 오류 표시 */ }
    return { events: [], at: null, offline: true, error: String(err.message || err) };
  }
}

/* ── 정리 ── 합계 기준은 앱의 기록 탭과 같다(0시~24시) */
function summarize(events, at) {
  const d0 = midnight(at), d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
  const sorted = events.slice().sort((a, b) => ms(b.t) - ms(a.t));
  const past = sorted.filter(e => ms(e.t) <= at + 60000); // 미래로 잘못 적힌 기록은 "마지막"에서 제외
  const today = sorted.filter(e => ms(e.t) >= d0 && ms(e.t) < d1.getTime());
  const feeds = today.filter(e => FEED.includes(e.type));
  const dia = k => today.filter(e => e.type === 'diaper' && [k, 'both'].includes((e.data || {}).kind)).length;
  const sleeps = past.filter(e => e.type === 'sleep');
  const running = sleeps.find(e => !e.t_end && ms(e.t) > at - 24 * HOUR) || null;
  const woke = sleeps.filter(e => e.t_end && ms(e.t_end) <= at + 60000).sort((a, b) => ms(b.t_end) - ms(a.t_end))[0] || null;
  const sleepMs = sleeps.filter(e => e.t_end || e === running)
    .reduce((s, e) => s + Math.max(0, Math.min(e.t_end ? ms(e.t_end) : at, d1.getTime()) - Math.max(ms(e.t), d0)), 0);
  return {
    feed: past.find(e => FEED.includes(e.type)) || null, diaper: past.find(e => e.type === 'diaper') || null, running, woke, sleepMs, today,
    n: feeds.length, ml: feeds.reduce((s, e) => s + (Number((e.data || {}).ml) || 0), 0), pee: dia('pee'), poo: dia('poo'),
  };
}
const amount = e => { const d = e.data || {}; return d.ml ? `${d.ml}ml` : e.type === 'breast' ? ['모유', SIDE[d.side]].filter(Boolean).join(' ') : '양 미기록'; };
// 날짜 말은 항상 "지금" 기준 — 연결이 끊겨 예전 기록을 보여줄 때 어제 것을 오늘로 읽지 않게 한다
const dayWord = t => {
  const n = Math.round((midnight(Date.now()) - midnight(ms(t))) / (24 * HOUR));
  return n <= 0 ? '오늘' : n === 1 ? '어제' : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`;
};
const when = t => (dayWord(t) === '오늘' ? '' : dayWord(t) + ' ') + hm(t);
const feedLine = s => s.feed ? `${when(s.feed.t)} · ${amount(s.feed)}` : '수유 기록 없음';
const totalLine = (s, at) => `${dayWord(at)} ${s.n}회${s.ml ? ` ${s.ml}ml` : ''}`;
const diaperLine = s => {
  if (!s.diaper) return '🧷 -';
  const d = s.diaper.data || {};
  return `${['pale', 'red'].includes(d.color) ? '⚠️' : ''}${DROP[d.kind] || '🧷'} ${when(s.diaper.t)}`; // 잠금화면 폭이 좁아 종류를 아이콘으로
};
const sleepLine = s => s.running ? `${when(s.running.t)}부터 자는 중` : s.woke ? `${when(s.woke.t_end)}에 깼어요` : '수면 기록 없음';
const stamp = r => r.offline ? `⚠️ 연결 안 됨 · ${when(r.at)} 기준` : `${when(r.at)} 기준`;
function detail(e) {
  const d = e.data || {};
  if (FEED.includes(e.type)) return amount(e);
  if (e.type === 'sleep') return e.t_end ? `~${hm(e.t_end)} (${dur(ms(e.t_end) - ms(e.t))})` : '자는 중';
  if (e.type === 'diaper') return [KIND[d.kind] || '기저귀', POO[d.color], d.note].filter(Boolean).join(' ');
  if (e.type === 'temp') return d.c ? `${d.c}℃${Number(d.c) >= 38 ? ' ⚠️' : ''}` : '체온';
  if (e.type === 'growth') return [d.kg && `${d.kg}kg`, d.cm && `${d.cm}cm`].filter(Boolean).join(' ') || '성장';
  if (e.type === 'med') return [d.med || '약', d.dose].filter(Boolean).join(' ');
  if (e.type === 'memo') return d.note || '메모';
  return NAME[e.type] || e.type;
}

/* ── 그리기 ── */
const C = {
  bg: Color.dynamic(new Color('#fffaf5'), new Color('#242120')), ink: Color.dynamic(new Color('#2f2a26'), new Color('#f1ece6')),
  sub: Color.dynamic(new Color('#7a7069'), new Color('#b3a89e')), hot: Color.dynamic(new Color('#c2563b'), new Color('#f09a82')),
};
function text(box, str, font, color, opt = {}) {
  const t = box.addText(str);
  t.font = font; t.lineLimit = opt.lines || 1; t.minimumScaleFactor = opt.min || 0.7;
  if (color) t.textColor = color;
  if (opt.opacity) t.textOpacity = opt.opacity;
  return t;
}
function lockRect(w, s, r) {
  // iOS 26에서 긴 글 하나는 두 줄로 잘리는 문제가 보고돼 줄마다 따로 넣는다
  text(w, `🍼 ${feedLine(s)}`, Font.boldSystemFont(15));
  text(w, `${totalLine(s, r.at)} · ${diaperLine(s)}`, Font.mediumSystemFont(12));
  text(w, `😴 ${sleepLine(s)}`, Font.mediumSystemFont(12));
  text(w, stamp(r), Font.systemFont(9), null, { opacity: 0.7 });
}
function lockBig(w, s, r, part) {
  if (part === 'feed') {
    text(w, s.feed ? `🍼 ${when(s.feed.t)}` : '🍼 기록 없음', Font.boldSystemFont(24), null, { min: 0.5 });
    text(w, s.feed ? `${amount(s.feed)} · ${totalLine(s, r.at)}` : totalLine(s, r.at), Font.semiboldSystemFont(13), null, { min: 0.6 });
  } else {
    text(w, s.diaper ? diaperLine(s) : '🧷 기록 없음', Font.boldSystemFont(21), null, { min: 0.5 });
    text(w, `😴 ${sleepLine(s)}`, Font.semiboldSystemFont(14), null, { min: 0.6 });
  }
  text(w, `${part === 'care' && !r.offline ? `오늘 💧${s.pee} 💩${s.poo} · ` : ''}${stamp(r)}`, Font.systemFont(10), null, { opacity: 0.8 });
}
function lockCircle(w, s, r) {
  w.addAccessoryWidgetBackground = true;
  const line = (str, font) => { const row = w.addStack(); row.addSpacer(null); text(row, str, font, null, { min: 0.5 }); row.addSpacer(null); };
  line(r.offline ? '⚠️' : '🍼', Font.systemFont(11));
  line(s.feed ? hm(s.feed.t) : '--:--', Font.boldSystemFont(15));
  line(s.feed && (s.feed.data || {}).ml ? `${s.feed.data.ml}ml` : s.feed ? '모유' : '없음', Font.systemFont(10));
}
function home(w, s, r, family) {
  w.backgroundColor = C.bg;
  const small = family === 'small', rows = { small: 0, medium: 4, large: 8, extraLarge: 8 }[family] ?? 8;
  const tall = family === 'large' || family === 'extraLarge';
  w.setPadding(12, 14, 10, 14);
  const body = w.addStack();
  if (tall) body.layoutVertically(); else body.layoutHorizontally();
  const head = tall ? body.addStack() : body; // 큰 위젯은 요약을 좌우로 나눠 목록 자리를 넓힌다
  let a = head.addStack(); a.layoutVertically(); a.spacing = 2;
  if (!small) a.size = new Size(142, 0);
  text(a, '마지막 수유', Font.systemFont(11), C.sub);
  text(a, s.feed ? when(s.feed.t) : '--:--', Font.boldRoundedSystemFont(small ? 25 : 28), C.hot, { min: 0.5 });
  text(a, s.feed ? `${ICON[s.feed.type]} ${amount(s.feed)}` : '아직 없어요', Font.semiboldSystemFont(15), C.ink);
  if (tall) { head.addSpacer(10); a = head.addStack(); a.layoutVertically(); a.spacing = 5; text(a, `${dayWord(r.at)} 합계`, Font.systemFont(11), C.sub); }
  else a.addSpacer(small ? 2 : 4);
  text(a, totalLine(s, r.at), Font.mediumSystemFont(12), C.ink);
  text(a, `💧${s.pee}  💩${s.poo}${small ? '' : `  😴 ${dur(s.sleepMs)}`}`, Font.mediumSystemFont(12), C.ink);
  text(a, `${s.running ? '😴' : '🌤'} ${sleepLine(s)}`, Font.mediumSystemFont(12), C.ink);
  if (rows) {
    body.addSpacer(10);
    const b = body.addStack(); b.layoutVertically(); b.spacing = 4;
    text(b, `${dayWord(r.at)} 기록`, Font.systemFont(11), C.sub);
    if (!s.today.length) text(b, '아직 없어요', Font.systemFont(12), C.sub);
    for (const e of s.today.slice(0, rows)) {
      const row = b.addStack(); row.spacing = 5;
      text(row, hm(e.t), Font.boldMonospacedSystemFont(12), C.sub);
      text(row, `${ICON[e.type] || '•'} ${detail(e)}`, Font.mediumSystemFont(12), C.ink);
      if (family !== 'medium' && e.by_name) { row.addSpacer(null); text(row, e.by_name, Font.systemFont(11), C.sub); }
    }
    if (s.today.length > rows) text(b, `외 ${s.today.length - rows}건`, Font.systemFont(11), C.sub);
  }
  w.addSpacer(null);
  text(w, stamp(r), Font.systemFont(9), r.offline ? C.hot : C.sub);
}
function build(r, family) {
  const w = new ListWidget();
  w.url = SET.tap || URLScheme.forRunningScript(); // 누르면 열 곳. 비어 있으면 이 스크립트를 다시 실행해 최신 기록을 크게 보여준다
  w.refreshAfterDate = new Date(Date.now() + 10 * 60000);
  if (r.at === null) {
    if (family === 'accessoryInline') { text(w, '🍼 연결 안 됨', Font.systemFont(12)); return w; }
    if (family === 'accessoryCircular') { text(w, '⚠️', Font.systemFont(18)); return w; }
    text(w, '⚠️ 기록을 못 불러왔어요', Font.boldSystemFont(13));
    text(w, r.error, Font.systemFont(11), null, { lines: 3 });
    return w;
  }
  const s = summarize(r.events, r.at);
  if (family === 'accessoryInline') text(w, `${r.offline ? '⚠️' : '🍼'} ${feedLine(s)}`, Font.systemFont(12));
  else if (family === 'accessoryCircular') lockCircle(w, s, r);
  else if (family === 'accessoryRectangular') PART ? lockBig(w, s, r, PART) : lockRect(w, s, r);
  else home(w, s, r, family);
  return w;
}

const result = await load(Date.now());
const widget = build(result, config.widgetFamily || 'large');
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
