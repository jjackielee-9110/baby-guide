/* 잠금화면 빠른 기록: iPhone 단축어 / Android HTTP Shortcuts 설정 도우미
   서버 함수 quick_log(p_code, p_kind, p_ml, p_by) — quicklog.sql 참고 */
const QuickLog = (() => {
  const BTNS = [
    { id: 'f80', kind: 'formula', ml: 80, icon: '🍼', label: '분유 80' },
    { id: 'f100', kind: 'formula', ml: 100, icon: '🍼', label: '분유 100' },
    { id: 'f120', kind: 'formula', ml: 120, icon: '🍼', label: '분유 120' },
    { id: 'f150', kind: 'formula', ml: 150, icon: '🍼', label: '분유 150' },
    { id: 'pee', kind: 'pee', icon: '💧', label: '소변' },
    { id: 'poo', kind: 'poo', icon: '💩', label: '대변' },
    { id: 'both', kind: 'both', icon: '🧷', label: '소+대' },
    { id: 'sleep', kind: 'sleep', icon: '😴', label: '잠듦' },
    { id: 'wake', kind: 'wake', icon: '🌤', label: '깼어요' },
    { id: 'status', kind: 'status', icon: '📋', label: '현황만' },
  ];
  const st = { sel: 'f120', ml: '', os: localStorage.getItem('bg.qos') || 'ios', open: false, test: '' };

  const url = cfg => `${cfg.supabaseUrl}/rest/v1/rpc/quick_log`;
  const body = (code, me, b, ml) => JSON.stringify({ p_code: code, p_kind: b.kind, ...(b.kind === 'formula' ? { p_ml: Number(ml || b.ml) } : {}), p_by: me || '단축어' });
  const cur = () => BTNS.find(b => b.id === st.sel) || BTNS[2];

  // 흐름도 (SVG)
  const flow = () => `<svg viewBox="0 0 340 92" class="ql-flow" role="img" aria-label="잠금화면 버튼에서 가족 앱까지 흐름">
    <defs><marker id="qa" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#9a8f84"/></marker></defs>
    ${[['🔒', '잠금화면 버튼', '탭 1번'], ['⚡', '단축어 실행', '앱 안 열림'], ['☁️', '공유 DB 저장', '시각 = 지금'], ['👨‍👩‍👧', '가족 앱 반영', '15초 내']].map(([i, t, s], k) => `
      <g transform="translate(${k * 86},6)"><rect width="72" height="62" rx="12" fill="${k === 0 ? '#fde8d8' : '#fff'}" stroke="#e2d8cc"/>
      <text x="36" y="24" text-anchor="middle" font-size="17">${i}</text>
      <text x="36" y="42" text-anchor="middle" font-size="10" font-weight="700" fill="#3b332c">${t}</text>
      <text x="36" y="55" text-anchor="middle" font-size="9" fill="#8a7f74">${s}</text></g>
      ${k < 3 ? `<line x1="${k * 86 + 73}" y1="37" x2="${k * 86 + 85}" y2="37" stroke="#9a8f84" stroke-width="1.5" marker-end="url(#qa)"/>` : ''}`).join('')}
    <text x="170" y="86" text-anchor="middle" font-size="9.5" fill="#8a7f74">결과(“🍼 분유 120ml 기록 · 직전 수유 18:10 (3시간 전)”)가 알림으로 떠요</text>
  </svg>`;

  const copyRow = (label, val, key) => `<div class="ql-row"><div class="ql-k">${label}</div><code class="ql-v" id="qv-${key}">${val}</code><button type="button" class="btn ghost sm" data-qcopy="${key}">복사</button></div>`;

  function iosSteps(b) {
    return `<ol class="ql-steps">
      <li><b>단축어</b> 앱 → 오른쪽 위 <b>＋</b> → 이름을 <b>“${b.icon} ${b.label}”</b>로</li>
      <li>동작 추가 → <b>텍스트</b> → 위 <b>본문</b>을 복사해 붙여넣기</li>
      <li>동작 추가 → <b>URL의 콘텐츠 가져오기</b> → URL 칸에 위 <b>URL</b> 붙여넣기<br>
        ▸ 펼쳐서 <b>방법: POST</b> · <b>헤더</b> 2개 추가: <code>apikey</code> = 위 키, <code>Content-Type</code> = <code>application/json</code><br>
        ▸ <b>요청 본문: 파일</b> → 파일 칸에 2번의 <b>텍스트</b> 변수 넣기</li>
      <li>동작 추가 → <b>알림 보기</b> → 내용에 <b>URL의 콘텐츠</b> 변수</li>
      <li>잠금화면을 길게 누르기 → <b>사용자화</b> → <b>잠금 화면</b> → 아래 손전등/카메라 버튼의 <b>－</b> → <b>＋</b> → <b>단축어</b> → 방금 만든 단축어 선택 <span class="muted sm">(iOS 18 이상)</span></li>
    </ol>
    <details class="more"><summary>한 버튼에 여러 개 넣기 (메뉴형) ▾</summary>
      <p class="sm">2번 대신 <b>메뉴에서 선택</b> 동작을 넣고 항목을 “분유 120 / 분유 150 / 소변 / 대변 / 깼어요…”로 만든 뒤, 각 항목 안에 <b>텍스트</b>(그 버튼의 본문)를 하나씩 넣으세요. 3번의 파일 칸에는 <b>메뉴 결과</b> 변수를 넣으면 돼요. 잠금화면 버튼 1개 → 메뉴 1번 탭 = 2탭 기록.</p></details>
    <details class="more"><summary>다른 곳에 붙이기 (동작 버튼 · 뒷면 탭 · Siri) ▾</summary>
      <ul class="sm">
        <li><b>동작 버튼</b>(iPhone 15 Pro 이상): 설정 → 동작 버튼 → 단축어 → 선택</li>
        <li><b>뒷면 탭</b>: 설정 → 손쉬운 사용 → 터치 → 뒷면 탭 → 이중 탭 → 단축어 선택 (폰 뒷면 톡톡 = 기록)</li>
        <li><b>Siri</b>: 단축어 이름 그대로 “시리야, 분유 120” — 손이 바쁠 때</li>
        <li><b>제어 센터</b>: 제어 센터 편집 → 컨트롤 추가 → 단축어</li>
      </ul></details>
    <details class="more"><summary>안 될 때 (요청 본문을 JSON으로 직접 입력하는 방법) ▾</summary>
      <p class="sm">2번 텍스트 동작 없이, 3번에서 <b>요청 본문: JSON</b>을 고르고 필드를 하나씩 추가해도 돼요: <code>p_code</code>(텍스트) · <code>p_kind</code>(텍스트) · ${b.kind === 'formula' ? '<code>p_ml</code>(숫자) · ' : ''}<code>p_by</code>(텍스트). 이때 Content-Type 헤더는 없어도 돼요.</p></details>`;
  }
  function androidSteps(b) {
    return `<ol class="ql-steps">
      <li>Play 스토어에서 <b>HTTP Shortcuts</b> 앱 설치 <span class="muted sm">(무료·오픈소스)</span></li>
      <li>＋ → <b>일반 단축키</b> → 이름 “${b.icon} ${b.label}” · <b>방법 POST</b> · URL 붙여넣기</li>
      <li><b>요청 헤더</b>: <code>apikey</code> = 위 키</li>
      <li><b>요청 본문</b>: 사용자 지정 텍스트 · 콘텐츠 유형 <code>application/json</code> · 위 본문 붙여넣기</li>
      <li><b>응답 처리</b>: 성공 시 <b>토스트로 응답 표시</b></li>
      <li>단축키 길게 누르기 → <b>빠른 설정 타일</b>에 배치 → 잠금 상태에서 화면을 내려 바로 탭. 홈 화면 위젯으로도 둘 수 있어요.</li>
    </ol>
    <p class="sm muted">메뉴 이름은 앱 버전에 따라 조금 다를 수 있어요. 갤럭시 잠금화면 아래 바로가기 2칸은 “앱 열기”만 돼서 이 용도엔 빠른 설정 타일이 맞아요.</p>`;
  }

  function card({ code, me, cfg, h }) {
    if (!cfg.supabaseUrl || !code || code === 'LOCAL') return '';
    const b = cur();
    const bodyTxt = body(code, me, b, st.ml);
    return `<details class="card ql" id="ql-card" ${st.open ? 'open' : ''}><summary><h2>🔒 잠금화면에서 바로 기록 <small>앱 안 열고 1탭</small></h2></summary>
      ${flow()}
      <p class="sm">폰의 <b>단축어</b>가 이 앱의 공유 DB에 직접 기록해요. 버튼마다 단축어 하나를 만들어 잠금화면·동작 버튼·뒷면 탭에 붙입니다. 처음 한 번만 설정하면 돼요(버튼당 3분 정도).</p>
      <div class="seg mode">${[['ios', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<label><input type="radio" name="qos" value="${k}" ${st.os === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <h3 class="sm">① 만들 버튼 고르기</h3>
      <div class="chips ql-chips">${BTNS.map(x => `<button type="button" class="chip ${x.id === st.sel ? 'on' : ''}" data-qsel="${x.id}">${x.icon} ${x.label}</button>`).join('')}</div>
      ${b.kind === 'formula' ? `<label class="fld sm">다른 양(ml)으로 <input type="number" inputmode="numeric" id="ql-ml" placeholder="${b.ml}" value="${h(st.ml)}"></label>` : ''}
      <h3 class="sm">② 아래 3가지를 복사해서 붙여넣기</h3>
      ${copyRow('URL', h(url(cfg)), 'url')}
      ${copyRow('apikey', h(cfg.supabaseAnonKey), 'key')}
      ${copyRow('본문', h(bodyTxt), 'body')}
      <p class="sm muted">기록자 이름은 “${h(me || '단축어')}”로 남아요(설정 → 나에서 바꾼 뒤 다시 복사). 본문에 가족 코드가 들어 있으니 가족 폰에만 만드세요.</p>
      <h3 class="sm">③ ${st.os === 'ios' ? 'iPhone 단축어 만들기' : 'Android 설정'}</h3>
      ${st.os === 'ios' ? iosSteps(b) : androidSteps(b)}
      <h3 class="sm">④ 연결 확인</h3>
      <button type="button" class="btn ghost" id="ql-test">서버 연결 테스트 (기록 안 남김)</button>
      ${st.test ? `<pre class="ql-out">${h(st.test)}</pre>` : ''}
      <p class="sm muted">같은 버튼을 90초 안에 두 번 누르면 한 번만 기록돼요(잠금화면 오터치 방지). 잘못 기록한 건 기록 탭에서 지우면 됩니다.</p>
    </details>`;
  }

  function bind({ code, me, cfg, rerender, toast }) {
    const c = document.getElementById('ql-card'); if (!c) return;
    c.addEventListener('toggle', () => { st.open = c.open; });
    c.querySelectorAll('[data-qsel]').forEach(x => x.onclick = () => { st.sel = x.dataset.qsel; st.ml = ''; rerender(); });
    c.querySelectorAll('input[name=qos]').forEach(x => x.onchange = () => { st.os = x.value; localStorage.setItem('bg.qos', x.value); rerender(); });
    const ml = document.getElementById('ql-ml');
    if (ml) ml.oninput = () => { st.ml = ml.value.replace(/\D/g, ''); document.getElementById('qv-body').textContent = body(code, me, cur(), st.ml); };
    c.querySelectorAll('[data-qcopy]').forEach(x => x.onclick = async () => {
      const t = document.getElementById('qv-' + x.dataset.qcopy).textContent;
      try { await navigator.clipboard.writeText(t); toast('복사했어요'); }
      catch { const r = document.createRange(); r.selectNodeContents(document.getElementById('qv-' + x.dataset.qcopy)); getSelection().removeAllRanges(); getSelection().addRange(r); toast('선택됐어요 — 길게 눌러 복사'); }
    });
    document.getElementById('ql-test').onclick = async () => {
      st.test = '확인 중…'; rerender();
      try {
        const r = await fetch(url(cfg), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey }, body: JSON.stringify({ p_code: code, p_kind: 'status', p_by: me }) });
        const t = await r.text();
        st.test = r.ok ? '✅ 연결됨\n' + JSON.parse(t)
          : r.status === 404 ? '⚠️ 서버에 빠른 기록 기능이 아직 없어요.\nSupabase → SQL Editor에서 quicklog.sql을 한 번 실행해주세요.'
          : `⚠️ ${r.status} ${t.slice(0, 200)}`;
      } catch (e) { st.test = '⚠️ 네트워크 오류: ' + e.message; }
      rerender();
    };
  }

  return { card, bind };
})();
