const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const seed = require('./seed-data');

const db = new DatabaseSync(path.join(__dirname, 'maoliang.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    phone TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS verification_codes (
    phone TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS cats (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    age TEXT NOT NULL,
    sex TEXT NOT NULL,
    area TEXT NOT NULL,
    traits TEXT NOT NULL,
    health TEXT NOT NULL,
    story TEXT NOT NULL,
    needs TEXT NOT NULL,
    status TEXT NOT NULL,
    image TEXT,
    photo TEXT,
    alt TEXT,
    attachment TEXT,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS care_cats (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    age TEXT NOT NULL,
    story TEXT NOT NULL,
    health TEXT NOT NULL,
    image TEXT,
    photo TEXT,
    alt TEXT,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    place TEXT NOT NULL,
    seats INTEGER NOT NULL,
    about TEXT NOT NULL,
    needs TEXT NOT NULL,
    slots TEXT
  );

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    topic TEXT NOT NULL,
    date TEXT NOT NULL,
    summary TEXT,
    body TEXT NOT NULL,
    photo TEXT,
    image TEXT,
    alt TEXT,
    attachment TEXT,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author TEXT NOT NULL,
    body TEXT NOT NULL,
    date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS likes (
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (post_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS favorites (
    cat_id TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (cat_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cat_id TEXT NOT NULL,
    cat_name TEXT NOT NULL,
    name TEXT NOT NULL,
    contact TEXT NOT NULL,
    city TEXT,
    household TEXT,
    plan TEXT NOT NULL,
    date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item TEXT NOT NULL,
    name TEXT,
    contact TEXT,
    body TEXT NOT NULL,
    date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    title TEXT NOT NULL,
    name TEXT NOT NULL,
    age TEXT,
    contact TEXT NOT NULL,
    slot TEXT NOT NULL,
    note TEXT,
    date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS supports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    care_cat_id TEXT NOT NULL,
    cat TEXT NOT NULL,
    purpose TEXT NOT NULL,
    amount REAL NOT NULL,
    date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS guide (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item TEXT NOT NULL,
    PRIMARY KEY (user_id, item)
  );

  CREATE TABLE IF NOT EXISTS pets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    birthday TEXT,
    note TEXT
  );

  CREATE TABLE IF NOT EXISTS pet_logs (
    id TEXT PRIMARY KEY,
    pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    log_date TEXT NOT NULL,
    weight TEXT,
    note TEXT
  );

  CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    due TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_date TEXT NOT NULL,
    area TEXT NOT NULL,
    status TEXT NOT NULL,
    body TEXT NOT NULL,
    attachment TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id);
  CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id);
  CREATE INDEX IF NOT EXISTS idx_petlogs_pet ON pet_logs(pet_id);
  CREATE INDEX IF NOT EXISTS idx_reminders_pet ON reminders(pet_id);
`);

// 迁移：旧库的 sessions 表可能没有 expires_at 列（0 = 不过期）
const sessionColumns = db.prepare('PRAGMA table_info(sessions)').all().map(c => c.name);
if (!sessionColumns.includes('expires_at')) {
  db.exec('ALTER TABLE sessions ADD COLUMN expires_at INTEGER NOT NULL DEFAULT 0');
}

// 迁移：applications 表新增 status 列（审批状态：待处理 / 已通过 / 已拒绝）
const appColumns = db.prepare('PRAGMA table_info(applications)').all().map(c => c.name);
if (!appColumns.includes('status')) {
  db.exec("ALTER TABLE applications ADD COLUMN status TEXT NOT NULL DEFAULT '待处理'");
}

function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM cats').get().n;
  if (count > 0) return;

  db.exec('BEGIN');
  try {
    const insertCat = db.prepare(
      'INSERT INTO cats (id,name,age,sex,area,traits,health,story,needs,status,image,photo,alt,attachment,user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    );
    for (const c of seed.cats) {
      insertCat.run(c.id, c.name, c.age, c.sex, c.area, c.traits, c.health, c.story, c.needs, c.status, c.image || null, c.photo || null, c.alt || null, null, null);
    }

    const insertCare = db.prepare(
      'INSERT INTO care_cats (id,name,code,age,story,health,image,photo,alt,notes) VALUES (?,?,?,?,?,?,?,?,?,?)'
    );
    for (const c of seed.careCats) {
      insertCare.run(c.id, c.name, c.code, c.age, c.story, c.health, c.image || null, c.photo || null, c.alt || null, JSON.stringify(c.notes || []));
    }

    const insertEvent = db.prepare(
      'INSERT INTO events (id,title,type,date,time,place,seats,about,needs,slots) VALUES (?,?,?,?,?,?,?,?,?,?)'
    );
    for (const e of seed.events) {
      insertEvent.run(e.id, e.title, e.type, e.date, e.time, e.place, e.seats, e.about, e.needs, JSON.stringify(e.slots || []));
    }

    const insertPost = db.prepare(
      'INSERT INTO posts (id,title,author,topic,date,summary,body,photo,image,alt,attachment,user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
    );
    for (const p of seed.posts) {
      insertPost.run(p.id, p.title, p.author, p.topic, p.date, p.summary || null, p.body, p.photo || null, p.image || null, p.alt || null, null, null);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

seedIfEmpty();

module.exports = { db };
