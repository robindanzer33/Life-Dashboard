// Kalender-Import: .ics-Dateien und abonnierte Kalender-URLs (iCloud, Google, Outlook …)
import ical from 'node-ical';
import { db } from './db.js';

const pad = (n) => String(n).padStart(2, '0');
const localDT = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const localD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const txt = (v) => (v == null ? null : typeof v === 'object' ? (v.val ?? null) : String(v));

export function eventsFromIcs(text) {
  const data = ical.sync.parseICS(text);
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 6, 1);
  const to = new Date(now.getFullYear() + 1, now.getMonth() + 1, 1);
  const out = [];
  for (const ev of Object.values(data)) {
    if (ev.type !== 'VEVENT' || !ev.start) continue;
    const allDay = ev.datetype === 'date' || ev.start.dateOnly === true;
    const dur = ev.end ? ev.end - ev.start : allDay ? 86400000 : 3600000;
    let starts = [ev.start];
    if (ev.rrule) {
      try {
        starts = ev.rrule.between(from, to, true);
      } catch { starts = [ev.start]; }
      const ex = ev.exdate ? Object.keys(ev.exdate) : [];
      starts = starts.filter((s) => !ex.includes(localD(s)) && !ex.includes(s.toISOString()));
    } else if (ev.start < from) continue;

    for (const s of starts) {
      const e = new Date(s.getTime() + dur);
      out.push({
        uid: `${ev.uid || txt(ev.summary)}@${s.toISOString()}`,
        title: txt(ev.summary) || 'Termin',
        start: allDay ? localD(s) : localDT(s),
        end: allDay ? localD(new Date(e.getTime() - 86400000)) : localDT(e),
        all_day: allDay ? 1 : 0,
        location: txt(ev.location),
        notes: txt(ev.description),
      });
    }
  }
  return out;
}

const insert = () => db.prepare(
  'INSERT INTO events (title, start, end, all_day, location, notes, owner, feed_id, uid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
);

export function importIcsText(text, owner = 'both') {
  const evs = eventsFromIcs(text);
  const exists = db.prepare('SELECT 1 FROM events WHERE uid = ? AND feed_id IS NULL');
  const ins = insert();
  let n = 0;
  for (const e of evs) {
    if (exists.get(e.uid)) continue;
    ins.run(e.title, e.start, e.end, e.all_day, e.location, e.notes, owner, null, e.uid);
    n++;
  }
  return n;
}

export async function syncFeed(feed) {
  try {
    const url = feed.url.replace(/^webcals?:\/\//i, 'https://');
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const evs = eventsFromIcs(await r.text());
    db.exec('BEGIN');
    db.prepare('DELETE FROM events WHERE feed_id = ?').run(feed.id);
    const ins = insert();
    for (const e of evs) ins.run(e.title, e.start, e.end, e.all_day, e.location, e.notes, feed.owner || 'both', feed.id, e.uid);
    db.prepare('UPDATE feeds SET last_sync = ?, last_error = NULL WHERE id = ?').run(new Date().toISOString(), feed.id);
    db.exec('COMMIT');
    return evs.length;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* keine offene Transaktion */ }
    db.prepare('UPDATE feeds SET last_error = ? WHERE id = ?').run(String(err.message || err), feed.id);
    throw err;
  }
}

export async function syncAllFeeds() {
  for (const f of db.prepare('SELECT * FROM feeds').all()) {
    try { await syncFeed(f); } catch { /* Fehler steht am Feed */ }
  }
}
