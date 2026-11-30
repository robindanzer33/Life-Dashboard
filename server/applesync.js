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
import { fileURLToPath } from 'node:url';
import { buildShortcut, normalizeListId } from './shortcut.js';

const SIGN_SCRIPT = fileURLToPath(new URL('../scripts/sign-shortcuts.mjs', import.meta.url));
import { parseIngredientLine, normUnit, categorize } from './parse.js';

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

// ---- Ziele des Abgleichs -----------------------------------------------------------------
// Ein Ziel kapselt, wo die Einträge im Dashboard liegen: eine To-do-Liste oder die Einkaufsliste.
// Der eigentliche Abgleich (reconcile) ist für beide gleich.

function todoTarget(user, appleName) {
  let list = db.prepare('SELECT * FROM lists WHERE lower(apple_list) = lower(?)').get(appleName)
    || db.prepare('SELECT * FROM lists WHERE apple_list IS NULL AND lower(name) = lower(?)').get(appleName);
  if (!list) {
    // Unbekannte Liste: als eigene Liste der Person anlegen, die synchronisiert
    const r = db.prepare('INSERT INTO lists (name, emoji, color, shared, owner, apple_list, pos) VALUES (?, ?, ?, 0, ?, ?, 99)')
      .run(appleName, 'apple', user.color || '#FF5C6C', String(user.id), appleName);
    list = db.prepare('SELECT * FROM lists WHERE id = ?').get(r.lastInsertRowid);
  }
  const ins = db.prepare('INSERT INTO todos (list_id, title, done, due, notes, created_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const upd = db.prepare('UPDATE todos SET done = ?, due = COALESCE(due, ?), updated_at = ? WHERE id = ?');
  return {
    name: list.name,
    resetHint: 'im Dashboard bei der Liste „Zurücksetzen“ tippen',
    meta: list,
    topics: ['todos', 'lists'],
    importDoneNew: true,
    rows: () => db.prepare('SELECT * FROM todos WHERE list_id = ? ORDER BY id').all(list.id).map((t) => ({ row: t, title: t.title, done: !!t.done })),
    insert: (a, now) => ins.run(list.id, a.title, a.done ? 1 : 0, a.due, a.notes, String(user.id), now),
    update: (r, done, a, now) => { if (done !== (r.done ? 1 : 0) || (!r.due && a.due)) { upd.run(done, a.due, now, r.id); return true; } return false; },
    remove: (r) => db.prepare('DELETE FROM todos WHERE id = ?').run(r.id),
    addItem: (r) => ({ title: r.title, due: r.due, notes: r.notes }),
    snap: () => new Map(db.prepare('SELECT key, done FROM apple_state WHERE list_id = ?').all(list.id).map((x) => [x.key, x.done])),
    saveSnap: (next) => {
      db.prepare('DELETE FROM apple_state WHERE list_id = ?').run(list.id);
      const insSnap = db.prepare('INSERT INTO apple_state (list_id, key, done) VALUES (?, ?, ?)');
      for (const [k, done] of next) insSnap.run(list.id, k, done);
    },
    saveMeta: (userId, now, result) => db.prepare('UPDATE lists SET sync_user = ?, last_sync = ?, last_result = ? WHERE id = ?').run(userId, now, result, list.id),
  };
}

// Einkaufsliste: Titel in Erinnerungen = „2 l Milch“. Was in Erinnerungen getippt wird, wird in
// Menge, Einheit und Name zerlegt. Der Titel, unter dem ein Artikel in Erinnerungen steht, wird in
// shopping.apple_title gemerkt, damit spätere Mengenänderungen im Dashboard ihn nicht „umbenennen“.
const fmtNum = (v) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(v < 10 ? 2 : 1)).replace('.', ','));
export function shopTitle(s) {
  if (s.amount == null) return s.unit ? `${s.unit} ${s.name}` : s.name;
  let v = Number(s.amount);
  let unit = s.unit;
  if (unit === 'g' && v >= 1000) { v /= 1000; unit = 'kg'; }
  if (unit === 'ml' && v >= 1000) { v /= 1000; unit = 'l'; }
  return [fmtNum(v), unit, s.name].filter(Boolean).join(' ');
}
export const shopConfig = () => db.prepare('SELECT * FROM apple_shopping WHERE id = 1').get();

function shoppingTarget() {
  const cfg = shopConfig();
  const ins = db.prepare('INSERT INTO shopping (name, amount, unit, category, checked, source, apple_title) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const setChecked = db.prepare('UPDATE shopping SET checked = ? WHERE id = ?');
  return {
    name: 'Einkaufsliste',
    resetHint: 'im Dashboard unter Einkauf → Apple Erinnerungen „Zurücksetzen“ tippen',
    meta: cfg,
    topics: ['shopping'],
    importDoneNew: false, // alte, längst gekaufte Erinnerungen nicht als „im Wagen“ übernehmen
    rows: () => db.prepare('SELECT * FROM shopping ORDER BY id').all().map((s) => ({ row: s, title: s.apple_title || shopTitle(s), done: !!s.checked })),
    insert: (a) => {
      const p = parseIngredientLine(a.title);
      const n = normUnit(p.amount, p.unit);
      ins.run(p.name, n.amount ?? null, n.unit ?? null, categorize(p.name), a.done ? 1 : 0, 'apple', a.title);
    },
    update: (r, done) => { if (done !== (r.checked ? 1 : 0)) { setChecked.run(done, r.id); return true; } return false; },
    remove: (r) => db.prepare('DELETE FROM shopping WHERE id = ?').run(r.id),
    addItem: (r) => {
      const title = r.apple_title || shopTitle(r);
      if (!r.apple_title) db.prepare('UPDATE shopping SET apple_title = ? WHERE id = ?').run(title, r.id);
      return { title, due: null, notes: null };
    },
    snap: () => new Map(db.prepare('SELECT key, done FROM apple_shop_state').all().map((x) => [x.key, x.done])),
    saveSnap: (next) => {
      db.prepare('DELETE FROM apple_shop_state').run();
      const insSnap = db.prepare('INSERT INTO apple_shop_state (key, done) VALUES (?, ?)');
      for (const [k, done] of next) insSnap.run(k, done);
    },
    saveMeta: (userId, now, result) => db.prepare('UPDATE apple_shopping SET sync_user = ?, last_sync = ?, last_result = ? WHERE id = 1').run(userId, now, result),
  };
}

export function targetFor(user, appleName) {
  const cfg = shopConfig();
  if (cfg?.apple_list && cfg.apple_list.toLowerCase() === appleName.toLowerCase()) return shoppingTarget();
  return todoTarget(user, appleName);
}

export function syncList(user, body) {
  const appleName = String(body.list || '').trim();
  if (!appleName) throw Object.assign(new Error('Feld "list" fehlt (Name der Liste in Erinnerungen)'), { status: 400 });
  const now = new Date().toISOString();
  const t = targetFor(user, appleName);

  if (t.meta.sync_user && String(t.meta.sync_user) !== String(user.id)) {
    const other = db.prepare('SELECT name FROM users WHERE id = ?').get(t.meta.sync_user);
    throw Object.assign(new Error(`„${t.name}“ wird schon über das iPhone von ${other?.name || 'jemand anderem'} synchronisiert.`), { status: 409 });
  }

  const apple = new Map();
  for (const it of parseItems(body.items)) if (!apple.has(key(it.title))) apple.set(key(it.title), it);
  const snap = t.snap();
  if (!apple.size && snap.size) {
    // Eine verbundene Liste ist praktisch nie komplett leer (erledigte bleiben stehen). Meist findet der
    // Kurzbefehl die Liste nicht. Dann lieber nichts tun, statt alles im Dashboard zu löschen.
    throw Object.assign(new Error(`Der Kurzbefehl hat keine Erinnerungen aus „${appleName}“ geschickt. Im Kurzbefehl bei „Erinnerungen suchen“ und „Erinnerung hinzufügen“ die Liste prüfen. Ist die Liste wirklich leer: ${t.resetHint}.`), { status: 422 });
  }
  const dash = new Map();
  for (const r of t.rows()) if (!dash.has(key(r.title))) dash.set(key(r.title), r);

  // done_at / open_at / remove_at: Positionsnummer → Titel. Der Kurzbefehl geht seine Liste noch
  // einmal durch und prüft pro Position nur „hat einen beliebigen Wert“ – kein Textvergleich,
  // keine Suche per Titel. ops (Position → "complete" | "uncomplete" | "remove") bleibt für ältere
  // Kurzbefehle erhalten.
  const out = { add: [], add_items: [], complete: [], uncomplete: [], remove: [], ops: {}, done_at: {}, open_at: {}, remove_at: {} };
  const stats = { created: 0, updated: 0, deleted: 0 };
  // Snapshot = was Apple zuletzt gemeldet hat. Aktionen, die im Kurzbefehl scheitern, werden dadurch
  // beim nächsten Abgleich wiederholt, statt im Dashboard rückgängig gemacht zu werden.
  const next = new Map();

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
        if (t.update(d.row, done, a, now)) stats.updated++;
        next.set(k, aDone);
      } else if (a) {
        if (s !== undefined) { // im Dashboard gelöscht → in Apple löschen (bleibt im Snapshot, bis Apple es nicht mehr meldet)
          out.remove.push(a.title); out.ops[a.idx] = 'remove'; out.remove_at[a.idx] = a.title; next.set(k, a.done ? 1 : 0);
        } else if (!a.done || t.importDoneNew) {
          t.insert(a, now); stats.created++; next.set(k, a.done ? 1 : 0);
        }
      } else if (d) {
        if (s !== undefined) { t.remove(d.row); stats.deleted++; } // in Apple gelöscht
        // Neu im Dashboard → in Apple anlegen. Erst in den Snapshot, wenn Apple den Eintrag zurückmeldet.
        // Erledigte Dashboard-Einträge, die Apple nie kannte, werden nicht nachgetragen.
        else if (!d.done) { const item = t.addItem(d.row); out.add.push(item.title); out.add_items.push(item); }
      }
    }
    t.saveSnap(next);
    const result = { ...stats, add: out.add.length, complete: out.complete.length, uncomplete: out.uncomplete.length, remove: out.remove.length, seen: apple.size };
    t.saveMeta(String(user.id), now, JSON.stringify(result));
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { list: t.name, apple_list: appleName, ...out, stats, topics: t.topics };
}

// Muss VOR crud('shopping') registriert werden, sonst fängt /api/shopping/:id die Anfragen ab.
export function registerShoppingApple(app, { wrap, broadcast }) {
  // Verbindung der Einkaufsliste (nur im Dashboard, hinter dem App-Passwort)
  app.get('/api/shopping/apple', wrap(() => shopConfig()));
  app.patch('/api/shopping/apple', wrap((req) => {
    const name = String(req.body?.apple_list || '').trim() || null;
    if (name !== (shopConfig().apple_list || null)) {
      db.prepare('UPDATE apple_shopping SET apple_list = ?, sync_user = NULL, last_sync = NULL, last_result = NULL WHERE id = 1').run(name);
      db.prepare('DELETE FROM apple_shop_state').run();
    }
    if (req.body && 'apple_list_id' in req.body) db.prepare('UPDATE apple_shopping SET apple_list_id = ? WHERE id = 1').run(normalizeListId(req.body.apple_list_id));
    broadcast('shopping', null);
    return shopConfig();
  }));
  app.patch('/api/shopping/apple-reset', wrap(() => {
    db.prepare('UPDATE apple_shopping SET sync_user = NULL, last_sync = NULL, last_result = NULL WHERE id = 1').run();
    db.prepare('DELETE FROM apple_shop_state').run();
    broadcast('shopping', null);
    return shopConfig();
  }));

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

  // Verbindungstest für den Kurzbefehl. apple_lists: alle Erinnerungen-Listen, für die dieser
  // Schlüssel einen Kurzbefehl braucht (eigene und gemeinsame To-do-Listen, Einkaufsliste), außer
  // denen, die schon über das iPhone des anderen abgeglichen werden. Nutzt scripts/sign-shortcuts.mjs.
  app.get('/api/sync/apple', auth, run((req) => {
    const me = String(req.syncUser.id);
    const free = (syncUser) => !syncUser || String(syncUser) === me;
    const todo = db.prepare('SELECT name, apple_list, apple_list_id, shared, owner, sync_user FROM lists WHERE apple_list IS NOT NULL ORDER BY pos, id').all()
      .filter((l) => free(l.sync_user) && (l.shared || String(l.owner) === me || String(l.sync_user) === me))
      .map((l) => ({ kind: 'todo', name: l.name, apple_list: l.apple_list, apple_list_id: l.apple_list_id || null }));
    const shop = shopConfig();
    const shopping = shop?.apple_list && free(shop.sync_user) ? [{ kind: 'shopping', name: 'Einkaufsliste', apple_list: shop.apple_list, apple_list_id: shop.apple_list_id || null }] : [];
    return {
      ok: true,
      user: req.syncUser.name,
      lists: db.prepare('SELECT name, apple_list, shared FROM lists WHERE sync_user = ? OR (owner = ? AND apple_list IS NOT NULL)').all(me, me),
      apple_lists: [...todo, ...shopping],
    };
  }));

  // Das Signier-Skript für den Mac (enthält nichts Geheimes, deshalb ohne Schlüssel abrufbar):
  //   curl -fsSL https://DEINE-DOMAIN/api/sync/apple/sign-shortcuts.mjs | node --input-type=module - --url … --token …
  app.get('/api/sync/apple/sign-shortcuts.mjs', (req, res) => {
    res.set('Content-Type', 'text/javascript; charset=utf-8');
    res.set('Cache-Control', 'no-store');
    res.sendFile(SIGN_SCRIPT);
  });

  // Fertiger Kurzbefehl für eine Liste, Adresse und Schlüssel schon eingetragen (unsigniert).
  // GET /api/sync/apple/shortcut?list=<Name in Erinnerungen>[&list_id=<iCloud-ID>]
  // Schlüssel als „Authorization: Bearer …“ (oder &token= für den Download-Link im Browser).
  app.get('/api/sync/apple/shortcut', auth, run((req, res) => {
    const list = String(req.query.list || '').trim();
    if (!list) throw Object.assign(new Error('Parameter "list" fehlt'), { status: 400 });
    const rawId = String(req.query.list_id || '').trim();
    const listId = rawId ? normalizeListId(rawId) : null;
    if (rawId && !listId) throw Object.assign(new Error('Parameter "list_id" ist keine gültige iCloud-ID'), { status: 400 });
    const proto = (req.get('x-forwarded-proto') || req.protocol).split(',')[0].trim();
    const host = req.get('x-forwarded-host') || req.get('host');
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '') || req.query.token;
    const { xml } = buildShortcut({ list, url: `${proto}://${host}/api/sync/apple`, token, listId });
    const file = `${list.replace(/[\\/:*?"<>|]/g, '-')}.shortcut`;
    res.set('Content-Type', 'application/octet-stream');
    res.set('Content-Disposition', `attachment; filename="shortcut.shortcut"; filename*=UTF-8''${encodeURIComponent(file)}`);
    res.set('Cache-Control', 'no-store');
    res.send(xml);
  }));

  // Eigentlicher Abgleich: {list: "Name in Erinnerungen", items: [{title, done, due}]}
  app.post('/api/sync/apple', auth, run((req) => {
    const { topics, ...result } = syncList(req.syncUser, req.body || {});
    for (const t of topics) broadcast(t, null);
    return result;
  }));
}
