/* 말로 기록 화면(안드로이드 Chrome): 마이크로 듣고 → quick_say RPC → 결과 표시
   여는 곳: 🎙 버튼, 앱 아이콘 길게 누르기(manifest shortcuts)·HTTP Shortcuts(./?say=1),
   빅스비·Gemini·측면 버튼으로 여는 별도 앱(say/index.html)
   ./?say=1&dry=1 은 시험(저장 안 함). 음성 인식이 없는 브라우저에서는 글자 입력(키보드 🎤)으로 대신한다 */
const Talk = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const isAndroid = /Android/i.test(navigator.userAgent);
  const ERR = {
    'not-allowed': '마이크가 막혀 있어요. 주소창 왼쪽 아이콘(앱이면 아이콘 길게 누르기 → ⓘ → 권한)에서 마이크를 허용해 주세요.',
    'audio-capture': '마이크를 쓸 수 없어요. 통화나 녹음 중인지 확인해 주세요.',
    network: '음성 인식에 인터넷이 필요해요. 연결을 확인해 주세요.',
    'no-speech': '말이 들리지 않았어요. 다시 눌러 말해 주세요.',
  };
  let env = null, dlg = null, rec = null, st = {};
  const $ = s => dlg.querySelector(s);

  function draw() {
    const { h } = env, on = st.mode === 'listen', busy = st.mode === 'send';
    dlg.innerHTML = `<div class="sheet talk">
      <h2>🎙 말로 기록 ${st.dry ? '<small>시험 · 저장 안 함</small>' : ''}</h2>
      ${SR ? `<button type="button" class="mic ${on ? 'on' : ''}" id="tk-mic" ${busy ? 'disabled' : ''} aria-label="${on ? '말 끝내기' : '말하기'}">🎙</button>
      <p class="talk-st" id="tk-st" role="status">${on ? '듣고 있어요… 다 말했으면 잠깐 기다리세요' : busy ? '기록하는 중…' : st.out ? '더 있으면 다시 눌러 말하세요' : '눌러서 말하세요'}</p>`
      : '<p class="sm">이 브라우저는 바로 듣기를 지원하지 않아요. 아래 칸을 누르고 <b>키보드의 🎤</b>로 말해 주세요.</p>'}
      ${st.out ? `<pre class="ql-out talk-out" role="alert">${h(st.out)}</pre>` : on || busy ? '' : '<p class="sm muted talk-ex">“분유 120” · “1시간 반 잤어” · “방금 잠들었어” · “소변”</p>'}
      <form id="tk-form"><label class="fld sm">${st.heard ? '들은 말 (고쳐서 다시 보낼 수 있어요)' : '글자로 적기'}<input id="tk-text" value="${h(st.text || '')}" maxlength="200" autocomplete="off" enterkeyhint="send" ${on || busy ? 'disabled' : ''}></label>
      <div class="actions"><button type="button" class="btn ghost" id="tk-x">닫기</button>
        ${st.undo ? '<button type="button" class="btn ghost danger" id="tk-undo">방금 것 취소</button>' : ''}
        <button class="btn" ${on || busy ? 'disabled' : ''}>${st.dry ? '시험하기' : '기록하기'}</button></div></form></div>`;
    $('#tk-mic')?.addEventListener('click', () => (st.mode === 'listen' ? rec?.stop() : listen()));
    $('#tk-text').oninput = e => { st.text = e.target.value; };
    $('#tk-form').onsubmit = e => { e.preventDefault(); if ((st.text || '').trim()) send(st.text.trim()); };
    $('#tk-x').onclick = () => dlg.close();
    $('#tk-undo')?.addEventListener('click', () => send('취소'));
  }

  // retry: 빅스비가 마이크를 놓기 전에 열리면 시작하자마자 실패할 수 있어 한 번만 다시 시도
  function listen(retry = false) {
    if (rec) return;
    const r = rec = new SR(), began = Date.now();
    let text = '', final = false, error = '';
    r.lang = 'ko-KR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = e => {
      const last = e.results[e.results.length - 1]; // 이어 붙이면 안드로이드에서 같은 말이 겹칠 수 있어 마지막 결과만 쓴다
      text = last[0].transcript.trim(); final = last.isFinal;
      if (rec === r) $('#tk-text').value = text;
    };
    r.onerror = e => { error = e.error; };
    r.onend = () => {
      if (rec !== r) return; // 닫거나 다른 앱으로 나가서 그만둔 경우: 보내지 않는다
      rec = null;
      if (retry && !text && ['audio-capture', 'aborted'].includes(error) && Date.now() - began < 1500) {
        const mine = st; st.mode = '';
        setTimeout(() => { if (st === mine && dlg.open && !document.hidden) listen(); }, 800);
        return;
      }
      st.text = text; st.heard = !!text; st.mode = '';
      if (text && final && !error) return send(text);
      st.out = text ? '⚠️ 끝까지 못 들었어요. 아래 글이 맞으면 기록하기를, 아니면 다시 말해 주세요.' : '⚠️ ' + (ERR[error] || ERR['no-speech']);
      draw();
    };
    Object.assign(st, { mode: 'listen', text: '', heard: false, out: '', undo: false });
    draw();
    try { r.start(); } catch { rec = null; st.mode = ''; draw(); }
  }

  function stop() { const r = rec; rec = null; if (r) r.abort(); }

  async function send(text) {
    const mine = st, { cfg, code, me } = env.get();
    Object.assign(st, { mode: 'send', out: '', undo: false });
    draw();
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 15000);
    try {
      if (Store.status().pending) await Store.sync(); // 이 폰에서 아직 못 보낸 기록(잠듦 등)을 서버가 먼저 알게
      const r = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/quick_say`, { method: 'POST', signal: ac.signal,
        headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey },
        body: JSON.stringify({ p_code: code, p_text: text, p_by: me || '음성', p_dry: !!st.dry }) });
      const body = await r.text();
      mine.out = r.ok ? JSON.parse(body) : `⚠️ 기록 안 함: 서버 오류 ${r.status}\n${body.slice(0, 150)}`;
      mine.undo = mine.out.startsWith('✅');
      if (mine.undo || mine.out.startsWith('↩️')) mine.text = '';
    } catch {
      mine.out = mine.dry ? '⚠️ 연결이 안 돼요. 인터넷을 확인해 주세요.' : '⚠️ 저장됐는지 확인하지 못했어요. 인터넷을 확인하고, 기록 탭에 없을 때만 다시 보내 주세요.';
    } finally { clearTimeout(timer); }
    mine.mode = ''; mine.heard = !!mine.text;
    if (!mine.dry) Store.sync();
    if (st === mine && dlg.open) draw();
  }

  async function open({ auto = false, dry = false } = {}) {
    if (dlg.open) return;
    st = { mode: '', text: '', out: '', dry };
    draw(); dlg.showModal();
    if (!SR) return $('#tk-text').focus();
    if (!auto) return listen();
    // 바로 열었을 때: 마이크를 이미 허용한 폰이면 누르지 않아도 듣기 시작
    const mine = st;
    try { const p = await navigator.permissions.query({ name: 'microphone' }); if (p.state === 'granted' && st === mine && dlg.open && !st.mode && !document.hidden) listen(true); } catch {}
  }

  // 다시 앞으로 나왔을 때. 아직 못 보낸 문장이 있거나 보내는 중이면 그대로 둔다
  function resume() {
    if (dlg.open && (st.mode || st.text)) return;
    if (!dlg.open) return open({ auto: true });
    dlg.addEventListener('close', () => open({ auto: true }), { once: true });
    dlg.close();
  }

  function init(e) {
    env = e; dlg = document.getElementById('sheet');
    dlg.addEventListener('close', stop);
    document.addEventListener('visibilitychange', () => { if (document.hidden && rec) { stop(); st.mode = ''; draw(); } });
    document.getElementById('talk-fab')?.addEventListener('click', () => open());
    const q = new URLSearchParams(location.search);
    if (q.has('say') && env.get().ready) {
      history.replaceState(null, '', location.pathname); // 새로고침 때 다시 열리지 않게
      open({ auto: true, dry: q.has('dry') });
    }
  }
  // 아이폰은 단축어로 기록하므로 버튼은 안드로이드에만 보인다
  const showFab = ready => { document.getElementById('talk-fab').hidden = !(ready && isAndroid); };

  return { init, open, resume, showFab };
})();
