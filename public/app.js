// Academia Su.Ri.So — interface (pais + direção)
const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (url, opts = {}) => {
  const r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Erro'), { status: r.status });
  return data;
};
const TZ = 'Europe/Lisbon';
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const fmtDate = (iso) => new Date(iso).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', timeZone: TZ });
const fmtDay = (iso) => new Date(iso).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
const isToday = (iso) => new Date(iso).toLocaleDateString('pt-PT', { timeZone: TZ }) === new Date().toLocaleDateString('pt-PT', { timeZone: TZ });
const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const initials = (n) => n.split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
const pct = (g) => (g.value / g.scale) * 100;
const scoreTxt = (g) => g.scale === 100 ? `${num(g.value)}%` : `${num(g.value)}/${num(g.scale)}`;
const scoreCls = (g) => pct(g) >= 70 ? 'hi' : pct(g) >= 50 ? 'mid' : 'lo';
// Janelas de confirmação/aviso dentro da app (sem alert/confirm do navegador)
function modal(html, buttons) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<div>${html}</div><div class="row" style="margin-top:16px"><span class="spacer"></span>${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${b.label}</button>`).join('')}</div>`;
    document.body.appendChild(d); d.showModal();
    d.querySelectorAll('[data-i]').forEach((b) => b.onclick = () => { d.close(); d.remove(); resolve(buttons[b.dataset.i].value); });
    d.addEventListener('cancel', () => { d.remove(); resolve(false); });
  });
}
const ask = (msg, ok = 'Confirmar') => modal(`<p style="margin:0;font-size:17px">${esc(msg)}</p>`, [{ label: 'Cancelar', cls: 'ghost', value: false }, { label: ok, cls: 'danger', value: true }]);
const info = (html) => modal(html, [{ label: 'OK', value: true }]);
const toast = (msg) => {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
};
function statusPill(st) {
  if (st?.kind === 'in' && isToday(st.at)) return `<span class="pill in">No centro desde ${fmtTime(st.at)}</span>`;
  if (st?.kind === 'out' && isToday(st.at)) return `<span class="pill out">Saiu às ${fmtTime(st.at)}</span>`;
  return `<span class="pill out">Não está no centro</span>`;
}

let me = null;
const state = { tab: {} };

// ---------- Arranque ----------
async function boot() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => e.data?.type === 'refresh' && refresh());
  }
  try { me = await api('/api/me'); } catch { me = null; }
  me ? renderShell() : renderLogin();
}
const refresh = () => me && (me.role === 'admin' ? loadAdmin() : loadParent());
setInterval(() => document.visibilityState === 'visible' && refresh(), 30000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());

// ---------- Login ----------
function renderLogin() {
  $app.innerHTML = `
  <div class="login"><div class="card">
    <img src="/icon.svg" alt="">
    <h1>Academia Su.Ri.So</h1>
    <p class="muted">Centro de estudos · Área dos pais</p>
    <form class="grid" id="f">
      <label>Email<input name="email" type="email" autocomplete="username" required></label>
      <label>Palavra-passe<input name="password" type="password" autocomplete="current-password" required></label>
      <div class="err" id="err"></div>
      <button class="btn brand">Entrar</button>
    </form>
  </div></div>`;
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try { await api('/api/login', { method: 'POST', body: fd }); me = await api('/api/me'); renderShell(); }
    catch (err) { document.getElementById('err').textContent = err.message; }
  };
}

// ---------- Estrutura ----------
function renderShell() {
  $app.innerHTML = `
  <header class="top">
    <img src="/icon.svg" alt="">
    <div class="t"><b>Academia Su.Ri.So</b><small>Olá, ${esc(me.name.split(' ')[0])}</small></div>
    ${me.role === 'admin' ? `<a class="iconbtn" href="/quiosque" title="Modo quiosque" style="display:grid;place-items:center;text-decoration:none">⌨️</a>` : ''}
    <button class="iconbtn" id="bell" title="Notificações">🔔<span class="dot hidden" id="dot"></span></button>
    <button class="iconbtn" id="menu" title="Conta">⚙️</button>
  </header>
  <main id="main"></main>
  <dialog id="dlg"></dialog>`;
  document.getElementById('bell').onclick = openNotifications;
  document.getElementById('menu').onclick = openAccount;
  refresh();
  loadBadge();
}
async function loadBadge() {
  const list = await api('/api/notifications').catch(() => []);
  document.getElementById('dot')?.classList.toggle('hidden', !list.some((n) => !n.read));
  return list;
}

// ---------- Notificações push ----------
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function b64ToU8(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function enablePush() {
  if (!pushSupported()) {
    toast(isIOS() && !isStandalone() ? 'No iPhone: Partilhar → "Adicionar ao ecrã principal" e abra a app a partir daí.' : 'Este navegador não suporta notificações.');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return toast('Permissão de notificações recusada.');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api('/api/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
  await api('/api/push/subscribe', { method: 'POST', body: sub.toJSON() });
  await api('/api/push/test', { method: 'POST' });
  toast('Notificações ativadas neste dispositivo ✅');
  refresh();
}
async function pushBanner() {
  if (pushSupported() && Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { api('/api/push/subscribe', { method: 'POST', body: sub.toJSON() }).catch(() => {}); return ''; }
  }
  const msg = isIOS() && !isStandalone()
    ? 'Para receber avisos no iPhone, toque em Partilhar → <b>Adicionar ao ecrã principal</b> e abra a app a partir do ícone.'
    : 'Ative as notificações para saber quando o seu filho entra e sai do centro e quando há novas classificações.';
  return `<div class="notice"><span style="font-size:24px">🔔</span><p>${msg}</p>${isIOS() && !isStandalone() ? '' : '<button class="btn sm brand" id="push">Ativar</button>'}</div>`;
}

async function openNotifications() {
  const list = await loadBadge();
  const d = document.createElement('div'); d.className = 'drawer';
  d.innerHTML = `<div class="panel">
    <div class="row"><h2>Notificações</h2><span class="spacer"></span><button class="btn sm ghost" id="x">Fechar</button></div>
    ${list.length ? list.map((n) => `<div class="notif ${n.read ? '' : 'unread'}"><b>${esc(n.title)}</b><div>${esc(n.body)}</div><small>${fmtDate(n.at)} · ${fmtTime(n.at)}</small></div>`).join('') : '<p class="muted">Ainda não há notificações.</p>'}
  </div>`;
  d.onclick = (e) => { if (e.target === d || e.target.id === 'x') d.remove(); };
  document.body.appendChild(d);
  await api('/api/notifications/read', { method: 'POST' });
  document.getElementById('dot')?.classList.add('hidden');
}

function openAccount() {
  const dlg = document.getElementById('dlg');
  dlg.innerHTML = `<h2>A minha conta</h2>
    <p class="muted" style="margin-top:0">${esc(me.email)}</p>
    <form class="grid" id="pw">
      <label>Palavra-passe atual<input name="current" type="password" required></label>
      <label>Nova palavra-passe<input name="next" type="password" minlength="6" required></label>
      <div class="err" id="perr"></div>
      <button class="btn">Alterar palavra-passe</button>
    </form>
    <div class="row" style="margin-top:16px">
      <button class="btn ghost" id="enpush">🔔 Notificações</button><span class="spacer"></span>
      <button class="btn danger" id="out">Terminar sessão</button>
    </div>
    <div style="text-align:right;margin-top:12px"><button class="btn sm ghost" id="close">Fechar</button></div>`;
  dlg.showModal();
  dlg.querySelector('#close').onclick = () => dlg.close();
  dlg.querySelector('#enpush').onclick = () => { dlg.close(); enablePush().catch((e) => toast(e.message)); };
  dlg.querySelector('#out').onclick = async () => { await api('/api/logout', { method: 'POST' }); location.reload(); };
  dlg.querySelector('#pw').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/api/me/password', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); dlg.close(); toast('Palavra-passe alterada'); }
    catch (err) { dlg.querySelector('#perr').textContent = err.message; }
  };
}

// ---------- Área dos pais ----------
function gradesBlock(grades) {
  if (!grades.length) return '<p class="muted">Ainda sem classificações.</p>';
  const by = {};
  grades.forEach((g) => (by[g.subject] ||= []).push(pct(g)));
  const avgs = Object.entries(by).map(([s, v]) => `<span>${esc(s)} <b>${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}%</b></span>`).join('');
  return `<div class="avg">${avgs}</div><div class="list">${grades.map((g) => `
    <div class="item">
      <div class="main"><b>${esc(g.subject)} · ${esc(g.title)}</b><small>${fmtDate(g.date)}${g.note ? ' · ' + esc(g.note) : ''}</small></div>
      <div class="score ${scoreCls(g)}">${scoreTxt(g)}</div>
      ${me.role === 'admin' ? `<button class="btn sm danger" data-delgrade="${g.id}" title="Apagar">✕</button>` : ''}
    </div>`).join('')}</div>`;
}
function attendanceBlock(att) {
  if (!att.length) return '<p class="muted">Ainda sem registos de presença.</p>';
  let lastDay = '';
  return `<div class="list">${att.map((a) => {
    const day = fmtDay(a.at); const head = day !== lastDay ? `<div class="muted" style="padding-top:12px;font-weight:700;font-size:14px">${day}</div>` : ''; lastDay = day;
    return `${head}<div class="item"><div class="ic ${a.kind === 'in' ? 'in' : ''}">${a.kind === 'in' ? '➡️' : '⬅️'}</div><div class="main"><b>${a.kind === 'in' ? 'Entrada' : 'Saída'}</b></div><div class="score" style="font-size:16px">${fmtTime(a.at)}</div></div>`;
  }).join('')}</div>`;
}
function kidCard(k) {
  const tab = state.tab[k.id] || 'grades';
  return `<section class="card" data-kid="${k.id}">
    <div class="kid-head"><div class="avatar">${esc(initials(k.name))}</div>
      <div style="flex:1;min-width:0"><h3>${esc(k.name)}</h3><small class="muted">${esc(k.school_year || '')}</small></div></div>
    <div style="margin-top:12px">${statusPill(k.status)}</div>
    <div class="tabs"><button data-tab="grades" class="${tab === 'grades' ? 'on' : ''}">Classificações</button><button data-tab="att" class="${tab === 'att' ? 'on' : ''}">Presenças</button></div>
    ${tab === 'grades' ? gradesBlock(k.grades) : attendanceBlock(k.attendance)}
  </section>`;
}
async function loadParent() {
  const main = document.getElementById('main'); if (!main) return;
  const [kids, banner] = await Promise.all([api('/api/my/children'), pushBanner()]);
  main.innerHTML = banner + (kids.length ? kids.map(kidCard).join('') : '<div class="card"><p class="muted">Ainda não há educandos associados à sua conta. Fale com a direção do centro.</p></div>');
  main.querySelector('#push')?.addEventListener('click', () => enablePush().catch((e) => toast(e.message)));
  main.querySelectorAll('[data-kid] [data-tab]').forEach((b) => b.onclick = () => { state.tab[b.closest('[data-kid]').dataset.kid] = b.dataset.tab; loadParent(); });
  loadBadge();
}

// ---------- Área da direção ----------
let students = [];
async function loadAdmin() {
  const main = document.getElementById('main'); if (!main || document.getElementById('dlg')?.open) return;
  students = await api('/api/students');
  const inNow = students.filter((s) => s.status?.kind === 'in' && isToday(s.status.at)).length;
  const today = students.filter((s) => s.status && isToday(s.status.at)).length;
  const q = state.q || '';
  const list = students.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()));
  main.innerHTML = `
    <div class="stats">
      <div class="stat"><b>${inNow}</b><small>No centro agora</small></div>
      <div class="stat"><b>${today}</b><small>Vieram hoje</small></div>
      <div class="stat"><b>${students.length}</b><small>Alunos</small></div>
    </div>
    <section class="card">
      <div class="row wrap" style="margin-bottom:12px"><h2 style="margin:0">Alunos</h2><span class="spacer"></span>
        <button class="btn sm ghost" id="ann">📣 Aviso aos pais</button>
        <button class="btn sm brand" id="add">+ Novo aluno</button></div>
      <input class="search" id="q" placeholder="Procurar aluno…" value="${esc(q)}">
      <div class="list">${list.map((s) => `
        <div class="item">
          <div class="avatar" style="width:40px;height:40px;font-size:15px">${esc(initials(s.name))}</div>
          <div class="main"><b>${esc(s.name)}</b><small>${esc(s.school_year || '')} · PIN <span class="code">${esc(s.pin)}</span></small><div style="margin-top:4px">${statusPill(s.status)}</div></div>
          <div style="display:grid;gap:6px">
            <button class="btn sm ${s.status?.kind === 'in' && isToday(s.status.at) ? 'ghost' : ''}" data-att="${s.id}">${s.status?.kind === 'in' && isToday(s.status.at) ? 'Saída' : 'Entrada'}</button>
            <button class="btn sm ghost" data-open="${s.id}">Ficha</button>
          </div>
        </div>`).join('') || '<p class="muted">Nenhum aluno.</p>'}</div>
    </section>`;
  const qi = main.querySelector('#q');
  qi.oninput = () => { state.q = qi.value; loadAdmin().then(() => { const n = document.getElementById('q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); };
  main.querySelector('#add').onclick = addStudentDialog;
  main.querySelector('#ann').onclick = announceDialog;
  main.querySelectorAll('[data-att]').forEach((b) => b.onclick = async () => {
    b.disabled = true;
    const st = students.find((s) => s.id == b.dataset.att);
    const r = await api(`/api/students/${b.dataset.att}/attendance`, { method: 'POST', body: { kind: st.status?.kind === 'in' && isToday(st.status.at) ? 'out' : 'in' } });
    toast(`${r.kind === 'in' ? 'Entrada' : 'Saída'} registada — pais notificados`); loadAdmin();
  });
  main.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => studentDialog(b.dataset.open));
}
function addStudentDialog() {
  const dlg = document.getElementById('dlg');
  dlg.innerHTML = `<h2>Novo aluno</h2>
  <form class="grid" id="f">
    <div class="two"><label>Nome do aluno<input name="name" required></label><label>Ano escolar<input name="school_year" placeholder="ex.: 6.º ano"></label></div>
    <p class="muted" style="margin:4px 0 0;font-size:14px"><b>Encarregado de educação</b> (recebe as notificações)</p>
    <label>Nome<input name="pname"></label>
    <div class="two"><label>Email<input name="pemail" type="email"></label><label>Telemóvel<input name="pphone" type="tel"></label></div>
    <div class="err" id="err"></div>
    <div class="row"><span class="spacer"></span><button type="button" class="btn ghost" id="c">Cancelar</button><button class="btn brand">Guardar</button></div>
  </form>`;
  dlg.showModal();
  dlg.querySelector('#c').onclick = () => dlg.close();
  dlg.querySelector('#f').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api('/api/students', { method: 'POST', body: { name: f.name, school_year: f.school_year, parent: f.pemail ? { name: f.pname, email: f.pemail, phone: f.pphone } : null } });
      credsDialog(f.name, r.pin, f.pemail, r.tempPassword);
    } catch (err) { dlg.querySelector('#err').textContent = err.message; }
  };
}
function credsDialog(name, pin, email, pw) {
  const dlg = document.getElementById('dlg');
  const msg = `Olá! A Academia Su.Ri.So tem agora uma app. Aceda em ${location.origin} com o email ${email} e a palavra-passe ${pw}. Ative as notificações para saber quando ${name.split(' ')[0]} chega e sai do centro e ver as classificações.`;
  dlg.innerHTML = `<h2>Aluno criado ✅</h2>
    <p><b>${esc(name)}</b> — código de entrada no quiosque: <span class="code">${esc(pin)}</span></p>
    ${pw ? `<p>Conta do encarregado criada:<br>Email: <span class="code">${esc(email)}</span><br>Palavra-passe: <span class="code">${esc(pw)}</span></p>
    <div class="row wrap"><button class="btn sm ghost" id="copy">Copiar mensagem</button><a class="btn sm ghost" style="text-decoration:none" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank">Enviar por WhatsApp</a></div>` : email ? '<p class="muted">Associado à conta existente do encarregado.</p>' : ''}
    <div style="text-align:right;margin-top:16px"><button class="btn" id="ok">Concluir</button></div>`;
  dlg.querySelector('#copy')?.addEventListener('click', () => navigator.clipboard.writeText(msg).then(() => toast('Mensagem copiada')));
  dlg.querySelector('#ok').onclick = () => { dlg.close(); loadAdmin(); };
}
function announceDialog() {
  const dlg = document.getElementById('dlg');
  dlg.innerHTML = `<h2>Aviso a todos os pais</h2>
  <form class="grid" id="f">
    <label>Título<input name="title" required placeholder="ex.: Encerramento no feriado"></label>
    <label>Mensagem<textarea name="body" rows="4" required></textarea></label>
    <div class="row"><span class="spacer"></span><button type="button" class="btn ghost" id="c">Cancelar</button><button class="btn brand">Enviar</button></div>
  </form>`;
  dlg.showModal();
  dlg.querySelector('#c').onclick = () => dlg.close();
  dlg.querySelector('#f').onsubmit = async (e) => {
    e.preventDefault();
    const r = await api('/api/announce', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
    dlg.close(); toast(`Aviso enviado a ${r.sent} encarregado(s)`);
  };
}
async function studentDialog(id) {
  const dlg = document.getElementById('dlg');
  const s = await api(`/api/students/${id}`);
  const tab = state.tab['a' + id] || 'grades';
  dlg.innerHTML = `
    <div class="kid-head"><div class="avatar">${esc(initials(s.name))}</div><div style="flex:1"><h2 style="margin:0">${esc(s.name)}</h2><small class="muted">${esc(s.school_year || '')} · PIN <span class="code">${esc(s.pin)}</span></small></div></div>
    <div style="margin-top:12px">${statusPill(s.status)}</div>
    <details style="margin-top:16px" open><summary style="font-weight:800;cursor:pointer">Lançar classificação</summary>
      <form class="grid" id="g" style="margin-top:12px">
        <div class="two"><label>Disciplina<input name="subject" list="subjects" required></label><label>Avaliação<input name="title" required placeholder="ex.: Teste 2"></label></div>
        <datalist id="subjects">${['Matemática', 'Português', 'Inglês', 'Ciências Naturais', 'Físico-Química', 'História', 'Geografia', 'Estudo do Meio', 'Francês'].map((x) => `<option value="${x}">`).join('')}</datalist>
        <div class="two"><label>Nota<input name="value" type="number" step="0.1" min="0" required></label>
          <label>Escala<select name="scale"><option value="20">0–20</option><option value="100">0–100%</option><option value="5">1–5</option></select></label></div>
        <div class="two"><label>Data<input name="date" type="date" value="${new Date().toISOString().slice(0, 10)}"></label><label>Observação<input name="note" placeholder="opcional"></label></div>
        <div class="err" id="gerr"></div>
        <button class="btn brand">Guardar e notificar pais</button>
      </form>
    </details>
    <div class="tabs"><button data-t="grades" class="${tab === 'grades' ? 'on' : ''}">Classificações</button><button data-t="att" class="${tab === 'att' ? 'on' : ''}">Presenças</button><button data-t="par" class="${tab === 'par' ? 'on' : ''}">Pais</button></div>
    <div>${tab === 'grades' ? gradesBlock(s.grades) : tab === 'att' ? attendanceBlock(s.attendance) : `
      <div class="list">${s.parents.map((p) => `<div class="item"><div class="main"><b>${esc(p.name)}</b><small>${esc(p.email)}${p.phone ? ' · ' + esc(p.phone) : ''}</small></div><button class="btn sm ghost" data-reset="${p.id}">Nova palavra-passe</button></div>`).join('') || '<p class="muted">Sem encarregados associados.</p>'}</div>
      <form class="grid" id="p" style="margin-top:12px"><b>Associar encarregado</b>
        <label>Nome<input name="name"></label>
        <div class="two"><label>Email<input name="email" type="email" required></label><label>Telemóvel<input name="phone" type="tel"></label></div>
        <button class="btn">Associar</button></form>`}</div>
    <div class="row" style="margin-top:16px"><button class="btn sm danger" id="del">Remover aluno</button><span class="spacer"></span><button class="btn" id="close">Fechar</button></div>`;
  if (!dlg.open) dlg.showModal();
  dlg.querySelector('#close').onclick = () => { dlg.close(); loadAdmin(); };
  dlg.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { state.tab['a' + id] = b.dataset.t; studentDialog(id); });
  dlg.querySelector('#g').onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/api/students/${id}/grades`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Classificação lançada — pais notificados'); state.tab['a' + id] = 'grades'; studentDialog(id); }
    catch (err) { dlg.querySelector('#gerr').textContent = err.message; }
  };
  dlg.querySelectorAll('[data-delgrade]').forEach((b) => b.onclick = async () => { if (await ask('Apagar esta classificação?', 'Apagar')) { await api(`/api/grades/${b.dataset.delgrade}`, { method: 'DELETE' }); studentDialog(id); } });
  dlg.querySelectorAll('[data-reset]').forEach((b) => b.onclick = async () => {
    const r = await api(`/api/parents/${b.dataset.reset}/reset`, { method: 'POST' });
    info(`<h2>Nova palavra-passe</h2><p>Palavra-passe temporária: <span class="code">${esc(r.tempPassword)}</span></p>`);
  });
  dlg.querySelector('#p')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api(`/api/students/${id}/parents`, { method: 'POST', body: f });
      if (r.tempPassword) await info(`<h2>Conta criada</h2><p>Email: <span class="code">${esc(f.email)}</span><br>Palavra-passe: <span class="code">${esc(r.tempPassword)}</span></p>`);
      studentDialog(id);
    } catch (err) { toast(err.message); }
  });
  dlg.querySelector('#del').onclick = async () => { if (await ask(`Remover ${s.name}?`, 'Remover')) { await api(`/api/students/${id}`, { method: 'DELETE' }); dlg.close(); loadAdmin(); } };
}

boot();
