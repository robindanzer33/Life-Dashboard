// Anruf / Videoanruf zwischen euch beiden – wie ein Sprachkanal bei Discord:
// Man betritt den Kanal auch allein, der andere kommt dazu, wann er will.
//
// Der Server vermittelt nur (Signalisierung über Server-Sent Events). Ton und Bild laufen per
// WebRTC direkt von Gerät zu Gerät. Hinter strengen Mobilfunk-NATs klappt das nur mit einem
// TURN-Server (TURN_URL/TURN_USERNAME/TURN_CREDENTIAL in .env, siehe .env.example).
//
// Zustand liegt nur im Speicher: Ein Neustart des Servers beendet einen laufenden Anruf.
// Schlaf-Timer: Ist er abgelaufen, wirft der Server alle aus dem Kanal (event „ended“), die
// Geräte legen auf, geben Mikrofon/Kamera frei und zeigen den Gute-Nacht-Bildschirm.

const GRACE_MS = 30_000; // so lange darf die Verbindung eines Teilnehmers weg sein (z. B. Funkloch)
const MAX_TIMER_MIN = 12 * 60;

const streams = new Map(); // client → { res, user }
const members = new Map(); // user → { client, video, muted, joined_at, lost_at }
let call = { started_at: null, timer_end: null, timer_by: null };
let timerHandle = null;
let sweepHandle = null;

const userOf = (req) => String(req.get('x-user') || req.query.user || '').trim();
const clientOf = (req) => String(req.get('x-client') || req.query.client || '').trim();

function snapshot() {
  return {
    type: 'state',
    now: Date.now(),
    members: [...members].map(([user, m]) => ({ user, video: !!m.video, muted: !!m.muted, joined_at: m.joined_at, away: !!m.lost_at })),
    started_at: call.started_at,
    timer_end: call.timer_end,
    timer_by: call.timer_by,
  };
}
const send = (res, msg) => res.write(`data: ${JSON.stringify(msg)}\n\n`);
function publish() {
  const s = snapshot();
  for (const { res } of streams.values()) send(res, s);
}
function sendToUser(user, msg) {
  const m = members.get(user);
  const s = m && streams.get(m.client);
  if (s) send(s.res, msg);
  return !!s;
}

function resetIfEmpty() {
  if (members.size) return;
  call = { started_at: null, timer_end: null, timer_by: null };
  clearTimeout(timerHandle); timerHandle = null;
}
function removeMember(user, reason) {
  const m = members.get(user);
  if (!m) return;
  members.delete(user);
  const s = streams.get(m.client);
  if (s && reason) send(s.res, { type: 'ended', reason });
  resetIfEmpty();
}

// Schlaf-Timer abgelaufen: alle raus
function endByTimer() {
  timerHandle = null;
  for (const user of [...members.keys()]) removeMember(user, 'timer');
  resetIfEmpty();
  publish();
}
function scheduleTimer() {
  clearTimeout(timerHandle); timerHandle = null;
  if (call.timer_end) timerHandle = setTimeout(endByTimer, Math.max(0, call.timer_end - Date.now()));
}

// Wer seine Verbindung länger als GRACE_MS verloren hat, fliegt raus
function sweep() {
  let changed = false;
  for (const [user, m] of members) {
    if (m.lost_at && Date.now() - m.lost_at > GRACE_MS) { members.delete(user); changed = true; }
  }
  if (changed) { resetIfEmpty(); publish(); }
}

export function iceServers() {
  const list = (process.env.STUN_URLS || 'stun:stun.cloudflare.com:3478,stun:stun.l.google.com:19302')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const servers = list.length ? [{ urls: list }] : [];
  if (process.env.TURN_URL) {
    servers.push({
      urls: process.env.TURN_URL.split(',').map((s) => s.trim()).filter(Boolean),
      username: process.env.TURN_USERNAME || '',
      credential: process.env.TURN_CREDENTIAL || '',
    });
  }
  return servers;
}

export function registerCall(app, { wrap }) {
  if (!sweepHandle) { sweepHandle = setInterval(sweep, 5000); sweepHandle.unref?.(); }

  const need = (req) => {
    const user = userOf(req);
    const client = clientOf(req);
    if (!user || !client) throw Object.assign(new Error('Wer bist du? (X-User/X-Client fehlt)'), { status: 400 });
    return { user, client };
  };
  const member = (req) => {
    const { user, client } = need(req);
    const m = members.get(user);
    if (!m || m.client !== client) throw Object.assign(new Error('Du bist nicht im Anruf'), { status: 409 });
    return { user, client, m };
  };

  // Ereignisse für genau dieses Gerät: Zustand des Kanals, Signale vom anderen, „ended“
  app.get('/api/call/events', (req, res) => {
    const user = userOf(req);
    const client = clientOf(req);
    if (!user || !client) { res.status(400).end(); return; }
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 2000\n\n');
    streams.set(client, { res, user });
    const m = members.get(user);
    if (m && m.client === client && m.lost_at) { m.lost_at = null; publish(); } else send(res, snapshot());
    const ka = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ka);
      if (streams.get(client)?.res === res) streams.delete(client);
      const mm = members.get(user);
      if (mm && mm.client === client) { mm.lost_at = Date.now(); publish(); }
    });
  });

  app.get('/api/call/config', wrap(() => ({ iceServers: iceServers() })));

  // Kanal betreten. Ist man schon mit einem anderen Gerät drin, wird das andere rausgeworfen.
  app.post('/api/call/join', wrap((req) => {
    const { user, client } = need(req);
    const old = members.get(user);
    if (old && old.client !== client) {
      const s = streams.get(old.client);
      if (s) send(s.res, { type: 'ended', reason: 'elsewhere' });
    }
    if (!members.size) call = { started_at: Date.now(), timer_end: null, timer_by: null };
    members.set(user, { client, video: !!req.body?.video, muted: false, joined_at: Date.now(), lost_at: streams.has(client) ? null : Date.now() });
    // Der Neue ruft die schon Wartenden an (er schickt das Angebot)
    for (const other of members.keys()) if (other !== user) sendToUser(other, { type: 'peer-joined', user });
    publish();
    return snapshot();
  }));

  app.post('/api/call/leave', wrap((req) => {
    const user = userOf(req);
    const client = clientOf(req);
    const m = members.get(user);
    if (m && (!client || m.client === client)) {
      members.delete(user);
      for (const other of members.keys()) sendToUser(other, { type: 'peer-left', user });
      resetIfEmpty();
      publish();
    }
    return { ok: true };
  }));

  app.post('/api/call/media', wrap((req) => {
    const { m } = member(req);
    if ('video' in (req.body || {})) m.video = !!req.body.video;
    if ('muted' in (req.body || {})) m.muted = !!req.body.muted;
    publish();
    return snapshot();
  }));

  // WebRTC-Signale (Angebot, Antwort, ICE-Kandidaten) an den anderen weiterreichen
  app.post('/api/call/signal', wrap((req) => {
    const { user } = member(req);
    const to = String(req.body?.to || '');
    if (!members.has(to)) throw Object.assign(new Error('Der andere ist nicht mehr im Anruf'), { status: 409 });
    sendToUser(to, { type: 'signal', from: user, data: req.body.data });
    return { ok: true };
  }));

  // Schlaf-Timer setzen ({minutes}) oder löschen ({minutes: null})
  app.post('/api/call/timer', wrap((req) => {
    const { user } = member(req);
    const min = req.body?.minutes == null ? null : Number(req.body.minutes);
    if (min !== null && !(min > 0 && min <= MAX_TIMER_MIN)) throw Object.assign(new Error('Timer: 1 bis 720 Minuten'), { status: 400 });
    call.timer_end = min === null ? null : Date.now() + Math.round(min * 60_000);
    call.timer_by = min === null ? null : user;
    scheduleTimer();
    publish();
    return snapshot();
  }));
}

