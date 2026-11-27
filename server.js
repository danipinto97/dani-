// Academia Su.Ri.So — servidor da app (presenças, classificações e notificações para os pais)
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const webpush = require('web-push');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- Chaves VAPID (notificações push) ----------
let vapid;
if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  vapid = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
} else {
  const f = path.join(DATA_DIR, 'vapid.json');
  if (fs.existsSync(f)) vapid = JSON.parse(fs.readFileSync(f, 'utf8'));
  else { vapid = webpush.generateVAPIDKeys(); fs.writeFileSync(f, JSON.stringify(vapid, null, 2)); }
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:geral@academia-suriso.pt', vapid.publicKey, vapid.privateKey);

// ---------- Base de dados ----------
const db = new DatabaseSync(path.join(DATA_DIR, 'suriso.db'));
db.exec(`
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  phone TEXT, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','parent')));
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, school_year TEXT, pin TEXT UNIQUE NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS parent_student (
  parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, PRIMARY KEY (parent_id, student_id));
CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('in','out')), at TEXT NOT NULL, by_user INTEGER);
CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL, title TEXT NOT NULL, value REAL NOT NULL, scale REAL NOT NULL DEFAULT 20,
  note TEXT, date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, keys TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT NOT NULL, kind TEXT, at TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0);
`);

const hash = (pw) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
};
const verify = (pw, stored) => {
  const [salt, h] = stored.split(':');
  const a = Buffer.from(h, 'hex'), b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const now = () => new Date().toISOString();
const newPin = () => {
  for (;;) {
    const pin = String(crypto.randomInt(1000, 10000));
    if (!db.prepare('SELECT 1 FROM students WHERE pin=?').get(pin)) return pin;
  }
};

// Dados de demonstração na primeira execução
if (!db.prepare('SELECT COUNT(*) c FROM users').get().c) {
  const adminPw = process.env.ADMIN_PASSWORD || 'admin123';
  db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?, 'admin')")
    .run('Direção Su.Ri.So', process.env.ADMIN_EMAIL || 'admin@suriso.pt', hash(adminPw));
  if (!process.env.NO_DEMO) {
    const p = db.prepare("INSERT INTO users (name,email,phone,password_hash,role) VALUES (?,?,?,?, 'parent')")
      .run('Ana Silva', 'pais@exemplo.pt', '912345678', hash('pais123')).lastInsertRowid;
    const s1 = db.prepare('INSERT INTO students (name,school_year,pin) VALUES (?,?,?)').run('Tomás Silva', '7.º ano', '1234').lastInsertRowid;
    const s2 = db.prepare('INSERT INTO students (name,school_year,pin) VALUES (?,?,?)').run('Beatriz Silva', '4.º ano', '5678').lastInsertRowid;
    db.prepare('INSERT INTO parent_student VALUES (?,?)').run(p, s1);
    db.prepare('INSERT INTO parent_student VALUES (?,?)').run(p, s2);
    const g = db.prepare('INSERT INTO grades (student_id,subject,title,value,scale,note,date) VALUES (?,?,?,?,?,?,?)');
    const d = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    g.run(s1, 'Matemática', 'Teste — Equações', 16.5, 20, 'Excelente evolução!', d(3));
    g.run(s1, 'Português', 'Ficha de gramática', 13, 20, null, d(8));
    g.run(s1, 'Inglês', 'Teste oral', 85, 100, 'Muito boa pronúncia', d(12));
    g.run(s2, 'Estudo do Meio', 'Ficha formativa', 92, 100, null, d(5));
    g.run(s2, 'Matemática', 'Tabuada', 78, 100, 'Treinar a tabuada do 7', d(9));
  }
}

// ---------- Notificações ----------
async function notifyUser(userId, title, body, kind) {
  db.prepare('INSERT INTO notifications (user_id,title,body,kind,at) VALUES (?,?,?,?,?)').run(userId, title, body, kind, now());
  const subs = db.prepare('SELECT * FROM push_subs WHERE user_id=?').all(userId);
  const payload = JSON.stringify({ title, body, kind, url: '/' });
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: JSON.parse(s.keys) }, payload);
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) db.prepare('DELETE FROM push_subs WHERE endpoint=?').run(s.endpoint);
      else console.error('Falha no push:', e.statusCode || e.message);
    }
  }));
}
async function notifyParents(studentId, title, body, kind) {
  const parents = db.prepare('SELECT parent_id FROM parent_student WHERE student_id=?').all(studentId);
  await Promise.all(parents.map((p) => notifyUser(p.parent_id, title, body, kind)));
}
const hhmm = (iso) => new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: process.env.TZ || 'Europe/Lisbon' });

function lastAttendance(studentId) {
  return db.prepare('SELECT kind, at FROM attendance WHERE student_id=? ORDER BY at DESC, id DESC LIMIT 1').get(studentId) || null;
}
async function registerAttendance(student, kind, byUser) {
  const at = now();
  db.prepare('INSERT INTO attendance (student_id,kind,at,by_user) VALUES (?,?,?,?)').run(student.id, kind, at, byUser ?? null);
  const first = student.name.split(' ')[0];
  if (kind === 'in') await notifyParents(student.id, `✅ ${first} chegou ao centro`, `${student.name} deu entrada na Academia Su.Ri.So às ${hhmm(at)}.`, 'in');
  else await notifyParents(student.id, `👋 ${first} saiu do centro`, `${student.name} saiu da Academia Su.Ri.So às ${hhmm(at)}.`, 'out');
  return { kind, at };
}

// ---------- App ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function auth(req, res, next) {
  const m = /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie || '');
  const user = m && db.prepare('SELECT u.id,u.name,u.email,u.phone,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?').get(m[1]);
  if (!user) return res.status(401).json({ error: 'Sessão inválida' });
  req.user = user; req.token = m[1]; next();
}
const admin = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Sem permissão' });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').trim().toLowerCase());
  if (!u || !verify(String(password || ''), u.password_hash)) return res.status(401).json({ error: 'Email ou palavra-passe incorretos' });
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(token, u.id, now());
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 180}${secure}`);
  res.json({ id: u.id, name: u.name, role: u.role });
});
app.post('/api/logout', auth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(req.token);
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
  res.json({ ok: true });
});
app.get('/api/me', auth, (req, res) => res.json(req.user));
app.post('/api/me/password', auth, (req, res) => {
  const { current, next: nw } = req.body || {};
  const u = db.prepare('SELECT password_hash FROM users WHERE id=?').get(req.user.id);
  if (!verify(String(current || ''), u.password_hash)) return res.status(400).json({ error: 'Palavra-passe atual incorreta' });
  if (String(nw || '').length < 6) return res.status(400).json({ error: 'Mínimo 6 caracteres' });
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hash(nw), req.user.id);
  res.json({ ok: true });
});

// Push
app.get('/api/push/key', (req, res) => res.json({ key: vapid.publicKey }));
app.post('/api/push/subscribe', auth, (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint || !keys) return res.status(400).json({ error: 'Subscrição inválida' });
  db.prepare('INSERT OR REPLACE INTO push_subs VALUES (?,?,?)').run(endpoint, req.user.id, JSON.stringify(keys));
  res.json({ ok: true });
});
app.post('/api/push/test', auth, wrap(async (req, res) => {
  await notifyUser(req.user.id, '🔔 Notificações ativas', 'Vai passar a receber avisos da Academia Su.Ri.So.', 'test');
  res.json({ ok: true });
}));

// Notificações (histórico)
app.get('/api/notifications', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY at DESC LIMIT 50').all(req.user.id));
});
app.post('/api/notifications/read', auth, (req, res) => {
  db.prepare('UPDATE notifications SET read=1 WHERE user_id=?').run(req.user.id);
  res.json({ ok: true });
});

// ----- Área dos pais -----
function studentView(s, full) {
  const out = { ...s, status: lastAttendance(s.id) };
  if (full) {
    out.grades = db.prepare('SELECT * FROM grades WHERE student_id=? ORDER BY date DESC, id DESC').all(s.id);
    out.attendance = db.prepare('SELECT kind, at FROM attendance WHERE student_id=? ORDER BY at DESC LIMIT 60').all(s.id);
  }
  return out;
}
app.get('/api/my/children', auth, (req, res) => {
  const kids = db.prepare('SELECT s.id,s.name,s.school_year FROM students s JOIN parent_student ps ON ps.student_id=s.id WHERE ps.parent_id=? ORDER BY s.name').all(req.user.id);
  res.json(kids.map((k) => studentView(k, true)));
});

// ----- Área da direção -----
app.get('/api/students', auth, admin, (req, res) => {
  const list = db.prepare('SELECT * FROM students WHERE active=1 ORDER BY name').all();
  res.json(list.map((s) => ({
    ...studentView(s, false),
    parents: db.prepare('SELECT u.id,u.name,u.email,u.phone FROM users u JOIN parent_student ps ON ps.parent_id=u.id WHERE ps.student_id=?').all(s.id),
  })));
});
app.get('/api/students/:id', auth, admin, (req, res) => {
  const s = db.prepare('SELECT * FROM students WHERE id=?').get(req.params.id);
  if (!s) return res.status(404).json({ error: 'Aluno não encontrado' });
  res.json({ ...studentView(s, true), parents: db.prepare('SELECT u.id,u.name,u.email,u.phone FROM users u JOIN parent_student ps ON ps.parent_id=u.id WHERE ps.student_id=?').all(s.id) });
});
app.post('/api/students', auth, admin, (req, res) => {
  const { name, school_year, parent } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Nome obrigatório' });
  let tempPassword = null, parentId = null;
  if (parent?.email) {
    const email = parent.email.trim().toLowerCase();
    const existing = db.prepare('SELECT id, role FROM users WHERE email=?').get(email);
    if (existing && existing.role !== 'parent') return res.status(400).json({ error: 'Esse email pertence à direção' });
    if (existing) parentId = existing.id;
    else {
      tempPassword = crypto.randomBytes(4).toString('hex');
      parentId = db.prepare("INSERT INTO users (name,email,phone,password_hash,role) VALUES (?,?,?,?, 'parent')")
        .run(parent.name || email, email, parent.phone || null, hash(tempPassword)).lastInsertRowid;
    }
  }
  const pin = newPin();
  const id = db.prepare('INSERT INTO students (name,school_year,pin) VALUES (?,?,?)').run(name.trim(), school_year || null, pin).lastInsertRowid;
  if (parentId) db.prepare('INSERT OR IGNORE INTO parent_student VALUES (?,?)').run(parentId, id);
  res.json({ id, pin, tempPassword });
});
app.post('/api/students/:id/parents', auth, admin, (req, res) => {
  const { name, email: e, phone } = req.body || {};
  const email = String(e || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ error: 'Email obrigatório' });
  let u = db.prepare('SELECT id, role FROM users WHERE email=?').get(email), tempPassword = null;
  if (u && u.role !== 'parent') return res.status(400).json({ error: 'Esse email pertence à direção' });
  if (!u) {
    tempPassword = crypto.randomBytes(4).toString('hex');
    u = { id: db.prepare("INSERT INTO users (name,email,phone,password_hash,role) VALUES (?,?,?,?, 'parent')").run(name || email, email, phone || null, hash(tempPassword)).lastInsertRowid };
  }
  db.prepare('INSERT OR IGNORE INTO parent_student VALUES (?,?)').run(u.id, req.params.id);
  res.json({ ok: true, tempPassword });
});
app.post('/api/parents/:id/reset', auth, admin, (req, res) => {
  const tempPassword = crypto.randomBytes(4).toString('hex');
  const r = db.prepare("UPDATE users SET password_hash=? WHERE id=? AND role='parent'").run(hash(tempPassword), req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Encarregado não encontrado' });
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.params.id);
  res.json({ tempPassword });
});
app.delete('/api/students/:id', auth, admin, (req, res) => {
  db.prepare('UPDATE students SET active=0 WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});
app.post('/api/students/:id/attendance', auth, admin, wrap(async (req, res) => {
  const s = db.prepare('SELECT * FROM students WHERE id=? AND active=1').get(req.params.id);
  if (!s) return res.status(404).json({ error: 'Aluno não encontrado' });
  const last = lastAttendance(s.id);
  const kind = req.body?.kind || (last?.kind === 'in' ? 'out' : 'in');
  res.json(await registerAttendance(s, kind, req.user.id));
}));
app.post('/api/students/:id/grades', auth, admin, wrap(async (req, res) => {
  const s = db.prepare('SELECT * FROM students WHERE id=?').get(req.params.id);
  if (!s) return res.status(404).json({ error: 'Aluno não encontrado' });
  const { subject, title, value, scale = 20, note, date } = req.body || {};
  const v = Number(value), sc = Number(scale);
  if (!subject || !title || !Number.isFinite(v) || !(sc > 0) || v < 0 || v > sc) return res.status(400).json({ error: 'Dados da classificação inválidos' });
  const id = db.prepare('INSERT INTO grades (student_id,subject,title,value,scale,note,date) VALUES (?,?,?,?,?,?,?)')
    .run(s.id, subject, title, v, sc, note || null, date || now().slice(0, 10)).lastInsertRowid;
  const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
  const scaleTxt = sc === 100 ? '%' : `/${fmt(sc)}`;
  await notifyParents(s.id, `📝 Nova classificação — ${s.name.split(' ')[0]}`, `${subject} · ${title}: ${fmt(v)}${scaleTxt}${note ? ` — ${note}` : ''}`, 'grade');
  res.json({ id });
}));
app.delete('/api/grades/:id', auth, admin, (req, res) => {
  db.prepare('DELETE FROM grades WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});
app.post('/api/announce', auth, admin, wrap(async (req, res) => {
  const { title, body } = req.body || {};
  if (!title || !body) return res.status(400).json({ error: 'Título e mensagem obrigatórios' });
  const parents = db.prepare("SELECT id FROM users WHERE role='parent'").all();
  await Promise.all(parents.map((p) => notifyUser(p.id, `📣 ${title}`, body, 'announce')));
  res.json({ sent: parents.length });
}));

// Quiosque (tablet à entrada): o aluno marca o seu PIN
app.post('/api/kiosk/checkin', auth, admin, wrap(async (req, res) => {
  const s = db.prepare('SELECT * FROM students WHERE pin=? AND active=1').get(String(req.body?.pin || ''));
  if (!s) return res.status(404).json({ error: 'Código não reconhecido' });
  const last = lastAttendance(s.id);
  const r = await registerAttendance(s, last?.kind === 'in' ? 'out' : 'in', req.user.id);
  res.json({ name: s.name, ...r });
}));

app.get(['/quiosque', '/kiosk'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'kiosk.html')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Erro interno' }); });

app.listen(PORT, () => console.log(`Academia Su.Ri.So a correr em http://localhost:${PORT}`));
