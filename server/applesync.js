// Zwei-Wege-Abgleich mit Apple Erinnerungen über die Kurzbefehle-App.
//
// Apple bietet keine Web-API für Erinnerungen. Deshalb schickt ein Kurzbefehl auf dem iPhone
// den kompletten Inhalt einer Erinnerungen-Liste hierher. Der Server vergleicht ihn mit dem
// Dashboard UND mit dem Stand des letzten Abgleichs (Snapshot) und erkennt so:
//   neu in Apple → im Dashboard anlegen        neu im Dashboard → in Apple anlegen
//   in Apple gelöscht → im Dashboard löschen    im Dashboard gelöscht → in Apple löschen
//   abgehakt / wieder geöffnet → auf der jeweils anderen Seite nachziehen
// Abgeglichen wird über den Titel (Kurzbefehle liefern keine stabile ID).
// Jede Liste wird von genau einem iPhone synchronisiert (lists.sync_user), damit sich
// zwei Geräte bei einer geteilten iCloud-Liste nicht gegenseitig Einträge löschen.
import { db } from './db.js';
import { buildShortcut } from './shortcut.js';

const key = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
const truthy = (v) => v === true || v === 1 || ['true', '1', 'ja', 'yes', 'wahr'].includes(String(v).toLowerCase().trim());

function toDate(v) {
  if (!v) return null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/); // 1.12.26 oder 01.12.2026
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  // "1. Dez. 2026 um 10:00" / "1. Dezember 2026" (deutsche Textausgabe von Kurzbefehle)
  m = s.toLowerCase().match(/^(\d{1,2})\.?\s+([a-zäö]{3})[a-zäö]*\.?\s+(\d{4})/);
  if (m) {
    const mon = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'].indexOf(m[2].replace('mrz', 'mär'));
    if (mon >= 0) return `${m[3]}-${String(mon + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  const d = new Date(s.replace(/\s+(at|um)\s+.*$/i, ''));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function parseItems(raw) {
  let items = raw ?? [];
  if (typeof items === 'string') {
    // Kurzbefehle machen aus einer Liste von Wörterbüchern oft Text: mehrere JSON-Objekte,
    // durch Zeilenumbrüche getrennt. Das wird hier wieder zu einem Array.
    const s = items.trim();
    try { items = JSON.parse(s); } catch {
      try { items = JSON.parse(`[${s.replace(/\}\s*\n\s*\{/g, '},{')}]`); } catch { items = s.split('\n'); }
    }
  }
  if (!Array.isArray(items)) items = [items];
  return items
    .map((it) => {
      if (typeof it !== 'string') return it || {};
      // Zeilenformat des fertigen Kurzbefehls: Titel <Tab> erledigt <Tab> fällig
      const [title, done, due] = it.split('\t');
      return { title, done, due };
    })
    .map((it, i) => ({
      idx: i + 1, // Position in der Liste, die der Kurzbefehl geschickt hat (1-basiert wie Wiederholungsindex)
      title: String(it.title ?? it.Titel ?? it.name ?? '').trim(),
      done: truthy(it.done ?? it.completed ?? it.erledigt ?? false),
      due: toDate(it.due ?? it.dueDate ?? it.faellig),
      notes: it.notes ? String(it.notes) : null,
    }))
    .filter((it) => it.title);
}

export function userByToken(token) {
  if (!token) return null;
  return db.prepare('SELECT * FROM users WHERE sync_token = ?').get(token) || null;
}

export function syncList(user, body) {
  const appleName = String(body.list || '').trim();
  if (!appleName) throw Object.assign(new Error('Feld "list" fehlt (Name der Liste in Erinnerungen)'), { status: 400 });
  const now = new Date().toISOString();

  let list = db.prepare('SELECT * FROM lists WHERE lower(apple_list) = lower(?)').get(appleName)
    || db.prepare('SELECT * FROM lists WHERE apple_list IS NULL AND lower(name) = lower(?)').get(appleName);
  if (!list) {
    // Unbekannte Liste: als eigene Liste der Person anlegen, die synchronisiert
    const r = db.prepare('INSERT INTO lists (name, emoji, color, shared, owner, apple_list, pos) VALUES (?, ?, ?, 0, ?, ?, 99)')
      .run(appleName, 'apple', user.color || '#FF5C6C', String(user.id), appleName);
    list = db.prepare('SELECT * FROM lists WHERE id = ?').get(r.lastInsertRowid);
  }
  if (list.sync_user && String(list.sync_user) !== String(user.id)) {
    const other = db.prepare('SELECT name FROM users WHERE id = ?').get(list.sync_user);
    throw Object.assign(new Error(`Die Liste „${list.name}“ wird schon über das iPhone von ${other?.name || 'jemand anderem'} synchronisiert.`), { status: 409 });
  }

  const apple = new Map();
  for (const it of parseItems(body.items)) if (!apple.has(key(it.title))) apple.set(key(it.title), it);
  const snapCount = db.prepare('SELECT COUNT(*) AS n FROM apple_state WHERE list_id = ?').get(list.id).n;
  if (!apple.size && snapCount) {
    // Eine verbundene Liste ist praktisch nie komplett leer (erledigte bleiben stehen). Meist findet der
    // Kurzbefehl die Liste nicht. Dann lieber nichts tun, statt alles im Dashboard zu löschen.
    throw Object.assign(new Error(`Der Kurzbefehl hat keine Erinnerungen aus „${appleName}“ geschickt. Im Kurzbefehl bei „Erinnerungen suchen“ und „Erinnerung hinzufügen“ die Liste prüfen. Ist die Liste wirklich leer: im Dashboard bei der Liste „Zurücksetzen“ tippen.`), { status: 422 });
  }
  const dash = new Map();
  for (const t of db.prepare('SELECT * FROM todos WHERE list_id = ? ORDER BY id').all(list.id)) if (!dash.has(key(t.title))) dash.set(key(t.title), t);
  const snap = new Map(db.prepare('SELECT key, done FROM apple_state WHERE list_id = ?').all(list.id).map((r) => [r.key, r.done]));

  // done_at / open_at / remove_at: Positionsnummer → Titel. Der Kurzbefehl geht seine Liste noch
  // einmal durch und prüft pro Position nur „hat einen beliebigen Wert“ – kein Textvergleich,
  // keine Suche per Titel. ops (Position → "complete" | "uncomplete" | "remove") bleibt für ältere
  // Kurzbefehle erhalten.
  const out = { add: [], add_items: [], complete: [], uncomplete: [], remove: [], ops: {}, done_at: {}, open_at: {}, remove_at: {} };
  const stats = { created: 0, updated: 0, deleted: 0 };
  const next = new Map();
  const insTodo = db.prepare('INSERT INTO todos (list_id, title, done, due, notes, created_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const updTodo = db.prepare('UPDATE todos SET done = ?, due = COALESCE(due, ?), updated_at = ? WHERE id = ?');
  const delTodo = db.prepare('DELETE FROM todos WHERE id = ?');

  db.exec('BEGIN');
  try {
    for (const k of new Set([...apple.keys(), ...dash.keys()])) {
      const a = apple.get(k);
      const d = dash.get(k);
      const s = snap.get(k);
      if (a && d) {
        const aDone = a.done ? 1 : 0;
        let done = d.done ? 1 : 0;
        if (aDone !== done) {
          const appleChanged = s === undefined ? aDone === 1 : aDone !== s; // ohne Vorgeschichte gewinnt "erledigt"
          if (appleChanged) done = aDone;
          else {
            (done ? out.complete : out.uncomplete).push(a.title);
            out.ops[a.idx] = done ? 'complete' : 'uncomplete';
            (done ? out.done_at : out.open_at)[a.idx] = a.title;
          }
        }
        if (done !== (d.done ? 1 : 0) || (!d.due && a.due)) { updTodo.run(done, a.due, now, d.id); stats.updated++; }
        next.set(k, aDone); // Snapshot = was Apple gemeldet hat. Klappt das Abhaken in Apple nicht, wird es beim nächsten Mal wiederholt statt im Dashboard zurückgedreht.
      } else if (a) {
        if (s !== undefined) { // im Dashboard gelöscht → in Apple löschen (bleibt im Snapshot, bis Apple es nicht mehr meldet)
          out.remove.push(a.title); out.ops[a.idx] = 'remove'; out.remove_at[a.idx] = a.title; next.set(k, a.done ? 1 : 0);
        }
        else { insTodo.run(list.id, a.title, a.done ? 1 : 0, a.due, a.notes, String(user.id), now); stats.created++; next.set(k, a.done ? 1 : 0); }
      } else if (d) {
        if (s !== undefined) { delTodo.run(d.id); stats.deleted++; } // in Apple gelöscht
        // Neu im Dashboard → in Apple anlegen. Erst in den Snapshot, wenn Apple den Eintrag zurückmeldet –
        // scheitert das Anlegen, wird es beim nächsten Abgleich wiederholt statt im Dashboard gelöscht.
        else if (!d.done) { out.add.push(d.title); out.add_items.push({ title: d.title, due: d.due, notes: d.notes }); }
        // Erledigte Dashboard-Einträge, die Apple nie kannte, werden nicht nachgetragen
      }
    }
    db.prepare('DELETE FROM apple_state WHERE list_id = ?').run(list.id);
    const insSnap = db.prepare('INSERT INTO apple_state (list_id, key, done) VALUES (?, ?, ?)');
    for (const [k, done] of next) insSnap.run(list.id, k, done);
    const result = { ...stats, add: out.add.length, complete: out.complete.length, uncomplete: out.uncomplete.length, remove: out.remove.length, seen: apple.size };
    db.prepare('UPDATE lists SET sync_user = ?, last_sync = ?, last_result = ? WHERE id = ?').run(String(user.id), now, JSON.stringify(result), list.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { list: list.name, apple_list: appleName, ...out, stats };
}

export function registerAppleSync(app, { wrap, broadcast }) {
  const auth = (req, res, next) => {
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '') || req.query.token;
    const user = userByToken(token);
    if (!user) return res.status(401).json({ error: 'Sync-Schlüssel fehlt oder ist falsch' });
    req.syncUser = user;
    next();
  };
  const run = (fn) => wrap(async (req, res) => {
    try { return await fn(req, res); } catch (err) {
      if (err.status) { res.status(err.status).json({ error: err.message }); return undefined; }
      throw err;
    }
  });

  // Verbindungstest für den Kurzbefehl
  app.get('/api/sync/apple', auth, run((req) => ({
    ok: true,
    user: req.syncUser.name,
    lists: db.prepare('SELECT name, apple_list, shared FROM lists WHERE sync_user = ? OR (owner = ? AND apple_list IS NOT NULL)').all(String(req.syncUser.id), String(req.syncUser.id)),
  })));

  // Fertiger Kurzbefehl für eine Liste, Adresse und Schlüssel schon eingetragen (unsigniert).
  // GET /api/sync/apple/shortcut?list=<Name in Erinnerungen>&token=<Sync-Schlüssel>
  app.get('/api/sync/apple/shortcut', auth, run((req, res) => {
    const list = String(req.query.list || '').trim();
    if (!list) throw Object.assign(new Error('Parameter "list" fehlt'), { status: 400 });
    const proto = (req.get('x-forwarded-proto') || req.protocol).split(',')[0].trim();
    const host = req.get('x-forwarded-host') || req.get('host');
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '') || req.query.token;
    const { xml } = buildShortcut({ list, url: `${proto}://${host}/api/sync/apple`, token });
    const file = `${list.replace(/[\\/:*?"<>|]/g, '-')}.shortcut`;
    res.set('Content-Type', 'application/octet-stream');
    res.set('Content-Disposition', `attachment; filename="shortcut.shortcut"; filename*=UTF-8''${encodeURIComponent(file)}`);
    res.set('Cache-Control', 'no-store');
    res.send(xml);
  }));

  // Eigentlicher Abgleich: {list: "Name in Erinnerungen", items: [{title, done, due}]}
  app.post('/api/sync/apple', auth, run((req) => {
    const result = syncList(req.syncUser, req.body || {});
    broadcast('todos', null);
    broadcast('lists', null);
    return result;
  }));
}
