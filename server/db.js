import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'life.db'));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT,
  color TEXT
);

CREATE TABLE IF NOT EXISTS feeds (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  owner TEXT DEFAULT 'both',
  last_sync TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT,
  all_day INTEGER DEFAULT 0,
  location TEXT,
  notes TEXT,
  owner TEXT DEFAULT 'both',
  feed_id INTEGER REFERENCES feeds(id) ON DELETE CASCADE,
  uid TEXT
);
CREATE INDEX IF NOT EXISTS events_start ON events(start);

CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  image TEXT,
  source_url TEXT,
  servings INTEGER DEFAULT 2,
  time_min INTEGER,
  instructions TEXT,
  tags TEXT,
  favorite INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ingredients (
  id INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount REAL,
  unit TEXT,
  pos INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS meals (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  slot TEXT NOT NULL DEFAULT 'dinner',
  recipe_id INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
  title TEXT,
  servings INTEGER,
  done INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lists (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT,
  color TEXT,
  shared INTEGER DEFAULT 1,
  owner TEXT,
  apple_list TEXT,
  pos INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER DEFAULT 0,
  due TEXT,
  notes TEXT,
  assignee TEXT,
  apple_id TEXT,
  pos INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS shopping (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  amount REAL,
  unit TEXT,
  category TEXT,
  checked INTEGER DEFAULT 0,
  source TEXT DEFAULT 'manual',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pantry (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  amount REAL,
  unit TEXT,
  category TEXT,
  min_amount REAL
);

CREATE TABLE IF NOT EXISTS friends (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT,
  color TEXT,
  birthday TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  friend_id INTEGER NOT NULL REFERENCES friends(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  notes TEXT,
  date TEXT,
  done INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

// ---------- Migrationen (für bestehende Datenbanken) ----------
const addColumn = (table, col, type) => {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
};
addColumn('users', 'sync_token', 'TEXT');
addColumn('lists', 'sync_user', 'TEXT');
addColumn('lists', 'last_sync', 'TEXT');
addColumn('lists', 'last_result', 'TEXT');
addColumn('shopping', 'apple_title', 'TEXT');
addColumn('lists', 'apple_list_id', 'TEXT'); // iCloud-ID der Erinnerungen-Liste (optional, nur für den Kurzbefehl)
addColumn('entries', 'image', 'TEXT');
// Einkaufsliste ↔ Apple Erinnerungen: eine Zeile Einstellungen + Snapshot des letzten Abgleichs
db.exec(`CREATE TABLE IF NOT EXISTS apple_shopping (id INTEGER PRIMARY KEY CHECK (id = 1), apple_list TEXT, sync_user TEXT, last_sync TEXT, last_result TEXT);
INSERT OR IGNORE INTO apple_shopping (id) VALUES (1);
CREATE TABLE IF NOT EXISTS apple_shop_state (key TEXT PRIMARY KEY, done INTEGER DEFAULT 0);`);
addColumn('apple_shopping', 'apple_list_id', 'TEXT');
addColumn('todos', 'created_by', 'TEXT');
db.exec(`CREATE TABLE IF NOT EXISTS apple_state (
  list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  done INTEGER DEFAULT 0,
  PRIMARY KEY (list_id, key)
)`);

export const newToken = () => crypto.randomBytes(18).toString('base64url');

// Erststart: zwei Profile und zwei Start-Listen
if (!db.prepare('SELECT COUNT(*) AS n FROM users').get().n) {
  const u = db.prepare('INSERT INTO users (id, name, emoji, color) VALUES (?, ?, ?, ?)');
  u.run(1, 'Robin', null, '#FF8A3D');
  u.run(2, 'Jana', null, '#9B7BFF');
  const l = db.prepare('INSERT INTO lists (name, emoji, color, shared, pos) VALUES (?, ?, ?, 1, ?)');
  l.run('Gemeinsam', 'home', '#3CC68A', 0);
  l.run('Haushalt', 'sparkles', '#4DA3FF', 1);
}
// Jede Person bekommt einen eigenen Sync-Schlüssel für ihre Kurzbefehle
for (const u of db.prepare('SELECT id FROM users WHERE sync_token IS NULL').all()) {
  db.prepare('UPDATE users SET sync_token = ? WHERE id = ?').run(newToken(), u.id);
}
