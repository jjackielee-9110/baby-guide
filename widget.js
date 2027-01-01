/* 위젯 설정 도우미
   iPhone: Scriptable 앱 — 코드 원본은 widget-ios.js, 복사할 때 서버 주소·가족 코드를 채운다
   Android: HTTP Shortcuts 앱 — 설정 파일 widget-android.json(tools/build-android-widget.js로 생성)을 링크로 가져온다 */
const WidgetCard = (() => {
  const APP = 'https://apps.apple.com/app/scriptable/id1405459188';
  const st = { open: false, where: 'lock', src: '', err: '', show: false, tap: localStorage.getItem('bg.wgtap') || 'safari',
    os: localStorage.getItem('bg.wgos') || (/Android/i.test(navigator.userAgent) ? 'android' : 'ios') };
  const PLAY = 'https://play.google.com/store/apps/details?id=ch.rmy.android.http_shortcuts';
  const AND_LINK = 'b0a1c7d2-5e1f-4c7a-9d10-000000000004'; // widget-android.json의 "가족 코드 연결" id
  const TAPS = { safari: 'Safari', app: '육아 앱', list: '기록 목록' };
  const TAP_NOTE = {
    app: '홈 화면에 설치한 육아 앱을 여는 비공식 방법이에요. 실제 iPhone에서 육아 앱 대신 Scriptable 코드 화면만 뜬 적이 있어요. 그러면 Safari를 고르고 코드를 다시 복사하세요.',
    safari: '육아 앱이 Safari에서 열려요. 처음 한 번은 이름을 넣고 참여해야 할 수 있어요.',
    list: 'Scriptable에서 최신 기록 목록이 크게 열려요.',
  };
  // webapp:// 는 iOS가 홈 화면에 설치된 웹앱을 여는 비공식 주소
  const tapUrl = code => { const at = location.host + location.pathname; return st.tap === 'app' ? `webapp://${at}` : st.tap === 'safari' ? `https://${at}?f=${encodeURIComponent(code)}` : ''; };
  const SLOT = /\/\*SET\*\/[\s\S]*?\/\*END\*\//;
  const fill = (code, cfg) => st.src.replace(SLOT, () => JSON.stringify({ url: cfg.supabaseUrl, key: cfg.supabaseAnonKey, code, tap: tapUrl(code) }));

  const lockPrev = () => `<svg viewBox="0 0 340 170" class="wg-prev" role="img" aria-label="잠금화면 위젯 예시: 14:10 120ml, 오늘 6회 720ml, 15:20부터 자는 중">
    <defs><linearGradient id="wg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b6c8f"/><stop offset="1" stop-color="#a77f7a"/></linearGradient></defs>
    <rect width="340" height="170" fill="url(#wg1)"/>
    <g fill="#fff"><text x="170" y="24" text-anchor="middle" font-size="11">12월 26일 토요일</text>
    <text x="170" y="72" text-anchor="middle" font-size="50" font-weight="700">15:42</text>
    <rect x="76" y="86" width="188" height="72" rx="12" opacity=".16"/>
    <text x="86" y="105" font-size="14.5" font-weight="700">🍼 14:10 · 120ml</text>
    <text x="86" y="122" font-size="11.5">오늘 6회 720ml · 💧 13:30</text>
    <text x="86" y="138" font-size="11.5">😴 15:20부터 자는 중</text>
    <text x="86" y="151" font-size="8.5" opacity=".75">15:35 기준</text></g></svg>`;
  const pairPrev = () => `<svg viewBox="0 0 340 170" class="wg-prev" role="img" aria-label="잠금화면 위젯 두 칸 예시: 왼쪽은 마지막 수유 14:10 120ml, 오른쪽은 기저귀 13:30과 수면">
    <defs><linearGradient id="wg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b6c8f"/><stop offset="1" stop-color="#a77f7a"/></linearGradient></defs>
    <rect width="340" height="170" fill="url(#wg2)"/>
    <g fill="#fff"><text x="170" y="24" text-anchor="middle" font-size="11">12월 26일 토요일</text>
    <text x="170" y="72" text-anchor="middle" font-size="50" font-weight="700">15:42</text>
    ${[[8, '🍼 14:10', '120ml · 오늘 6회 720ml', '15:35 기준'], [174, '💧 13:30', '😴 15:20부터 자는 중', '오늘 💧5 💩2 · 15:35 기준']].map(([x, a, b, c]) => `<rect x="${x}" y="86" width="158" height="72" rx="12" opacity=".16"/>
    <text x="${x + 9}" y="113" font-size="22" font-weight="700">${a}</text><text x="${x + 9}" y="133" font-size="12" font-weight="600">${b}</text><text x="${x + 9}" y="149" font-size="9" opacity=".8">${c}</text>`).join('')}</g></svg>`;
  const homePrev = () => `<svg viewBox="0 0 340 170" class="wg-prev" role="img" aria-label="홈 화면 중간 크기 위젯 예시: 왼쪽 요약, 오른쪽 오늘 기록">
    <rect width="340" height="170" fill="#cfd8e6"/><rect x="14" y="10" width="312" height="150" rx="22" fill="#fffaf5"/>
    <g fill="#2f2a26"><text x="30" y="34" font-size="10.5" fill="#7a7069">마지막 수유</text>
    <text x="30" y="64" font-size="28" font-weight="800" fill="#c2563b">14:10</text>
    <text x="30" y="84" font-size="14" font-weight="700">🍼 120ml</text>
    <text x="30" y="105" font-size="11.5">오늘 6회 720ml</text><text x="30" y="121" font-size="11.5">💧5  💩2  😴 9시간 10분</text>
    <text x="30" y="137" font-size="11.5">😴 15:20부터 자는 중</text><text x="30" y="152" font-size="8.5" fill="#7a7069">15:35 기준</text>
    <text x="184" y="34" font-size="10.5" fill="#7a7069">오늘 기록</text>
    ${[['15:20', '😴 자는 중'], ['14:10', '🍼 120ml'], ['13:30', '🧷 소변'], ['12:05', '😴 ~13:25 (1시간 20분)']].map(([t, d], i) => `<text x="184" y="${56 + i * 22}" font-size="11.5" font-weight="700" fill="#7a7069">${t}</text><text x="220" y="${56 + i * 22}" font-size="${d.length > 12 ? 9 : 11.5}">${d}</text>`).join('')}</g></svg>`;

  const lockSteps = `<li>잠금화면을 <b>길게 누르기</b> → <b>사용자화</b> → <b>잠금 화면</b></li>
      <li>시계 아래 <b>위젯 추가</b> 칸 누르기 → 목록에서 <b>Scriptable</b> → <b>가로로 긴 위젯</b> 고르기 <span class="muted sm">(칸이 꽉 찼으면 기존 위젯을 －로 먼저 빼세요)</span></li>
      <li>방금 넣은 위젯을 <b>한 번 더 눌러</b> → <b>Script</b> 칸에서 <b>육아 위젯</b> 선택 → 닫기 → <b>완료</b></li>`;
  const pairSteps = `<li>잠금화면을 <b>길게 누르기</b> → <b>사용자화</b> → <b>잠금 화면</b> → 시계 아래 위젯 칸 누르기</li>
      <li>시계 아래에 다른 위젯이 있으면 <b>－</b>로 빼기 <span class="muted sm">(긴 위젯 두 개가 들어가면 줄이 꽉 차요)</span></li>
      <li>목록에서 <b>Scriptable</b> → <b>가로로 긴 위젯</b>을 <b>두 번</b> 넣기 <span class="muted sm">(이미 하나 있으면 하나만 더)</span></li>
      <li><b>왼쪽 위젯</b>을 눌러 <b>Script</b>는 <b>육아 위젯</b>, <b>Parameter</b>에는 <b>수유</b>라고 적기</li>
      <li><b>오른쪽 위젯</b>을 눌러 <b>Script</b>는 <b>육아 위젯</b>, <b>Parameter</b>에는 <b>기저귀</b>라고 적기 → 닫기 → <b>완료</b></li>`;
  const homeSteps = `<li>홈 화면 빈 곳을 <b>길게 누르기</b> → 왼쪽 위 <b>편집</b> → <b>위젯 추가</b></li>
      <li><b>Scriptable</b> 검색 → <b>중간 크기</b>(최근 4건) 또는 <b>큰 크기</b>(최근 8건) → <b>위젯 추가</b></li>
      <li>위젯을 길게 누르기 → <b>위젯 편집</b> → <b>Script</b> 칸에서 <b>육아 위젯</b> 선택</li>`;

  const andPrev = () => `<svg viewBox="0 0 340 150" class="wg-prev" role="img" aria-label="안드로이드 홈 화면 위젯 예시: 마지막 수유, 오늘 합계, 기저귀, 수면, 기준 시각">
    <rect width="340" height="150" fill="#cfd8e6"/><rect x="40" y="12" width="260" height="126" rx="18" fill="#fff"/>
    <g fill="#2f2a26" font-size="14">${['🍼 14:10 · 120ml', '오늘 6회 720ml · 💧5 💩2', '🧷 13:30 소변', '😴 15:20부터 자는 중', '12/26 15:35 기준'].map((t, i) => `<text x="58" y="${38 + i * 22}">${t}</text>`).join('')}</g></svg>`;
  function androidCard(code, h) {
    const file = new URL('widget-android.json', location.href.split(/[?#]/)[0]).href;
    return `${andPrev()}
      <p class="sm muted">예시 화면이에요. 가족이 남긴 기록이 모두 나오고, 위젯은 읽기만 해요. <b>아래 버튼은 안드로이드 폰에서</b> 눌러야 해요.</p>
      <ol class="ql-steps">
        <li>Play 스토어에서 <a href="${PLAY}" target="_blank" rel="noopener"><b>HTTP Shortcuts</b></a> 설치 후 한 번 열기 <span class="muted sm">(무료)</span></li>
        <li><a class="btn sm" id="wg-and-import" href="${h('http-shortcuts://import?url=' + encodeURIComponent(file))}">위젯 설정 가져오기</a></li>
        <li>여기로 돌아와 <a class="btn sm" id="wg-and-link" href="${h(`http-shortcuts://${AND_LINK}?bg_code=${encodeURIComponent(code)}`)}">가족 코드 연결</a> <span class="muted sm">“연결했어요”가 뜨면 성공</span></li>
        <li>홈 화면 빈 곳을 <b>길게 누르기</b> → <b>위젯</b> → <b>HTTP Shortcuts</b> → <b>Variable Widget</b>을 끌어다 놓기</li>
        <li>설정 화면에서 <b>Global Variable</b>은 <b>baby_now</b>, 글자 크기는 <b>14~16</b>, <b>When clicked, run shortcut</b>은 <b>육아 앱 열기</b> → 오른쪽 위 <b>✓</b></li>
        <li>HTTP Shortcuts 앱 메뉴의 <b>문제 해결</b>에서 <b>배터리 사용량 최적화 제외</b>와 <b>다른 앱 위에 표시 허용</b>을 켜기 <span class="muted sm">(자동 갱신이 멈추지 않게)</span></li>
      </ol>
      <details class="more"><summary>기록이 바로 안 바뀌어요 ▾</summary><p class="sm">약 <b>15분</b>마다 새로 받아요. 절전 상태에서는 더 늦을 수 있어서 맨 아래에 <b>“15:35 기준”</b>을 적어 뒀어요. 위젯을 누르면 육아 앱이 열리고 위젯도 새로고침돼요.</p></details>
      <details class="more"><summary>안 될 때 ▾</summary><ul class="sm">
        <li><b>버튼을 눌러도 반응이 없음</b>: HTTP Shortcuts를 먼저 설치하고, 이 화면을 Chrome에서 여세요.</li>
        <li><b>“바로가기를 찾을 수 없음”</b>: 2번 가져오기가 안 된 거예요. 2번부터 다시 하세요.</li>
        <li><b>“가족 코드를 다시 연결해 주세요”</b>: 3번 버튼을 다시 누르세요.</li>
        <li>메뉴 이름은 폰과 앱 버전에 따라 조금 다를 수 있어요.</li></ul></details>
      <p class="sm muted">가족 코드가 그 폰의 HTTP Shortcuts 앱에 저장되니 가족 폰에만 설치하세요. 갤럭시 잠금화면에 올리는 법은 <a href="android.html#s5">설치 안내</a>에 있어요.</p>
    </details>`;
  }

  function card({ code, cfg, h }) {
    if (!cfg.supabaseUrl || !code || code === 'LOCAL') return '';
    const pair = st.where === 'pair', lock = pair || st.where === 'lock';
    return `<details class="card ql" id="wg-card" ${st.open ? 'open' : ''}><summary><h2>📱 위젯으로 보기 <small>앱 안 열고 확인</small></h2></summary>
      <div class="seg mode">${[['ios', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<label><input type="radio" name="wgos" value="${k}" ${st.os === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${st.os === 'android' ? androidCard(code, h) : `
      <div class="seg mode">${[['lock', '🔒 한 칸'], ['pair', '🔒 두 칸'], ['home', '🏠 홈 화면']].map(([k, l]) => `<label><input type="radio" name="wgw" value="${k}" ${st.where === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${pair ? pairPrev() : lock ? lockPrev() : homePrev()}
      <p class="sm muted">예시 화면이에요. 가족이 남긴 기록이 모두 나오고, 위젯은 읽기만 해요.${pair ? ' <b>예전에 붙여넣은 코드라면</b> 아래에서 다시 복사해 Scriptable의 글을 전부 지우고 붙여넣으세요. 그래야 두 칸으로 나뉘어요.' : ''}</p>
      <h3 class="sm">위젯을 누르면 열 곳</h3>
      <div class="seg mode">${Object.entries(TAPS).map(([k, l]) => `<label><input type="radio" name="wgtap" value="${k}" ${st.tap === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <p class="sm muted">${TAP_NOTE[st.tap]} <b>바꾸면 아래에서 코드를 다시 복사</b>해 Scriptable의 글을 전부 지우고 붙여넣으세요.</p>
      <h3 class="sm">① 코드 넣기 <span class="muted">(폰마다 한 번)</span></h3>
      <ol class="ql-steps">
        <li>App Store에서 <a href="${APP}" target="_blank" rel="noopener"><b>Scriptable</b></a> 설치 <span class="muted sm">(무료, iOS 17 이상)</span></li>
        <li><button type="button" class="btn sm" id="wg-copy">내 위젯 코드 복사</button></li>
        <li>Scriptable 열기 → 오른쪽 위 <b>＋</b> → 빈 화면에 <b>붙여넣기</b></li>
        <li>위쪽 제목을 눌러 이름을 <b>육아 위젯</b>으로 바꾸기</li>
        <li><b>▶</b> 누르기 → 오늘 기록이 보이면 성공 → 닫고 <b>Done</b></li>
      </ol>
      ${st.err ? `<p class="note">${h(st.err)}</p>` : ''}
      ${st.show ? '<label class="fld sm">아래 글을 전부 선택해 복사하세요<textarea id="wg-text" rows="5" readonly></textarea></label>' : ''}
      <h3 class="sm">② ${lock ? '잠금화면' : '홈 화면'}에 올리기</h3>
      <ol class="ql-steps">${pair ? pairSteps : lock ? lockSteps : homeSteps}</ol>
      <details class="more"><summary>기록이 바로 안 바뀌어요 ▾</summary><p class="sm">위젯을 새로 그리는 때는 iPhone이 정해요. 자주 보는 위젯이 보통 <b>15~60분</b> 간격이에요(<a href="https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date" target="_blank" rel="noopener">Apple 문서</a>). 그래서 맨 아래에 <b>“15:35 기준”</b>을 적어 뒀어요. 그 뒤의 기록은 아직 안 보일 수 있으니, 수유 직전에는 <b>위젯을 눌러</b> 최신 기록을 확인하세요.</p></details>
      <details class="more"><summary>안 될 때 ▾</summary><ul class="sm">
        <li><b>“⚠️ 연결 안 됨”</b>: 인터넷이 끊겨 마지막으로 받은 기록을 보여주는 중이에요.</li>
        <li><b>“기록을 못 불러왔어요”</b>: 코드를 다시 복사해 Scriptable의 글을 전부 지우고 붙여넣으세요.</li>
        <li><b>위젯에 영어 안내만 보임</b>: ②의 마지막 단계(Script 고르기)가 빠진 거예요.</li>
        <li>메뉴 이름은 iOS와 앱 버전에 따라 조금 다를 수 있어요.</li></ul></details>
      <p class="sm muted">코드에 가족 코드가 들어 있으니 가족 폰에만 넣으세요. 잠금화면 위젯은 폰을 열지 않아도 남에게 보여요.</p>
    </details>`}`;
  }

  async function loadSrc() {
    if (st.src) return;
    const r = await fetch('widget-ios.js');
    const t = r.ok ? await r.text() : '';
    if (!SLOT.test(t)) throw new Error('위젯 코드를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러주세요.');
    st.src = t;
  }

  function bind({ code, cfg, rerender, toast }) {
    const c = document.getElementById('wg-card'); if (!c) return;
    // iPhone은 누른 직후에만 복사를 허용하므로 카드를 펼칠 때 코드를 미리 받아 둔다
    if (st.open) loadSrc().catch(() => {});
    c.addEventListener('toggle', e => { if (e.target !== c) return; st.open = c.open; if (c.open) loadSrc().catch(() => {}); });
    c.querySelectorAll('input[name=wgos]').forEach(x => x.onchange = () => { st.os = x.value; localStorage.setItem('bg.wgos', x.value); rerender(); });
    if (st.os === 'android') return;
    c.querySelectorAll('input[name=wgw]').forEach(x => x.onchange = () => { st.where = x.value; rerender(); });
    c.querySelectorAll('input[name=wgtap]').forEach(x => x.onchange = () => { st.tap = x.value; localStorage.setItem('bg.wgtap', x.value); rerender(); });
    const ta = document.getElementById('wg-text'); if (ta) { ta.value = fill(code, cfg); ta.onfocus = () => ta.select(); }
    document.getElementById('wg-copy').onclick = async () => {
      try { await loadSrc(); } catch (e) { st.err = e.message; return rerender(); }
      st.err = '';
      try { await navigator.clipboard.writeText(fill(code, cfg)); st.show = false; rerender(); toast('복사했어요 — Scriptable에 붙여넣으세요'); }
      catch { st.show = true; rerender(); toast('아래 글을 직접 복사하세요'); }
    };
  }

  return { card, bind };
})();
