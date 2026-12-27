/* 안드로이드 위젯 설정 파일(widget-android.json) 만들기: node tools/build-android-widget.js
   HTTP Shortcuts 앱의 가져오기 형식. 아래 함수 본문이 그 앱 안에서 실행되는 코드다.
   가족 코드는 파일에 넣지 않는다(공개 주소에 올라가므로). 폰에서 "가족 코드 연결" 링크로 넣는다. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), ctx);
const cfg = ctx.window.BG_CONFIG;
const APP = 'https://jjackielee-9110.github.io/baby-guide/';
const ID = { cat: 'b0a1c7d2-5e1f-4c7a-9d10-000000000001', refresh: 'b0a1c7d2-5e1f-4c7a-9d10-000000000002', open: 'b0a1c7d2-5e1f-4c7a-9d10-000000000003', link: 'b0a1c7d2-5e1f-4c7a-9d10-000000000004', say: 'b0a1c7d2-5e1f-4c7a-9d10-000000000005',
  vNow: 'b0a1c7d2-5e1f-4c7a-9d10-000000000011', vCode: 'b0a1c7d2-5e1f-4c7a-9d10-000000000012', vSince: 'b0a1c7d2-5e1f-4c7a-9d10-000000000013' };

/* global setVariable, getVariable, response, showToast, enqueueShortcut, openUrl */
function onPrepare() {
  setVariable('bg_since', new Date(Date.now() - 48 * 3600000).toISOString());
}

// 정리 기준은 앱의 기록 탭·iPhone 위젯(widget-ios.js)과 같다. 시각은 폰 설정과 무관하게 한국 시간
function onSuccess() {
  const HOUR = 3600000, KST = 9 * HOUR, now = Date.now();
  const FEED = ['formula', 'breast', 'pumped'];
  // 엔진마다 다른 Date.parse 대신 직접 읽는다 (예: 2026-12-26T05:10:00.123456+00:00)
  const ms = s => {
    const m = /^(\d+)-(\d+)-(\d+)[T ](\d+):(\d+):(\d+)(?:\.\d+)?(Z|[+-]\d+(?::?\d+)?)?$/.exec(s);
    const z = /^([+-])(\d\d):?(\d\d)?$/.exec(m[7] || '');
    return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (z ? (z[1] === '-' ? -1 : 1) * (+z[2] * 60 + +(z[3] || 0)) * 60000 : 0);
  };
  const dayNo = t => Math.floor((t + KST) / (24 * HOUR));
  const two = n => (n < 10 ? '0' : '') + n;
  const when = t => {
    const d = new Date(t + KST), n = dayNo(now) - dayNo(t);
    return (n <= 0 ? '' : n === 1 ? '어제 ' : (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ') + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes());
  };
  const rows = JSON.parse(response.body);
  const ev = rows.filter(e => !e.deleted).map(e => ({ type: e.type, d: e.data || {}, t: ms(e.t), end: e.t_end ? ms(e.t_end) : null })).sort((a, b) => b.t - a.t);
  const past = ev.filter(e => e.t <= now + 60000), today = ev.filter(e => dayNo(e.t) === dayNo(now));
  const feed = past.filter(e => FEED.indexOf(e.type) >= 0)[0], dia = past.filter(e => e.type === 'diaper')[0];
  const feeds = today.filter(e => FEED.indexOf(e.type) >= 0), ml = feeds.reduce((s, e) => s + (Number(e.d.ml) || 0), 0);
  const count = k => today.filter(e => e.type === 'diaper' && (e.d.kind === k || e.d.kind === 'both')).length;
  const sleeps = past.filter(e => e.type === 'sleep');
  const run = sleeps.filter(e => !e.end && e.t > now - 24 * HOUR)[0];
  const woke = sleeps.filter(e => e.end && e.end <= now + 60000).sort((a, b) => b.end - a.end)[0];
  const amount = e => e.d.ml ? e.d.ml + 'ml' : e.type === 'breast' ? '모유' : '양 미기록';
  const color = d => d.color === 'pale' ? ' 흰색·회색 ⚠️' : d.color === 'red' ? ' 빨강·검정 ⚠️' : d.color === 'watery' ? ' 묽음' : '';
  const lines = [
    '🍼 ' + (feed ? when(feed.t) + ' · ' + amount(feed) : '수유 기록 없음'),
    '오늘 ' + feeds.length + '회' + (ml ? ' ' + ml + 'ml' : '') + ' · 💧' + count('pee') + ' 💩' + count('poo'),
    '🧷 ' + (dia ? when(dia.t) + ({ pee: ' 소변', poo: ' 대변', both: ' 소변+대변' }[dia.d.kind] || '') + color(dia.d) : '기저귀 기록 없음'),
    run ? '😴 ' + when(run.t) + '부터 자는 중' : woke ? '🌤 ' + when(woke.end) + '에 깼어요' : '😴 수면 기록 없음',
    (rows.length >= 1000 ? '⚠️ 기록이 많아 앱에서 확인 · ' : '') + two(new Date(now + KST).getUTCMonth() + 1) + '/' + two(new Date(now + KST).getUTCDate()) + ' ' + when(now) + ' 기준',
  ];
  setVariable('baby_now', lines.join('\n'));
}

// 인터넷이 끊긴 경우엔 마지막 내용을 그대로 둔다(맨 아래 "기준" 시각으로 알 수 있음)
function onFailure() {
  if (response && response.statusCode >= 400 && response.statusCode < 500) setVariable('baby_now', '⚠️ 가족 코드를 다시 연결해 주세요\n육아 앱 → 설정 → 위젯');
}
function linkCode() {
  const code = getVariable('bg_code');
  if (!code) { showToast('육아 앱 설정의 "가족 코드 연결" 버튼으로 실행해 주세요'); return; }
  setVariable('bg_code', code);
  enqueueShortcut('육아 현황 새로고침');
  showToast('연결했어요. 이제 위젯을 추가하세요');
}
function openApp() {
  enqueueShortcut('육아 현황 새로고침');
  openUrl('__APP__');
}
// 음성 인식은 이 앱에 없으므로 육아 앱의 말로 기록 화면(talk.js)을 연다
function openTalk() {
  openUrl('__APP__?say=1');
}
const body = f => { const s = f.toString(); return s.slice(s.indexOf('{') + 1, s.lastIndexOf('}')).replace(/^\n/, '').replace(/^ {2}/gm, '').trimEnd().replace('__APP__', APP); };

// linkCode는 함수 밖에서 실행되므로 return 대신 즉시 실행 함수로 감싼다
const iife = f => `(() => {\n${body(f)}\n})();`;
const none = { uiType: 'toast', successOutput: 'none', failureOutput: 'none' };
const out = {
  version: 90, compatibilityVersion: 90,
  categories: [{ id: ID.cat, name: '육아', layoutType: 'linear_list', shortcuts: [
    { id: ID.refresh, name: '육아 현황 새로고침', description: '15분마다 자동 실행', executionType: 'app', method: 'POST', url: `${cfg.supabaseUrl}/rest/v1/rpc/list_changes`, timeout: 12000,
      headers: [{ key: 'apikey', value: cfg.supabaseAnonKey }], requestBodyType: 'custom_text', contentType: 'application/json', bodyContent: '{"p_code":"{{bg_code}}","p_since":"{{bg_since}}"}',
      repetitionInterval: 15, excludeFromHistory: true, responseHandling: none, codeOnPrepare: iife(onPrepare), codeOnSuccess: iife(onSuccess), codeOnFailure: iife(onFailure) },
    { id: ID.open, name: '육아 앱 열기', description: '앱을 열고 위젯도 새로고침', executionType: 'scripting', codeOnPrepare: iife(openApp) },
    { id: ID.say, name: '말로 기록', description: '육아 앱의 말로 기록 화면 열기', executionType: 'scripting', quickSettingsTileShortcut: true, codeOnPrepare: iife(openTalk) },
    { id: ID.link, name: '가족 코드 연결', description: '육아 앱 설정에서 버튼으로 실행', executionType: 'scripting', excludeFromHistory: true, launcherShortcut: false, codeOnPrepare: iife(linkCode) },
  ] }],
  variables: [
    { id: ID.vNow, key: 'baby_now', type: 'constant', value: '아직 불러오지 않았어요', isMultiline: true, isExcludeValueFromExport: true },
    { id: ID.vCode, key: 'bg_code', type: 'constant', value: '', isSecret: true, isExcludeValueFromExport: true },
    { id: ID.vSince, key: 'bg_since', type: 'constant', value: '' },
  ],
};
fs.writeFileSync(path.join(root, 'widget-android.json'), JSON.stringify(out, null, 1) + '\n');
