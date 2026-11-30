import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, UPLOAD_DIR, newToken } from './db.js';
import { parseIngredientLine, formatIngredient, normUnit, normName, categorize } from './parse.js';
import { importRecipe } from './instagram.js';
import { importIcsText, syncFeed, syncAllFeeds } from './ics.js';
import { registerAppleSync, registerShoppingApple } from './applesync.js';
import { registerDates } from './dates.js';
import { registerCall } from './call.js';
import { normalizeListId } from './shortcut.js';

// Im Dev-Modus läuft Vite auf PORT, die API immer auf API_PORT (8787)
const PORT = Number(process.argv.includes('--dev') ? process.env.API_PORT || 8787 : process.env.PORT || 8787);
const APP_PASSWORD = process.env.APP_PASSWORD || '';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

// Health-Check für Docker / Monitoring (ohne Passwort, verrät keine Daten)
const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).version;
app.get('/api/health', (req, res) => {
  try {
    db.prepare('SELECT 1').get();
    res.json({ ok: true, version: VERSION, uptime: Math.round(process.uptime()) });
  } catch (err) {
    res.status(503).json({ ok: false, error: String(err.message || err) });
  }
});

// ---------- Optionaler Passwortschutz für alles andere ----------
app.use((req, res, next) => {
  if (!APP_PASSWORD || req.path.startsWith('/api/sync/')) return next();
  const [, b64] = (req.get('authorization') || '').split(' ');
  const pass = b64 ? Buffer.from(b64, 'base64').toString().split(':').slice(1).join(':') : '';
  if (pass === APP_PASSWORD) return next();
  res.set('WWW-Authenticate', 'Basic realm="Life-Dashboard"').status(401).send('Login nötig');
});

// ---------- Live-Updates (Server-Sent Events) ----------
const clients = new Set();
app.get('/api/live', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  clients.add(res);
  const ka = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ka); clients.delete(res); });
});
function broadcast(topic, client) {
  const msg = `data: ${JSON.stringify({ topic, client })}\n\n`;
  for (const c of clients) c.write(msg);
}
app.use('/api', (req, res, next) => {
  // /api/call hat eigene Ereignisse pro Gerät (server/call.js)
  if (req.method !== 'GET' && !req.path.startsWith('/call/')) {
    res.on('finish', () => {
      if (res.statusCode < 400) broadcast(req.path.split('/')[1], req.get('x-client') || null);
    });
  }
  next();
});

// ---------- Helfer ----------
const clean = (v) => (v === true ? 1 : v === false ? 0 : v === undefined || v === '' ? null : v);
const pick = (body, fields) => {
  const o = {};
  for (const f of fields) if (f in body) o[f] = clean(body[f]);
  return o;
};
const one = (table, id) => db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
function insert(table, obj) {
  const keys = Object.keys(obj);
  const sql = keys.length
    ? `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`
    : `INSERT INTO ${table} DEFAULT VALUES`;
  const r = db.prepare(sql).run(...keys.map((k) => obj[k]));
  return one(table, r.lastInsertRowid);
}
function update(table, id, obj) {
  const keys = Object.keys(obj);
  if (keys.length) db.prepare(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => obj[k]), id);
  return one(table, id);
}
const wrap = (fn) => async (req, res) => {
  try {
    const out = await fn(req, res);
    if (!res.headersSent) res.json(out ?? { ok: true });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: String(err.message || err) });
  }
};
function crud(name, table, fields, { order = 'id', list = true, prepare = (o) => o } = {}) {
  if (list) app.get(`/api/${name}`, wrap(() => db.prepare(`SELECT * FROM ${table} ORDER BY ${order}`).all()));
  app.post(`/api/${name}`, wrap((req) => insert(table, prepare(pick(req.body, fields), req.body, true))));
  app.patch(`/api/${name}/:id`, wrap((req) => update(table, req.params.id, prepare(pick(req.body, fields), req.body, false))));
  app.delete(`/api/${name}/:id`, wrap((req) => { db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id); }));
}
const fromText = (o, body) => {
  if (body.text && !o.name) Object.assign(o, parseIngredientLine(body.text));
  if (o.name && !o.category) o.category = categorize(o.name);
  return o;
};

// ---------- Profile ----------
app.get('/api/users', wrap(() => db.prepare('SELECT id, name, emoji, color FROM users ORDER BY id').all()));
// Sync-Schlüssel für die Kurzbefehle (nur innerhalb des Dashboards sichtbar)
app.get('/api/users/:id/sync', wrap((req) => db.prepare('SELECT sync_token FROM users WHERE id = ?').get(req.params.id)));
app.post('/api/users/:id/sync/reset', wrap((req) => { db.prepare('UPDATE users SET sync_token = ? WHERE id = ?').run(newToken(), req.params.id); return db.prepare('SELECT sync_token FROM users WHERE id = ?').get(req.params.id); }));
app.patch('/api/users/:id', wrap((req) => update('users', req.params.id, pick(req.body, ['name', 'emoji', 'color']))));

// ---------- Kalender ----------
app.get('/api/events', wrap((req) => {
  const { from = '0000', to = '9999' } = req.query;
  return db.prepare(`SELECT * FROM events WHERE start < ? AND COALESCE(end, start) >= ? ORDER BY all_day DESC, start`).all(`${to}T99`, from);
}));
crud('events', 'events', ['title', 'start', 'end', 'all_day', 'location', 'notes', 'owner'], { list: false });
crud('feeds', 'feeds', ['name', 'url', 'owner']);
app.post('/api/feeds/:id/sync', wrap(async (req) => ({ count: await syncFeed(one('feeds', req.params.id)) })));
app.post('/api/calendar/import', wrap((req) => ({ count: importIcsText(String(req.body.text || ''), req.body.owner || 'both') })));

// ---------- Rezepte ----------
const ingredientsOf = db.prepare('SELECT * FROM ingredients WHERE recipe_id = ? ORDER BY pos, id');
const withIngredients = (r) => r && { ...r, ingredients: ingredientsOf.all(r.id) };
function saveIngredients(recipeId, body) {
  if (!('ingredients' in body)) return;
  db.prepare('DELETE FROM ingredients WHERE recipe_id = ?').run(recipeId);
  const ins = db.prepare('INSERT INTO ingredients (recipe_id, name, amount, unit, pos) VALUES (?, ?, ?, ?, ?)');
  const lines = Array.isArray(body.ingredients) ? body.ingredients : String(body.ingredients || '').split('\n');
  lines.forEach((line, i) => {
    const ing = typeof line === 'string' ? parseIngredientLine(line) : line;
    if (ing.name?.trim()) ins.run(recipeId, ing.name.trim(), ing.amount ?? null, ing.unit ?? null, i);
  });
}
const RECIPE_FIELDS = ['title', 'image', 'source_url', 'servings', 'time_min', 'instructions', 'tags', 'favorite'];
app.get('/api/recipes', wrap(() => db.prepare('SELECT * FROM recipes ORDER BY favorite DESC, created_at DESC').all().map(withIngredients)));
app.get('/api/recipes/:id', wrap((req) => withIngredients(one('recipes', req.params.id))));
app.post('/api/recipes/import', wrap((req) => importRecipe(req.body)));
app.post('/api/recipes', wrap((req) => {
  const r = insert('recipes', pick(req.body, RECIPE_FIELDS));
  saveIngredients(r.id, req.body);
  return withIngredients(r);
}));
app.patch('/api/recipes/:id', wrap((req) => {
  const r = update('recipes', req.params.id, pick(req.body, RECIPE_FIELDS));
  saveIngredients(r.id, req.body);
  return withIngredients(r);
}));
app.delete('/api/recipes/:id', wrap((req) => { db.prepare('DELETE FROM recipes WHERE id = ?').run(req.params.id); }));
app.post('/api/recipes/:id/to-shopping', wrap((req) => {
  const r = withIngredients(one('recipes', req.params.id));
  const factor = (Number(req.body.servings) || r.servings || 1) / (r.servings || 1);
  for (const i of r.ingredients) addToShopping({ name: i.name, amount: i.amount == null ? null : i.amount * factor, unit: i.unit }, 'recipe');
  return { count: r.ingredients.length };
}));

// ---------- Essensplan ----------
app.get('/api/meals', wrap((req) => {
  const { from = '0000', to = '9999' } = req.query;
  return db.prepare(`
    SELECT m.*, r.title AS recipe_title, r.image AS recipe_image, r.servings AS recipe_servings, r.time_min AS recipe_time
    FROM meals m LEFT JOIN recipes r ON r.id = m.recipe_id
    WHERE m.date >= ? AND m.date <= ? ORDER BY m.date, m.id`).all(from, to);
}));
crud('meals', 'meals', ['date', 'slot', 'recipe_id', 'title', 'servings', 'done'], { list: false });

// "Gekocht": Zutaten aus dem Vorrat abziehen
app.post('/api/meals/:id/cook', wrap((req) => {
  const meal = one('meals', req.params.id);
  if (!meal) throw new Error('Mahlzeit nicht gefunden');
  if (meal.recipe_id && !meal.done) {
    const r = withIngredients(one('recipes', meal.recipe_id));
    const factor = (meal.servings || r.servings || 1) / (r.servings || 1);
    for (const ing of r.ingredients) {
      const need = normUnit(ing.amount == null ? null : ing.amount * factor, ing.unit);
      const p = findPantry(ing.name, need.unit);
      if (p && need.amount != null && p.amount != null) {
        const have = normUnit(p.amount, p.unit);
        db.prepare('UPDATE pantry SET amount = ?, unit = ? WHERE id = ?').run(Math.max(0, have.amount - need.amount), have.unit, p.id);
      }
    }
  }
  return update('meals', meal.id, { done: 1 });
}));

// ---------- Vorrat & Einkauf ----------
function findPantry(name, unit) {
  const n = normName(name);
  const rows = db.prepare('SELECT * FROM pantry').all().filter((p) => {
    const pn = normName(p.name);
    return pn === n || pn === n.replace(/n$|e$|s$/, '') || n === pn.replace(/n$|e$|s$/, '');
  });
  return rows.find((p) => normUnit(p.amount, p.unit).unit === (unit ?? null)) || rows[0] || null;
}
function addToShopping({ name, amount, unit }, source = 'manual') {
  const norm = normUnit(amount, unit);
  const existing = db.prepare('SELECT * FROM shopping WHERE checked = 0').all()
    .find((s) => normName(s.name) === normName(name) && normUnit(s.amount, s.unit).unit === norm.unit);
  if (existing) {
    if (existing.amount != null && norm.amount != null) {
      const cur = normUnit(existing.amount, existing.unit);
      update('shopping', existing.id, { amount: cur.amount + norm.amount, unit: cur.unit });
    }
    return existing;
  }
  return insert('shopping', { name, amount: norm.amount ?? null, unit: norm.unit, category: categorize(name), source });
}

registerShoppingApple(app, { wrap, broadcast });
app.get('/api/shopping', wrap(() => db.prepare('SELECT * FROM shopping ORDER BY checked, category, name COLLATE NOCASE').all()));
crud('shopping', 'shopping', ['name', 'amount', 'unit', 'category', 'checked', 'source'], { list: false, prepare: fromText });

app.post('/api/shopping/generate', wrap((req) => {
  const { from, to } = req.body;
  const meals = db.prepare('SELECT * FROM meals WHERE date >= ? AND date <= ? AND recipe_id IS NOT NULL AND done = 0').all(from, to);
  const need = new Map();
  for (const m of meals) {
    const r = withIngredients(one('recipes', m.recipe_id));
    if (!r) continue;
    const factor = (m.servings || r.servings || 1) / (r.servings || 1);
    for (const ing of r.ingredients) {
      const n = normUnit(ing.amount == null ? null : ing.amount * factor, ing.unit);
      const key = `${normName(ing.name)}|${n.unit}`;
      const cur = need.get(key);
      if (cur) cur.amount = cur.amount == null || n.amount == null ? cur.amount ?? n.amount : cur.amount + n.amount;
      else need.set(key, { name: ing.name, amount: n.amount, unit: n.unit });
    }
  }
  db.exec('BEGIN');
  db.prepare("DELETE FROM shopping WHERE source = 'plan' AND checked = 0").run();
  let added = 0;
  let covered = 0;
  for (const item of need.values()) {
    const p = findPantry(item.name, item.unit);
    let amount = item.amount;
    if (p) {
      const have = normUnit(p.amount, p.unit);
      if (amount == null) { if (have.amount == null || have.amount > 0) { covered++; continue; } }
      else if (have.amount != null && have.unit === item.unit) {
        if (have.amount >= amount) { covered++; continue; }
        amount -= have.amount;
      }
    }
    addToShopping({ ...item, amount: amount == null ? null : Math.ceil(amount * 100) / 100 }, 'plan');
    added++;
  }
  db.exec('COMMIT');
  return { added, covered, meals: meals.length };
}));

// Abgehakte Einkäufe → Vorrat
app.post('/api/shopping/checkout', wrap(() => {
  const done = db.prepare('SELECT * FROM shopping WHERE checked = 1').all();
  for (const s of done) {
    const n = normUnit(s.amount, s.unit);
    const p = findPantry(s.name, n.unit);
    if (p) {
      const have = normUnit(p.amount, p.unit);
      const amount = have.amount == null && n.amount == null ? null : (have.amount || 0) + (n.amount || 0);
      update('pantry', p.id, { amount, unit: have.unit ?? n.unit });
    } else {
      insert('pantry', { name: s.name, amount: n.amount, unit: n.unit, category: s.category || categorize(s.name) });
    }
  }
  db.prepare('DELETE FROM shopping WHERE checked = 1').run();
  return { moved: done.length };
}));

app.get('/api/pantry', wrap(() => db.prepare('SELECT * FROM pantry ORDER BY category, name COLLATE NOCASE').all()));
crud('pantry', 'pantry', ['name', 'amount', 'unit', 'category', 'min_amount'], { list: false, prepare: fromText });
app.post('/api/pantry/:id/restock', wrap((req) => {
  const p = one('pantry', req.params.id);
  return addToShopping({ name: p.name, amount: p.min_amount || null, unit: p.min_amount ? p.unit : null });
}));

// ---------- To-Dos ----------
crud('lists', 'lists', ['name', 'emoji', 'color', 'shared', 'owner', 'apple_list', 'apple_list_id', 'sync_user', 'pos'], {
  order: 'pos, id',
  prepare: (o) => ('apple_list_id' in o ? { ...o, apple_list_id: normalizeListId(o.apple_list_id) } : o),
});
app.patch('/api/lists/:id/apple-reset', wrap((req) => { db.prepare('DELETE FROM apple_state WHERE list_id = ?').run(req.params.id); return update('lists', req.params.id, { sync_user: null, last_sync: null, last_result: null }); }));
crud('todos', 'todos', ['list_id', 'title', 'done', 'due', 'notes', 'assignee', 'created_by', 'pos'], {
  order: 'done, pos, id',
  prepare: (o) => ({ ...o, updated_at: new Date().toISOString() }),
});

registerAppleSync(app, { wrap, broadcast });
registerDates(app, { wrap, broadcast });
registerCall(app, { wrap });

// ---------- Freunde ----------
// Fotos (z. B. für Erinnerungen): Rohdaten als Body, das Gerät verkleinert vorher auf ~1600 px
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
app.post('/api/uploads', express.raw({ type: Object.keys(IMAGE_TYPES), limit: '15mb' }), wrap((req) => {
  const ext = IMAGE_TYPES[req.get('content-type')];
  if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) throw new Error('Bitte ein Bild (JPEG, PNG, WebP oder GIF) schicken');
  const file = `photo-${crypto.randomBytes(9).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), req.body);
  return { url: `/uploads/${file}` };
}));
const removeUpload = (url) => {
  const m = /^\/uploads\/(photo-[a-f0-9]+\.[a-z]+)$/.exec(url || '');
  if (m) fs.rmSync(path.join(UPLOAD_DIR, m[1]), { force: true });
};
app.get('/api/friends', wrap(() => db.prepare(`
  SELECT f.*,
    (SELECT COUNT(*) FROM entries e WHERE e.friend_id = f.id AND e.type = 'gift' AND e.done = 0) AS gifts,
    (SELECT COUNT(*) FROM entries e WHERE e.friend_id = f.id AND e.type = 'reminder' AND e.done = 0) AS reminders,
    (SELECT COUNT(*) FROM entries e WHERE e.friend_id = f.id AND e.type = 'memory') AS memories
  FROM friends f ORDER BY f.name COLLATE NOCASE`).all()));
app.delete('/api/friends/:id', (req, res, next) => {
  for (const e of db.prepare('SELECT image FROM entries WHERE friend_id = ? AND image IS NOT NULL').all(req.params.id)) removeUpload(e.image);
  next();
});
crud('friends', 'friends', ['name', 'emoji', 'color', 'birthday', 'notes'], { list: false });
app.get('/api/entries', wrap((req) => req.query.friend_id
  ? db.prepare('SELECT * FROM entries WHERE friend_id = ? ORDER BY done, COALESCE(date, created_at) DESC').all(req.query.friend_id)
  : db.prepare("SELECT e.*, f.name AS friend_name, f.emoji AS friend_emoji FROM entries e JOIN friends f ON f.id = e.friend_id WHERE e.type = 'reminder' AND e.done = 0 ORDER BY e.date").all()));
// Beim Löschen einer Erinnerung oder beim Austauschen des Fotos die alte Datei mit entfernen
app.delete('/api/entries/:id', (req, res, next) => { removeUpload(one('entries', req.params.id)?.image); next(); });
app.patch('/api/entries/:id', (req, res, next) => {
  if ('image' in (req.body || {})) { const old = one('entries', req.params.id)?.image; if (old && old !== req.body.image) removeUpload(old); }
  next();
});
crud('entries', 'entries', ['friend_id', 'type', 'title', 'notes', 'date', 'done', 'image'], { list: false });

// ---------- Statische Dateien ----------
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d' }));
const DIST = path.resolve('dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}
app.use('/api', (req, res) => res.status(404).json({ error: 'Nicht gefunden' }));

app.listen(PORT, () => {
  console.log(`Life-Dashboard läuft auf http://localhost:${PORT}`);
});

// Abonnierte Kalender alle 30 Minuten aktualisieren
setTimeout(syncAllFeeds, 5000);
setInterval(syncAllFeeds, 30 * 60 * 1000);
