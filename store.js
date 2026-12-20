/* 저장소: Supabase(RPC, 가족코드) 또는 기기 내 저장(localStorage)
   모든 쓰기는 먼저 로컬에 반영(낙관적) → 서버로 전송 → 주기적 동기화 */
const Store = (() => {
  const LS = 'bg.v1';
  const cfg = window.BG_CONFIG || {};
  const remote = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  let st = load() || { me: '', code: '', family: null, events: {}, tasks: {}, since: '1970-01-01T00:00:00Z', pending: [] };
  const subs = [];
  let syncing = false, lastSyncOk = null, lastError = '';

  function load() { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } }
  function save() { localStorage.setItem(LS, JSON.stringify(st)); }
  function emit() { save(); subs.forEach(f => f()); }

  async function rpc(fn, args) {
    let r;
    try {
      r = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey, ...(cfg.supabaseAnonKey.startsWith('eyJ') ? { Authorization: `Bearer ${cfg.supabaseAnonKey}` } : {}) }, // 신형 publishable key는 JWT가 아니므로 Bearer 생략
        body: JSON.stringify(args),
      });
    } catch (e) {
      // Safari 'Load failed' / Chrome 'Failed to fetch': 응답 자체를 못 받음(오프라인, Supabase 프로젝트 일시정지, 주소 오류)
      throw new Error(navigator.onLine === false
        ? '인터넷 연결이 없어요. 연결 후 다시 시도하세요.'
        : '공유 서버에 연결하지 못했어요. 인터넷을 확인하고, 계속되면 Supabase 프로젝트가 일시정지(Paused) 상태인지 확인하세요.');
    }
    if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
  }

  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

  async function createFamily(f) {
    if (remote) {
      const code = await rpc('create_family', { p_baby_name: f.baby_name || '', p_birth_date: f.birth_date || null, p_due_date: f.due_date || null });
      st.code = code;
      st.family = await rpc('get_family', { p_code: code });
    } else {
      st.code = 'LOCAL';
      st.family = { ...f };
    }
    st.events = {}; st.tasks = {}; st.since = '1970-01-01T00:00:00Z'; st.pending = [];
    emit();
    return st.code;
  }

  async function joinFamily(code) {
    code = code.trim().toUpperCase();
    if (!remote) throw new Error('공유 DB가 아직 연결되지 않았습니다.');
    const fam = await rpc('get_family', { p_code: code });
    if (!fam) throw new Error('가족 코드를 찾을 수 없습니다.');
    st.code = code; st.family = fam; st.events = {}; st.tasks = {}; st.since = '1970-01-01T00:00:00Z'; st.pending = [];
    emit();
    await sync();
  }

  async function saveFamily(patch) {
    st.family = { ...st.family, ...patch };
    emit();
    if (remote) {
      st.family = await rpc('update_family', { p_code: st.code, p_baby_name: st.family.baby_name || '', p_birth_date: st.family.birth_date || null, p_due_date: st.family.due_date || null });
      emit();
    }
  }

  function setMe(name) { st.me = name; emit(); }

  function upsertEvent(ev) {
    const e = { id: ev.id || uuid(), type: ev.type, data: ev.data || {}, t: ev.t || new Date().toISOString(), t_end: ev.t_end ?? null, by_name: ev.by_name || st.me, deleted: false };
    st.events[e.id] = e;
    queue({ op: 'ev', e });
    return e;
  }
  function deleteEvent(id) {
    const e = st.events[id]; if (!e) return;
    e.deleted = true;
    queue({ op: 'del', id });
  }
  function setTask(key, done) {
    if (done) st.tasks[key] = { done_at: new Date().toISOString(), by_name: st.me };
    else delete st.tasks[key];
    queue({ op: 'task', key, done });
  }

  function queue(item) {
    if (remote) st.pending.push(item);
    emit();
    if (remote) flush();
  }

  async function flush() {
    while (st.pending.length) {
      const it = st.pending[0];
      try {
        if (it.op === 'ev') await rpc('upsert_event', { p_code: st.code, p_id: it.e.id, p_type: it.e.type, p_data: it.e.data, p_t: it.e.t, p_t_end: it.e.t_end, p_by: it.e.by_name });
        else if (it.op === 'del') await rpc('delete_event', { p_code: st.code, p_id: it.id });
        else if (it.op === 'task') await rpc('set_task', { p_code: st.code, p_key: it.key, p_done: it.done, p_by: st.me });
        st.pending.shift(); save();
        lastSyncOk = new Date(); lastError = '';
      } catch (e) { lastError = String(e.message || e); emit(); return; }
    }
  }

  async function sync() {
    if (!remote || !st.code || syncing) return;
    syncing = true;
    try {
      await flush();
      for (let guard = 0; guard < 50; guard++) {
        // 2분 겹쳐서 조회: 동시 커밋으로 늦게 보이는 행을 놓치지 않기 위해 (중복은 id로 덮어씀)
        const q = new Date(Math.max(0, Date.parse(st.since) - 120000)).toISOString();
        const rows = await rpc('list_changes', { p_code: st.code, p_since: guard === 0 ? q : st.since }) || [];
        for (const r of rows) {
          if (Date.parse(r.updated_at) >= Date.parse(st.since)) st.since = r.updated_at;
          if (st.pending.some(p => (p.e && p.e.id === r.id) || p.id === r.id)) continue; // 로컬 미전송 변경 우선
          st.events[r.id] = r;
        }
        if (rows.length < 1000) break;
      }
      const tasks = await rpc('list_tasks', { p_code: st.code }) || [];
      const pendingKeys = new Set(st.pending.filter(p => p.op === 'task').map(p => p.key));
      const next = {};
      for (const k of pendingKeys) if (st.tasks[k]) next[k] = st.tasks[k];
      for (const t of tasks) if (!pendingKeys.has(t.key)) next[t.key] = { done_at: t.done_at, by_name: t.by_name };
      st.tasks = next;
      const fam = await rpc('get_family', { p_code: st.code });
      if (fam) st.family = fam;
      lastSyncOk = new Date(); lastError = '';
    } catch (e) { lastError = String(e.message || e); }
    finally { syncing = false; emit(); }
  }

  function events() { return Object.values(st.events).filter(e => !e.deleted).sort((a, b) => b.t.localeCompare(a.t)); }

  function exportJSON() { return JSON.stringify({ family: st.family, events: events(), tasks: st.tasks }, null, 1); }

  function leave() { localStorage.removeItem(LS); st = { me: st.me, code: '', family: null, events: {}, tasks: {}, since: '1970-01-01T00:00:00Z', pending: [] }; emit(); }

  return {
    remote, get state() { return st; }, events, createFamily, joinFamily, saveFamily, setMe, upsertEvent, deleteEvent, setTask, sync, leave, exportJSON,
    status: () => ({ remote, lastSyncOk, lastError, pending: st.pending.length }),
    on: f => subs.push(f),
  };
})();
