// Beziehung: wöchentliche Dates, abwechselnd geplant.
//
// Jedes Date bekommt automatisch einen Termin im gemeinsamen Kalender (owner = 'both').
// Überraschungs-Dates: Idee, Ort und Plan sieht nur, wer plant – bis der Tag vorbei ist.
// Uhrzeit und „Dresscode & Gepäck“ sieht auch die andere Person, damit sie sich vorbereiten kann.
//
// Hinweis: Das Dashboard hat keine Logins pro Person (nur ein gemeinsames App-Passwort). Wer
// gerade schaut, schickt das Gerät im Header X-User mit. Das ist Spoiler-Schutz, kein Geheimnisschutz.
import { db } from './db.js';

db.exec(`CREATE TABLE IF NOT EXISTS dates (
  id INTEGER PRIMARY KEY,
  planner TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  time_from TEXT,
  time_to TEXT,
  location TEXT,
  details TEXT,
  prep TEXT,
  surprise INTEGER DEFAULT 0,
  done INTEGER DEFAULT 0,
  event_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
)`);

const FIELDS = ['title', 'date', 'time_from', 'time_to', 'location', 'details', 'prep', 'surprise', 'done'];
const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const viewer = (req) => String(req.get('x-user') || '');
const isHidden = (d, who) => !!d.surprise && String(d.planner) !== who && d.date >= todayYmd();

function redact(d, who) {
  if (!isHidden(d, who)) return { ...d, hidden: false };
  return { ...d, title: 'Überraschung', location: null, details: null, hidden: true };
}

const addHours = (hm, h) => {
  const [H, M] = hm.split(':').map(Number);
  const t = Math.min(H * 60 + M + h * 60, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

// Termin im gemeinsamen Kalender anlegen oder nachziehen
function syncEvent(d) {
  const planner = db.prepare('SELECT name FROM users WHERE id = ?').get(d.planner)?.name || '';
  const title = d.surprise ? `Überraschungs-Date von ${planner}` : `Date: ${d.title}`;
  const allDay = d.time_from ? 0 : 1;
  const start = allDay ? d.date : `${d.date}T${d.time_from}`;
  const end = allDay ? d.date : `${d.date}T${d.time_to || addHours(d.time_from, 2)}`;
  const notes = [
    d.prep && `Dresscode & Gepäck: ${d.prep}`,
    !d.surprise && d.details,
    `Geplant von ${planner} · Details im Tab „Beziehung“`,
  ].filter(Boolean).join('\n');
  const location = d.surprise ? null : d.location || null;
  const exists = d.event_id && db.prepare('SELECT id FROM events WHERE id = ?').get(d.event_id);
  if (exists) {
    db.prepare('UPDATE events SET title = ?, start = ?, end = ?, all_day = ?, location = ?, notes = ?, owner = ? WHERE id = ?')
      .run(title, start, end, allDay, location, notes, 'both', d.event_id);
    return d.event_id;
  }
  const r = db.prepare('INSERT INTO events (title, start, end, all_day, location, notes, owner) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(title, start, end, allDay, location, notes, 'both');
  db.prepare('UPDATE dates SET event_id = ? WHERE id = ?').run(r.lastInsertRowid, d.id);
  return r.lastInsertRowid;
}

function clean(body) {
  const o = {};
  for (const k of FIELDS) if (k in body) o[k] = body[k] === '' ? null : body[k];
  if ('surprise' in o) o.surprise = o.surprise ? 1 : 0;
  if ('done' in o) o.done = o.done ? 1 : 0;
  if (typeof o.title === 'string') o.title = o.title.trim();
  return o;
}
const one = (id) => db.prepare('SELECT * FROM dates WHERE id = ?').get(id);

export function registerDates(app, { wrap, broadcast }) {
  const changed = () => broadcast('events', null); // „dates“ verschickt die allgemeine Middleware

  app.get('/api/dates', wrap((req) => db.prepare('SELECT * FROM dates ORDER BY date DESC, id DESC').all().map((d) => redact(d, viewer(req)))));

  app.post('/api/dates', wrap((req) => {
    const o = clean(req.body || {});
    const planner = String(req.body?.planner || viewer(req));
    if (!planner) throw new Error('Wer plant? (X-User fehlt)');
    if (!o.title) throw new Error('Idee fehlt');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date || '')) throw new Error('Datum fehlt');
    const r = db.prepare(`INSERT INTO dates (planner, title, date, time_from, time_to, location, details, prep, surprise) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(planner, o.title, o.date, o.time_from ?? null, o.time_to ?? null, o.location ?? null, o.details ?? null, o.prep ?? null, o.surprise ?? 0);
    syncEvent(one(r.lastInsertRowid));
    changed();
    return redact(one(r.lastInsertRowid), viewer(req));
  }));

  app.patch('/api/dates/:id', wrap((req) => {
    const d = one(req.params.id);
    if (!d) throw new Error('Date nicht gefunden');
    const o = clean(req.body || {});
    // Ein verstecktes Überraschungs-Date kann nur, wer plant, ändern
    if (isHidden(d, viewer(req))) for (const k of Object.keys(o)) if (k !== 'done') delete o[k];
    const keys = Object.keys(o);
    if (keys.length) db.prepare(`UPDATE dates SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => o[k]), d.id);
    syncEvent(one(d.id));
    changed();
    return redact(one(d.id), viewer(req));
  }));

  app.delete('/api/dates/:id', wrap((req) => {
    const d = one(req.params.id);
    if (d?.event_id) db.prepare('DELETE FROM events WHERE id = ?').run(d.event_id);
    db.prepare('DELETE FROM dates WHERE id = ?').run(req.params.id);
    changed();
  }));
}
