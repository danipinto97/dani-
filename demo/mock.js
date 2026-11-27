// Demonstração: simula o servidor dentro do navegador (sem notificações push reais)
(() => {
  const KEY = 'suriso-demo-v1';
  const iso = () => new Date().toISOString();
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const at = (n, h, m) => { const d = new Date(Date.now() - n * 864e5); d.setHours(h, m, 0, 0); return d.toISOString(); };
  function seed() {
    const att = [];
    let id = 1;
    for (let n = 6; n >= 1; n--) {
      if ([0, 6].includes(new Date(Date.now() - n * 864e5).getDay())) continue;
      att.push({ id: id++, student_id: 1, kind: 'in', at: at(n, 14, 5 + n) }, { id: id++, student_id: 1, kind: 'out', at: at(n, 18, 20 + n) });
      att.push({ id: id++, student_id: 2, kind: 'in', at: at(n, 15, 30) }, { id: id++, student_id: 2, kind: 'out', at: at(n, 17, 45) });
      att.push({ id: id++, student_id: 3, kind: 'in', at: at(n, 14, 40) }, { id: id++, student_id: 3, kind: 'out', at: at(n, 18, 0) });
    }
    return {
      seq: 100, current: 2,
      users: [
        { id: 1, name: 'Direção Su.Ri.So', email: 'admin@suriso.pt', pw: 'admin123', role: 'admin' },
        { id: 2, name: 'Ana Silva', email: 'pais@exemplo.pt', phone: '912345678', pw: 'pais123', role: 'parent' },
        { id: 3, name: 'Rui Costa', email: 'rui.costa@exemplo.pt', phone: '934567890', pw: 'pais123', role: 'parent' },
      ],
      students: [
        { id: 1, name: 'Tomás Silva', school_year: '7.º ano', pin: '1234', active: 1 },
        { id: 2, name: 'Beatriz Silva', school_year: '4.º ano', pin: '5678', active: 1 },
        { id: 3, name: 'Inês Costa', school_year: '9.º ano', pin: '2468', active: 1 },
      ],
      links: [[2, 1], [2, 2], [3, 3]],
      attendance: att,
      grades: [
        { id: 1, student_id: 1, subject: 'Matemática', title: 'Teste — Equações', value: 16.5, scale: 20, note: 'Excelente evolução!', date: day(3) },
        { id: 2, student_id: 1, subject: 'Português', title: 'Ficha de gramática', value: 13, scale: 20, note: null, date: day(8) },
        { id: 3, student_id: 1, subject: 'Inglês', title: 'Teste oral', value: 85, scale: 100, note: 'Muito boa pronúncia', date: day(12) },
        { id: 4, student_id: 2, subject: 'Estudo do Meio', title: 'Ficha formativa', value: 92, scale: 100, note: null, date: day(5) },
        { id: 5, student_id: 2, subject: 'Matemática', title: 'Tabuada', value: 78, scale: 100, note: 'Treinar a tabuada do 7', date: day(9) },
        { id: 6, student_id: 3, subject: 'Físico-Química', title: 'Teste 1', value: 14.2, scale: 20, note: null, date: day(4) },
        { id: 7, student_id: 3, subject: 'Matemática', title: 'Preparação exame', value: 11, scale: 20, note: 'Rever funções', date: day(10) },
      ],
      notifications: [
        { id: 1, user_id: 2, title: '📣 Bem-vindos à nova app!', body: 'A partir de agora recebe aqui as entradas, saídas e classificações.', kind: 'announce', at: at(2, 10, 0), read: 0 },
      ],
    };
  }
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!db) db = seed();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
  const nid = () => ++db.seq;
  const tz = { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' };
  const hhmm = (s) => new Date(s).toLocaleTimeString('pt-PT', tz);
  const pin = () => { for (;;) { const p = String(1000 + Math.floor(Math.random() * 9000)); if (!db.students.some((s) => s.pin === p)) return p; } };
  const pw = () => Math.random().toString(16).slice(2, 10);
  const last = (sid) => db.attendance.filter((a) => a.student_id === sid).sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id)[0] || null;
  const parentsOf = (sid) => db.links.filter((l) => l[1] === sid).map((l) => db.users.find((u) => u.id === l[0])).filter(Boolean)
    .map(({ id, name, email, phone }) => ({ id, name, email, phone }));
  const view = (s, full) => {
    const o = { ...s, status: last(s.id) && { kind: last(s.id).kind, at: last(s.id).at } };
    if (full) {
      o.grades = db.grades.filter((g) => g.student_id === s.id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
      o.attendance = db.attendance.filter((a) => a.student_id === s.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map(({ kind, at }) => ({ kind, at }));
    }
    return o;
  };
  function notify(userId, title, body, kind) {
    db.notifications.push({ id: nid(), user_id: userId, title, body, kind, at: iso(), read: 0 });
    const u = db.users.find((x) => x.id === userId);
    window.dispatchEvent(new CustomEvent('demo-push', { detail: { to: u?.name, title, body } }));
  }
  const notifyParents = (sid, t, b, k) => db.links.filter((l) => l[1] === sid).forEach((l) => notify(l[0], t, b, k));
  function attend(s, kind) {
    const a = { id: nid(), student_id: s.id, kind, at: iso() };
    db.attendance.push(a);
    const f = s.name.split(' ')[0];
    if (kind === 'in') notifyParents(s.id, `✅ ${f} chegou ao centro`, `${s.name} deu entrada na Academia Su.Ri.So às ${hhmm(a.at)}.`, 'in');
    else notifyParents(s.id, `👋 ${f} saiu do centro`, `${s.name} saiu da Academia Su.Ri.So às ${hhmm(a.at)}.`, 'out');
    return { kind, at: a.at };
  }
  function linkParent(sid, p) {
    const email = String(p.email || '').trim().toLowerCase();
    let u = db.users.find((x) => x.email === email), tempPassword = null;
    if (u && u.role !== 'parent') throw [400, 'Esse email pertence à direção'];
    if (!u) { tempPassword = pw(); u = { id: nid(), name: p.name || email, email, phone: p.phone || null, pw: tempPassword, role: 'parent' }; db.users.push(u); }
    if (!db.links.some((l) => l[0] === u.id && l[1] === sid)) db.links.push([u.id, sid]);
    return tempPassword;
  }
  const me = () => { const u = db.users.find((x) => x.id === db.current); if (!u) throw [401, 'Sessão inválida']; return u; };
  const admin = () => { const u = me(); if (u.role !== 'admin') throw [403, 'Sem permissão']; return u; };
  const student = (id) => { const s = db.students.find((x) => x.id === +id); if (!s) throw [404, 'Aluno não encontrado']; return s; };

  const routes = [
    ['POST', /^\/api\/login$/, (b) => {
      const u = db.users.find((x) => x.email === String(b.email || '').trim().toLowerCase());
      if (!u || u.pw !== b.password) throw [401, 'Email ou palavra-passe incorretos'];
      db.current = u.id; return { id: u.id, name: u.name, role: u.role };
    }],
    ['POST', /^\/api\/logout$/, () => { db.current = null; return { ok: true }; }],
    ['GET', /^\/api\/me$/, () => { const { id, name, email, phone, role } = me(); return { id, name, email, phone, role }; }],
    ['POST', /^\/api\/me\/password$/, (b) => {
      const u = me(); if (u.pw !== b.current) throw [400, 'Palavra-passe atual incorreta'];
      if (String(b.next || '').length < 6) throw [400, 'Mínimo 6 caracteres']; u.pw = b.next; return { ok: true };
    }],
    ['GET', /^\/api\/notifications$/, () => { const u = me(); return db.notifications.filter((n) => n.user_id === u.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50); }],
    ['POST', /^\/api\/notifications\/read$/, () => { const u = me(); db.notifications.forEach((n) => { if (n.user_id === u.id) n.read = 1; }); return { ok: true }; }],
    ['GET', /^\/api\/my\/children$/, () => {
      const u = me(); return db.links.filter((l) => l[0] === u.id).map((l) => db.students.find((s) => s.id === l[1] && s.active))
        .filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map((s) => view(s, true));
    }],
    ['GET', /^\/api\/students$/, () => { admin(); return db.students.filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ ...view(s), parents: parentsOf(s.id) })); }],
    ['GET', /^\/api\/students\/(\d+)$/, (b, m) => { admin(); const s = student(m[1]); return { ...view(s, true), parents: parentsOf(s.id) }; }],
    ['POST', /^\/api\/students$/, (b) => {
      admin(); if (!b.name) throw [400, 'Nome obrigatório'];
      const s = { id: nid(), name: b.name.trim(), school_year: b.school_year || null, pin: pin(), active: 1 };
      db.students.push(s);
      const tempPassword = b.parent?.email ? linkParent(s.id, b.parent) : null;
      return { id: s.id, pin: s.pin, tempPassword };
    }],
    ['POST', /^\/api\/students\/(\d+)\/parents$/, (b, m) => { admin(); if (!b.email) throw [400, 'Email obrigatório']; return { ok: true, tempPassword: linkParent(+m[1], b) }; }],
    ['POST', /^\/api\/parents\/(\d+)\/reset$/, (b, m) => { admin(); const u = db.users.find((x) => x.id === +m[1] && x.role === 'parent'); if (!u) throw [404, 'Não encontrado']; u.pw = pw(); return { tempPassword: u.pw }; }],
    ['DELETE', /^\/api\/students\/(\d+)$/, (b, m) => { admin(); student(m[1]).active = 0; return { ok: true }; }],
    ['POST', /^\/api\/students\/(\d+)\/attendance$/, (b, m) => { admin(); const s = student(m[1]); return attend(s, b.kind || (last(s.id)?.kind === 'in' ? 'out' : 'in')); }],
    ['POST', /^\/api\/students\/(\d+)\/grades$/, (b, m) => {
      admin(); const s = student(m[1]); const v = Number(b.value), sc = Number(b.scale || 20);
      if (!b.subject || !b.title || !Number.isFinite(v) || !(sc > 0) || v < 0 || v > sc) throw [400, 'Dados da classificação inválidos'];
      const g = { id: nid(), student_id: s.id, subject: b.subject, title: b.title, value: v, scale: sc, note: b.note || null, date: b.date || iso().slice(0, 10) };
      db.grades.push(g);
      const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
      notifyParents(s.id, `📝 Nova classificação — ${s.name.split(' ')[0]}`, `${g.subject} · ${g.title}: ${fmt(v)}${sc === 100 ? '%' : '/' + fmt(sc)}${g.note ? ' — ' + g.note : ''}`, 'grade');
      return { id: g.id };
    }],
    ['DELETE', /^\/api\/grades\/(\d+)$/, (b, m) => { admin(); db.grades = db.grades.filter((g) => g.id !== +m[1]); return { ok: true }; }],
    ['POST', /^\/api\/announce$/, (b) => {
      admin(); if (!b.title || !b.body) throw [400, 'Título e mensagem obrigatórios'];
      const ps = db.users.filter((u) => u.role === 'parent'); ps.forEach((p) => notify(p.id, `📣 ${b.title}`, b.body, 'announce')); return { sent: ps.length };
    }],
    ['POST', /^\/api\/kiosk\/checkin$/, (b) => {
      const s = db.students.find((x) => x.pin === String(b.pin || '') && x.active);
      if (!s) throw [404, 'Código não reconhecido'];
      return { name: s.name, ...attend(s, last(s.id)?.kind === 'in' ? 'out' : 'in') };
    }],
  ];
  const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (!u.startsWith('/api/')) return realFetch(url, opts);
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : {};
    for (const [m, re, fn] of routes) {
      const match = method === m && re.exec(u);
      if (!match) continue;
      try { const r = fn(body, match); save(); return json(200, r); }
      catch (e) { if (Array.isArray(e)) return json(e[0], { error: e[1] }); console.error(e); return json(500, { error: 'Erro interno' }); }
    }
    return json(404, { error: 'Não encontrado' });
  };
  window.demo = {
    loginAs(role) { db.current = role === 'admin' ? 1 : 2; save(); },
    reset() { db = seed(); save(); },
  };
})();
