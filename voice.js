/* 말로 기록 안내 카드: iPhone 단축어(텍스트 받아쓰기) 설정 도우미 + 말 알아듣기 테스트
   안드로이드는 앱 안의 말로 기록 화면(talk.js)을 쓰므로 여는 방법만 안내
   서버 함수 quick_say(p_code, p_text, p_by, p_dry) — voicelog.sql 참고 */
const VoiceLog = (() => {
  const EX = ['분유 120', '2시에 분유 100 먹었어', '1시간 반 잤어', '2시부터 3시 반까지 잤어', '분유 120 먹고 40분 잤어', '방금 잠들었어', '깼어', '소변', '대변 묽어', '분유 120 먹고 소변 봤어'];
  const st = { open: false, text: '', out: '', os: /Android/i.test(navigator.userAgent) ? 'android' : 'ios' };
  const url = cfg => `${cfg.supabaseUrl}/rest/v1/rpc/quick_say`;

  const flow = () => `<svg viewBox="0 0 340 92" class="ql-flow" role="img" aria-label="말하면 가족 앱에 기록되는 흐름">
    <defs><marker id="va" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#9a8f84"/></marker></defs>
    ${[['🎙', '말하기', '“분유 120”'], ['🔎', '알아듣기', '양·시각·길이'], ['☁️', '공유 DB 저장', '애매하면 안 함'], ['🔔', '결과 알림', '틀리면 “취소”']].map(([i, t, s], k) => `
      <g transform="translate(${k * 86},6)"><rect width="72" height="62" rx="12" fill="${k === 0 ? '#fde8d8' : '#fff'}" stroke="#e2d8cc"/>
      <text x="36" y="24" text-anchor="middle" font-size="17">${i}</text>
      <text x="36" y="42" text-anchor="middle" font-size="10" font-weight="700" fill="#3b332c">${t}</text>
      <text x="36" y="55" text-anchor="middle" font-size="9" fill="#8a7f74">${s}</text></g>
      ${k < 3 ? `<line x1="${k * 86 + 73}" y1="37" x2="${k * 86 + 85}" y2="37" stroke="#9a8f84" stroke-width="1.5" marker-end="url(#va)"/>` : ''}`).join('')}
    <text x="170" y="86" text-anchor="middle" font-size="9.5" fill="#8a7f74">시각을 말하지 않으면 “지금”으로 기록해요</text>
  </svg>`;

  const copyRow = (label, val, key) => `<div class="ql-row vl-row"><div class="ql-k">${label}</div><code class="ql-v" id="vv-${key}">${val}</code><button type="button" class="btn ghost sm" data-vcopy="${key}">복사</button></div>`;

  const voiceActions = (code, me, cfg, h) => `
        <li>동작 추가 → <b>텍스트 받아쓰기</b> → 펼쳐서 언어를 <b>한국어</b>로</li>
        <li>동작 추가 → <b>URL 콘텐츠 가져오기</b> → URL 칸에 붙여넣기 ${copyRow('URL', h(url(cfg)), 'url')}</li>
        <li>그 동작을 펼쳐서 <b>방법: POST</b> → <b>헤더</b>에 새 항목: 키 <code>apikey</code>, 값은 ${copyRow('apikey', h(cfg.supabaseAnonKey), 'key')}</li>
        <li><b>요청 본문: JSON</b> → <b>새로운 필드 추가 → 텍스트</b>를 3번
          ${copyRow('p_code', h(code), 'code')}
          ${copyRow('p_by', h(me || '음성'), 'by')}
          <div class="ql-row vl-row"><div class="ql-k">p_text</div><code class="ql-v">받아쓴 텍스트 (변수)</code><span></span></div>
          <span class="muted sm">p_text 값 칸은 글자를 치지 말고, 키보드 위에 뜨는 변수 <b>받아쓴 텍스트</b>를 고르세요.</span></li>
        <li>동작 추가 → <b>알림 보기</b> → 내용에 방금 만든 <b>URL 콘텐츠</b> 변수</li>`;

  const steps = (code, me, cfg, h) => `
      <ol class="ql-steps">
        <li><b>단축어</b> 앱 → 오른쪽 위 <b>＋</b> → 이름을 <b>“말로 기록”</b>으로</li>
        ${voiceActions(code, me, cfg, h)}
        <li>▶️로 한 번 실행해 마이크·네트워크 접근을 <b>허용</b></li>
      </ol>
      <p class="sm">이제 <b>“시리야, 말로 기록”</b>이라고 부른 뒤 말하면 돼요. 잠금화면 버튼·동작 버튼·뒷면 탭에 붙이는 법은 위 🔒 카드와 같아요.</p>`;

  const androidSteps = `
      <ol class="ql-steps">
        <li>화면 오른쪽 아래 <b>🎙</b>를 누르고 말하면 끝이에요. 처음 한 번만 마이크를 <b>허용</b>하세요.</li>
        <li>설치 안내대로 <b>말로 기록</b> 앱을 만들면 <b>“하이 빅스비, 말로 기록 열어 줘”</b>로 열고 바로 말할 수 있어요.</li>
      </ol>
      <p class="sm"><a href="android.html"><b>안드로이드 설치 안내 열기</b></a> <span class="muted">(빅스비로 부르기·위젯·잠금화면까지)</span></p>
      <p class="sm muted">Chrome에서 쓰세요. 말소리를 글자로 바꾸는 일은 Chrome의 음성 인식이 하고, 앱에는 글자만 저장돼요.</p>`;

  function card({ code, me, cfg, h }) {
    if (!cfg.supabaseUrl || !code || code === 'LOCAL') return '';
    return `<details class="card ql" id="vl-card" ${st.open ? 'open' : ''}><summary><h2>🎙 말로 기록 <small>수유·수면·기저귀</small></h2></summary>
      ${flow()}
      <h3 class="sm">① 먼저 시험해 보기 <span class="muted">(저장 안 함)</span></h3>
      <div class="chips ql-chips">${EX.map(x => `<button type="button" class="chip" data-vex="${h(x)}">${h(x)}</button>`).join('')}</div>
      <label class="fld sm">말할 문장 <span class="muted">(키보드의 🎤로 말해도 돼요)</span><input id="vl-text" value="${h(st.text)}" placeholder="예: 2시에 분유 120 먹고 1시간 반 잤어"></label>
      <button type="button" class="btn ghost" id="vl-test">어떻게 기록되는지 보기</button>
      ${st.out ? `<pre class="ql-out">${h(st.out)}</pre>` : ''}
      <h3 class="sm">② 폰에서 쓰기</h3>
      <div class="seg mode">${[['ios', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<label><input type="radio" name="vlos" value="${k}" ${st.os === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${st.os === 'android' ? androidSteps : steps(code, me, cfg, h)}
      <details class="more"><summary>이렇게 말하면 돼요 ▾</summary><ul class="sm">
        <li><b>수유:</b> “분유 120”, “30분 전에 분유 90”, “유축 80”</li>
        <li><b>잔 시간:</b> “1시간 반 잤어”(지금 깬 것으로 계산), “2시부터 3시 반까지 잤어”</li>
        <li><b>지금 상태:</b> “방금 잠들었어”, “깼어”</li>
        <li><b>기저귀:</b> “소변”, “30분 전에 대변”, “소변 대변 다 봤어”, “묽은 대변”</li>
        <li><b>한꺼번에:</b> “2시에 분유 120 먹고 1시간 반 잤어”, “분유 120 먹고 소변 봤어”</li>
        <li><b>어제 것:</b> “어제 밤 11시에 분유 100”</li>
        <li><b>되돌리기:</b> “취소” — 30분 안에 내가 말로 남긴 마지막 기록을 지워요</li></ul>
        <p class="sm muted">대변 색을 말하지 않으면 정상으로 남아요. 오전/오후를 안 붙이면 가장 최근에 지난 시각으로 봐요. 양이 빠졌거나 이미 있는 수면과 겹치는 등 애매하면 <b>아무것도 저장하지 않고</b> 이유를 알려줘요. 들은 문장은 기록과 함께 가족 DB에 저장돼요.</p></details>
      ${st.os === 'android' ? '' : '<p class="sm muted">단축어에 가족 코드가 들어가니 가족 폰에만 만드세요. 폰이 잠겨 있으면 잠금 해제를 요구할 수 있어요.</p>'}
    </details>`;
  }

  function bind({ code, me, cfg, rerender, toast }) {
    const c = document.getElementById('vl-card'); if (!c) return;
    c.addEventListener('toggle', e => { if (e.target === c) st.open = c.open; });
    const inp = document.getElementById('vl-text');
    inp.oninput = () => { st.text = inp.value; };
    c.querySelectorAll('[data-vcopy]').forEach(x => x.onclick = async () => {
      const el = document.getElementById('vv-' + x.dataset.vcopy);
      try { await navigator.clipboard.writeText(el.textContent); toast('복사했어요'); }
      catch { const r = document.createRange(); r.selectNodeContents(el); getSelection().removeAllRanges(); getSelection().addRange(r); toast('선택됐어요 — 길게 눌러 복사'); }
    });
    c.querySelectorAll('input[name=vlos]').forEach(x => x.onchange = () => { st.os = x.value; rerender(); });
    const test = async () => {
      if (!st.text.trim()) return toast('문장을 입력하세요');
      st.out = '확인 중…'; rerender();
      try {
        const r = await fetch(url(cfg), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey }, body: JSON.stringify({ p_code: code, p_text: st.text, p_by: me || '음성', p_dry: true }) });
        const t = await r.text();
        st.out = r.ok ? JSON.parse(t)
          : r.status === 404 ? '⚠️ 서버에 말로 기록 기능이 아직 없어요.\nSupabase → SQL Editor에서 voicelog.sql을 한 번 실행해주세요.'
          : `⚠️ ${r.status} ${t.slice(0, 200)}`;
      } catch (e) { st.out = '⚠️ 네트워크 오류: ' + e.message; }
      rerender();
    };
    document.getElementById('vl-test').onclick = test;
    c.querySelectorAll('[data-vex]').forEach(x => x.onclick = () => { st.text = x.dataset.vex; test(); });
  }

  return { card, bind };
})();
