const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { db } = require('./db');
const { sendVerificationCode } = require('./sms');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '2mb' }));

// 允许 file:// 或跨源访问（演示环境放开 CORS）
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---- 工具函数 ----
const json = value => (value == null ? null : JSON.parse(value));
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const date = () => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium' }).format(new Date());
const isoDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

function getUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7);
  const row = db.prepare(
    'SELECT u.*, s.expires_at AS session_expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'
  ).get(token);
  if (!row) return null;
  if (row.session_expires_at && Date.now() > row.session_expires_at) return null;
  return row;
}

function requireUser(req, res) {
  const user = getUser(req);
  if (!user) {
    res.status(401).json({ error: '未登录或登录已过期' });
    return null;
  }
  return user;
}

function catShape(row, userId) {
  const out = {
    id: row.id, name: row.name, age: row.age, sex: row.sex, area: row.area,
    traits: row.traits, health: row.health, story: row.story, needs: row.needs, status: row.status,
  };
  if (row.image) out.image = row.image;
  if (row.photo) out.photo = row.photo;
  if (row.alt) out.alt = row.alt;
  if (row.attachment) out.attachment = json(row.attachment);
  if (userId) out.owned = row.user_id === userId;
  return out;
}

function postShape(row, userId) {
  const comments = db.prepare('SELECT id, author, body, date FROM comments WHERE post_id = ? ORDER BY date').all(row.id);
  const likes = db.prepare('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?').get(row.id).n;
  const liked = userId ? !!db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?').get(row.id, userId) : false;
  const out = {
    id: row.id, title: row.title, author: row.author, topic: row.topic, date: row.date,
    body: row.body, likes, liked, comments,
  };
  if (row.summary) out.summary = row.summary;
  if (row.photo) out.photo = row.photo;
  if (row.image) out.image = row.image;
  if (row.alt) out.alt = row.alt;
  if (row.attachment) out.attachment = json(row.attachment);
  if (userId) out.owned = row.user_id === userId;
  return out;
}

function userState(userId) {
  const user = db.prepare('SELECT id, phone, name FROM users WHERE id = ?').get(userId);
  const favorites = db.prepare('SELECT cat_id FROM favorites WHERE user_id = ?').all(userId).map(r => r.cat_id);
  const applications = db.prepare('SELECT * FROM applications WHERE user_id = ? ORDER BY date DESC').all(userId).map(r => ({
    item: r.cat_id, cat: r.cat_name, name: r.name, contact: r.contact,
    city: r.city, household: r.household, plan: r.plan, date: r.date, status: r.status || '待处理',
  }));
  const bookings = db.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY date DESC').all(userId).map(r => ({
    id: r.id, item: r.event_id, title: r.title, name: r.name, age: r.age,
    contact: r.contact, slot: r.slot, note: r.note, date: r.date,
  }));
  const supports = db.prepare('SELECT * FROM supports WHERE user_id = ? ORDER BY date DESC').all(userId).map(r => ({
    id: r.id, item: r.care_cat_id, cat: r.cat, purpose: r.purpose, amount: r.amount, date: r.date,
  }));
  const msgRows = db.prepare('SELECT * FROM messages WHERE user_id = ? ORDER BY date').all(userId);
  const messages = {};
  for (const m of msgRows) {
    (messages[m.item] ||= []).push(
      m.item === 'platform'
        ? { name: m.name, contact: m.contact, body: m.body, date: m.date }
        : { body: m.body, date: m.date }
    );
  }
  const guide = db.prepare('SELECT item FROM guide WHERE user_id = ?').all(userId).map(r => r.item);
  const pets = db.prepare('SELECT id, name, birthday, note FROM pets WHERE user_id = ?').all(userId);
  const petLogs = db.prepare(
    'SELECT id, pet_id, kind, log_date, weight, note FROM pet_logs WHERE pet_id IN (SELECT id FROM pets WHERE user_id = ?)'
  ).all(userId).map(r => ({ id: r.id, pet: r.pet_id, kind: r.kind, when: r.log_date, weight: r.weight || '', note: r.note }));
  const reminders = db.prepare(
    'SELECT id, pet_id, title, due, done FROM reminders WHERE pet_id IN (SELECT id FROM pets WHERE user_id = ?)'
  ).all(userId).map(r => ({ id: r.id, pet: r.pet_id, title: r.title, when: r.due, done: !!r.done }));
  const reports = db.prepare('SELECT * FROM reports WHERE user_id = ? ORDER BY report_date DESC').all(userId).map(r => ({
    id: r.id, when: r.report_date, area: r.area, status: r.status, body: r.body, attachment: json(r.attachment),
  }));
  return {
    id: user.id, profile: user.name || '',
    favorites, applications, bookings, supports, messages, guide, pets, petLogs, reminders, reports,
  };
}

// ---- 认证 ----
const PHONE_RE = /^1[3-9]\d{9}$/;
const CODE_TTL_MS = Number(process.env.CODE_TTL_MS || 5 * 60 * 1000);        // 验证码有效期
const RESEND_MS = Number(process.env.RESEND_MS || 60 * 1000);                // 重发间隔
const MAX_ATTEMPTS = Number(process.env.MAX_ATTEMPTS || 5);                  // 最多校验次数
const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS || 7 * 24 * 3600 * 1000);      // 普通登录会话
const REMEMBER_TTL_MS = Number(process.env.REMEMBER_TTL_MS || 30 * 24 * 3600 * 1000);  // 「保持登录」会话
const SEND_CODE_IP_LIMIT = Number(process.env.SEND_CODE_IP_LIMIT || 10);     // 每 IP 每小时发码上限

// 发码 IP 级限流（内存滑动窗口）
const sendCodeLog = new Map();
function sendCodeRateLimited(ip) {
  const now = Date.now();
  const list = (sendCodeLog.get(ip) || []).filter(t => now - t < 3600 * 1000);
  if (list.length >= SEND_CODE_IP_LIMIT) { sendCodeLog.set(ip, list); return true; }
  list.push(now);
  sendCodeLog.set(ip, list);
  return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, list] of sendCodeLog) {
    const kept = list.filter(t => now - t < 3600 * 1000);
    if (kept.length) sendCodeLog.set(ip, kept);
    else sendCodeLog.delete(ip);
  }
}, 3600 * 1000).unref();

// 发送验证码（开发模式：打印到后端控制台）
app.post('/api/auth/send-code', (req, res) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  if (sendCodeRateLimited(ip)) return res.status(429).json({ error: '发送次数过多，请稍后再试' });
  const phone = String(req.body?.phone || '').replace(/\D/g, '');
  if (!PHONE_RE.test(phone)) return res.status(400).json({ error: '请输入正确的手机号' });
  const nowMs = Date.now();
  const existing = db.prepare('SELECT * FROM verification_codes WHERE phone = ?').get(phone);
  if (existing && nowMs - existing.created_at < RESEND_MS) {
    const wait = Math.ceil((RESEND_MS - (nowMs - existing.created_at)) / 1000);
    return res.status(429).json({ error: '发送太频繁，请 ' + wait + ' 秒后再试' });
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  db.prepare(
    'INSERT INTO verification_codes (phone, code, expires_at, attempts, created_at) VALUES (?,?,?,0,?) ON CONFLICT(phone) DO UPDATE SET code=excluded.code, expires_at=excluded.expires_at, attempts=0, created_at=excluded.created_at'
  ).run(phone, code, nowMs + CODE_TTL_MS, nowMs);
  sendVerificationCode(phone, code).catch(err => console.error('验证码发送失败：', err));
  res.json({ ok: true, devCode: code });
});

app.post('/api/auth/login', (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '');
  const code = String(req.body?.code || '').trim();
  if (!PHONE_RE.test(phone)) return res.status(400).json({ error: '请输入正确的手机号' });
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: '请输入 6 位验证码' });

  const record = db.prepare('SELECT * FROM verification_codes WHERE phone = ?').get(phone);
  if (!record) return res.status(400).json({ error: '请先获取验证码' });
  if (Date.now() > record.expires_at) return res.status(400).json({ error: '验证码已过期，请重新获取' });
  if (record.attempts >= MAX_ATTEMPTS) return res.status(400).json({ error: '尝试次数过多，请重新获取验证码' });
  if (record.code !== code) {
    db.prepare('UPDATE verification_codes SET attempts = attempts + 1 WHERE phone = ?').run(phone);
    return res.status(400).json({ error: '验证码不正确' });
  }

  db.prepare('DELETE FROM verification_codes WHERE phone = ?').run(phone);

  let user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user) {
    user = { id: id(), phone, name: '', created_at: now() };
    db.prepare('INSERT INTO users (id, phone, name, created_at) VALUES (?,?,?,?)').run(user.id, user.phone, user.name, user.created_at);
  }
  const token = crypto.randomBytes(24).toString('hex');
  const ttl = req.body?.remember ? REMEMBER_TTL_MS : SESSION_TTL_MS;
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?,?,?,?)').run(token, user.id, now(), Date.now() + ttl);
  res.json({ token, profile: user.name || '' });
});

app.post('/api/auth/logout', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const token = (req.headers.authorization || '').slice(7);
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.json({ ok: true });
});

// ---- 公开内容 ----
app.get('/api/cats', (req, res) => {
  const user = getUser(req);
  res.json(db.prepare('SELECT * FROM cats ORDER BY rowid').all().map(r => catShape(r, user?.id)));
});

app.get('/api/care-cats', (req, res) => {
  res.json(db.prepare('SELECT * FROM care_cats ORDER BY rowid').all().map(r => ({
    id: r.id, name: r.name, code: r.code, age: r.age, story: r.story, health: r.health,
    ...(r.image ? { image: r.image } : {}),
    ...(r.photo ? { photo: r.photo } : {}),
    ...(r.alt ? { alt: r.alt } : {}),
    notes: json(r.notes) || [],
  })));
});

app.get('/api/events', (req, res) => {
  res.json(db.prepare('SELECT * FROM events ORDER BY rowid').all().map(r => ({
    id: r.id, title: r.title, type: r.type, date: r.date, time: r.time, place: r.place,
    seats: r.seats, about: r.about, needs: r.needs, slots: json(r.slots) || [],
  })));
});

app.get('/api/posts', (req, res) => {
  const user = getUser(req);
  res.json(db.prepare('SELECT * FROM posts ORDER BY rowid').all().map(r => postShape(r, user?.id)));
});

// ---- 个人中心 ----
app.get('/api/me/state', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  res.json(userState(user.id));
});

app.patch('/api/me/profile', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const name = String(req.body?.name || '').trim().slice(0, 24);
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, user.id);
  res.json({ profile: name });
});

// ---- 收藏（切换） ----
app.post('/api/favorites/:catId', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const catId = req.params.catId;
  if (!db.prepare('SELECT 1 FROM cats WHERE id = ?').get(catId)) return res.status(404).json({ error: '猫咪不存在' });
  const exists = db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND cat_id = ?').get(user.id, catId);
  if (exists) db.prepare('DELETE FROM favorites WHERE user_id = ? AND cat_id = ?').run(user.id, catId);
  else db.prepare('INSERT INTO favorites (user_id, cat_id) VALUES (?,?)').run(user.id, catId);
  res.json({ favorites: db.prepare('SELECT cat_id FROM favorites WHERE user_id = ?').all(user.id).map(r => r.cat_id) });
});

// ---- 领养申请 ----
app.post('/api/applications', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { item, name, contact, city, household, plan } = req.body || {};
  const cat = db.prepare('SELECT * FROM cats WHERE id = ?').get(item);
  if (!cat) return res.status(404).json({ error: '猫咪不存在' });
  if (db.prepare('SELECT 1 FROM applications WHERE user_id = ? AND cat_id = ?').get(user.id, item)) {
    return res.status(409).json({ error: '你已申请过这只猫咪' });
  }
  const record = {
    id: id(), user_id: user.id, cat_id: item, cat_name: cat.name,
    name, contact, city: city || '', household: household || '', plan, date: date(),
  };
  db.prepare('INSERT INTO applications (id,user_id,cat_id,cat_name,name,contact,city,household,plan,date) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(record.id, record.user_id, record.cat_id, record.cat_name, name, contact, record.city, record.household, plan, record.date);
  res.json({ item, cat: cat.name, name, contact, city: record.city, household: record.household, plan, date: record.date });
});

// ---- 留言 / 沟通 ----
app.post('/api/messages', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { item, body, name, contact } = req.body || {};
  const cleanBody = String(body || '').trim();
  if (!item) return res.status(400).json({ error: '缺少会话对象' });
  if (!cleanBody) return res.status(400).json({ error: '留言不能为空' });
  db.prepare('INSERT INTO messages (id,user_id,item,name,contact,body,date) VALUES (?,?,?,?,?,?,?)')
    .run(id(), user.id, item, item === 'platform' ? (name || '') : '', item === 'platform' ? (contact || '') : '', cleanBody, date());
  res.json({ ok: true });
});

// ---- 发布送养 ----
app.post('/api/cats', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { name, age, sex, area, traits, health, story, needs, attachment } = req.body || {};
  if (!name || !age || !sex || !area || !traits || !health || !story || !needs) {
    return res.status(400).json({ error: '请填写完整档案' });
  }
  const cat = { id: id(), status: '待领养', attachment: attachment || null, user_id: user.id };
  db.prepare('INSERT INTO cats (id,name,age,sex,area,traits,health,story,needs,status,attachment,user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(cat.id, name, age, sex, area, traits, health, story, needs, cat.status, attachment ? JSON.stringify(attachment) : null, user.id);
  res.json(catShape(db.prepare('SELECT * FROM cats WHERE id = ?').get(cat.id), user.id));
});

// ---- 云养资助 ----
app.post('/api/supports', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { item, purpose, amount } = req.body || {};
  const cat = db.prepare('SELECT * FROM care_cats WHERE id = ?').get(item);
  if (!cat) return res.status(404).json({ error: '庄园猫咪不存在' });
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 1 || n > 10000 || Math.abs(Math.round(n * 100) - n * 100) > 0.000001) {
    return res.status(400).json({ error: '金额需在 1–10,000 元之间，最多两位小数' });
  }
  const record = { id: id(), user_id: user.id, care_cat_id: item, cat: cat.name, purpose, amount: Math.round(n * 100) / 100, date: date() };
  db.prepare('INSERT INTO supports (id,user_id,care_cat_id,cat,purpose,amount,date) VALUES (?,?,?,?,?,?,?)')
    .run(record.id, record.user_id, record.care_cat_id, record.cat, purpose, record.amount, record.date);
  res.json({ id: record.id, item, cat: record.cat, purpose, amount: record.amount, date: record.date });
});

// ---- 活动预约 ----
app.post('/api/bookings', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { item, name, age, contact, slot, note } = req.body || {};
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(item);
  if (!event) return res.status(404).json({ error: '活动不存在' });
  if (db.prepare('SELECT 1 FROM bookings WHERE user_id = ? AND event_id = ?').get(user.id, item)) {
    return res.status(409).json({ error: '你已预约过该活动' });
  }
  const record = { id: id(), user_id: user.id, event_id: item, title: event.title, date: date() };
  db.prepare('INSERT INTO bookings (id,user_id,event_id,title,name,age,contact,slot,note,date) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(record.id, record.user_id, record.event_id, record.title, name, age, contact, slot, note || '', record.date);
  res.json({ id: record.id, item, title: record.title, name, age, contact, slot, note: note || '', date: record.date });
});

app.delete('/api/bookings/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  db.prepare('DELETE FROM bookings WHERE id = ? AND user_id = ?').run(req.params.id, user.id);
  res.json({ ok: true });
});

// ---- 社区帖子 ----
app.post('/api/posts', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { topic, title, body, attachment } = req.body || {};
  if (!topic || !title || !body) return res.status(400).json({ error: '请填写完整内容' });
  const record = { id: id(), author: user.name || '社区访客', date: isoDate(), user_id: user.id };
  db.prepare('INSERT INTO posts (id,title,author,topic,date,body,attachment,user_id) VALUES (?,?,?,?,?,?,?,?)')
    .run(record.id, title, record.author, topic, record.date, body, attachment ? JSON.stringify(attachment) : null, user.id);
  res.json(postShape(db.prepare('SELECT * FROM posts WHERE id = ?').get(record.id), user.id));
});

app.post('/api/posts/:id/comments', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  if (!db.prepare('SELECT 1 FROM posts WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: '帖子不存在' });
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: '留言不能为空' });
  const comment = { id: id(), author: user.name || '社区访客', body, date: date() };
  db.prepare('INSERT INTO comments (id,post_id,author,body,date) VALUES (?,?,?,?,?)')
    .run(comment.id, req.params.id, comment.author, body, comment.date);
  res.json(comment);
});

app.post('/api/posts/:id/like', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const postId = req.params.id;
  if (!db.prepare('SELECT 1 FROM posts WHERE id = ?').get(postId)) return res.status(404).json({ error: '帖子不存在' });
  const exists = db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?').get(postId, user.id);
  if (exists) db.prepare('DELETE FROM likes WHERE post_id = ? AND user_id = ?').run(postId, user.id);
  else db.prepare('INSERT INTO likes (post_id, user_id) VALUES (?,?)').run(postId, user.id);
  res.json({ liked: !exists, likes: db.prepare('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?').get(postId).n });
});

// ---- 领养清单（切换） ----
app.post('/api/guide/:key', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const key = req.params.key;
  const exists = db.prepare('SELECT 1 FROM guide WHERE user_id = ? AND item = ?').get(user.id, key);
  if (exists) db.prepare('DELETE FROM guide WHERE user_id = ? AND item = ?').run(user.id, key);
  else db.prepare('INSERT INTO guide (user_id, item) VALUES (?,?)').run(user.id, key);
  res.json({ guide: db.prepare('SELECT item FROM guide WHERE user_id = ?').all(user.id).map(r => r.item) });
});

// ---- 照护手账 ----
app.post('/api/pets', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { name, birthday, note } = req.body || {};
  if (!name) return res.status(400).json({ error: '请填写猫咪名字' });
  const pet = { id: id(), user_id: user.id, name, birthday: birthday || '', note: note || '' };
  db.prepare('INSERT INTO pets (id,user_id,name,birthday,note) VALUES (?,?,?,?,?)')
    .run(pet.id, pet.user_id, pet.name, pet.birthday, pet.note);
  res.json({ id: pet.id, name: pet.name, birthday: pet.birthday, note: pet.note });
});

app.post('/api/pets/:id/logs', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const pet = db.prepare('SELECT * FROM pets WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
  if (!pet) return res.status(404).json({ error: '猫咪不存在' });
  const { kind, when, weight, note } = req.body || {};
  if (!kind || !when) return res.status(400).json({ error: '请填写记录类型和日期' });
  const record = { id: id(), kind, when, weight: kind === '体重' ? (weight || '') : '', note: note || '' };
  db.prepare('INSERT INTO pet_logs (id,pet_id,kind,log_date,weight,note) VALUES (?,?,?,?,?,?)')
    .run(record.id, pet.id, kind, when, record.weight, record.note);
  res.json({ id: record.id, pet: pet.id, kind, when, weight: record.weight, note: record.note });
});

app.post('/api/pets/:id/reminders', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const pet = db.prepare('SELECT * FROM pets WHERE id = ? AND user_id = ?').get(req.params.id, user.id);
  if (!pet) return res.status(404).json({ error: '猫咪不存在' });
  const { title, when } = req.body || {};
  if (!title || !when) return res.status(400).json({ error: '请填写待办事项和日期' });
  const record = { id: id(), pet_id: pet.id, title, due: when };
  db.prepare('INSERT INTO reminders (id,pet_id,title,due,done) VALUES (?,?,?,?,0)')
    .run(record.id, record.pet_id, title, when);
  res.json({ id: record.id, pet: pet.id, title, when, done: false });
});

app.patch('/api/reminders/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const row = db.prepare(
    'SELECT r.* FROM reminders r JOIN pets p ON p.id = r.pet_id WHERE r.id = ? AND p.user_id = ?'
  ).get(req.params.id, user.id);
  if (!row) return res.status(404).json({ error: '待办不存在' });
  const done = req.body?.done ? 1 : 0;
  db.prepare('UPDATE reminders SET done = ? WHERE id = ?').run(done, row.id);
  res.json({ id: row.id, pet: row.pet_id, title: row.title, when: row.due, done: !!done });
});

// ---- 发现流浪猫 ----
app.post('/api/reports', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { when, area, status, body, attachment } = req.body || {};
  if (!when || !area || !status || !body) return res.status(400).json({ error: '请填写完整线索' });
  const record = { id: id(), user_id: user.id, attachment: attachment || null };
  db.prepare('INSERT INTO reports (id,user_id,report_date,area,status,body,attachment) VALUES (?,?,?,?,?,?,?)')
    .run(record.id, record.user_id, when, area, status, body, attachment ? JSON.stringify(attachment) : null);
  res.json({ id: record.id, when, area, status, body, attachment: attachment || null });
});

// ---- 健康检查 ----
app.get('/api/health', (req, res) => res.json({ ok: true, time: now() }));

// ---- 管理员视图（密码保护，仅用于查看访客提交的数据）----
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '666666';

app.get('/api/admin/state', (req, res) => {
  if ((req.headers['x-admin-password'] || '') !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: '管理员密码错误' });
  }
  const all = (sql) => db.prepare(sql).all();
  res.json({
    applications: all('SELECT a.*, u.phone AS user_phone FROM applications a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.rowid DESC'),
    messages: all('SELECT m.*, u.phone AS user_phone FROM messages m LEFT JOIN users u ON u.id = m.user_id ORDER BY m.rowid DESC'),
    bookings: all('SELECT b.*, u.phone AS user_phone FROM bookings b LEFT JOIN users u ON u.id = b.user_id ORDER BY b.rowid DESC'),
    supports: all('SELECT s.*, u.phone AS user_phone FROM supports s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.rowid DESC'),
    reports: all('SELECT r.*, u.phone AS user_phone FROM reports r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.rowid DESC'),
    users: all('SELECT id, phone, name, created_at FROM users ORDER BY rowid DESC'),
  });
});

app.patch('/api/admin/applications/:id', (req, res) => {
  if ((req.headers['x-admin-password'] || '') !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: '管理员密码错误' });
  }
  const status = String(req.body?.status || '');
  if (!['待处理', '已通过', '已拒绝'].includes(status)) return res.status(400).json({ error: '状态无效' });
  const record = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
  if (!record) return res.status(404).json({ error: '申请不存在' });
  db.prepare('UPDATE applications SET status = ? WHERE id = ?').run(status, record.id);
  res.json({ id: record.id, status });
});

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, '..', 'admin.html')));

// ---- 静态托管（前端）与兜底 ----
app.use('/api', (req, res) => res.status(404).json({ error: '接口不存在' }));

app.use(express.static(path.join(__dirname, '..')));

app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/api')) return res.status(500).json({ error: '服务器内部错误' });
  next(err);
});

// 启动时清理过期会话
db.prepare('DELETE FROM sessions WHERE expires_at > 0 AND expires_at < ?').run(Date.now());

app.listen(PORT, () => {
  console.log(`猫良后端已启动: http://localhost:${PORT}`);
  console.log(`浏览器打开 http://localhost:${PORT} 即可访问（前端由本服务一并托管）`);
});
