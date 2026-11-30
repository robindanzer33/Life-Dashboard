// Anruf / Videoanruf zwischen euch beiden (Gegenstück zu server/call.js).
//
// Ein Kanal wie bei Discord: Man betritt ihn allein, der andere kommt dazu. Wer neu dazukommt,
// schickt das WebRTC-Angebot an den, der schon wartet. Ton und Bild laufen direkt zwischen den
// Geräten, der Server reicht nur die Signale weiter.
//
// Wichtig fürs Einschlafen: Nach dem Auflegen (von Hand oder per Schlaf-Timer) wird ALLES
// freigegeben – Mikrofon, Kamera, Verbindung, Wake Lock. Der Gute-Nacht-Bildschirm ist ein
// stilles Bild ohne Video oder Ton, das iPhone geht danach wie gewohnt in den Ruhezustand.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Phone, PhoneOff, Video, VideoOff, Mic, MicOff, Moon, ChevronDown, Timer, X, AlertTriangle, Maximize2 } from 'lucide-react';
import { api, CLIENT_ID, haptic } from './lib.js';
import { Avatar } from './ui.jsx';
import Mascot, { SleepingPair } from './Mascot.jsx';

const CallCtx = createContext(null);
export const useCall = () => useContext(CallCtx);

export const TIMER_OPTIONS = [1, 5, 15, 30, 45, 60, 90];
const pad = (n) => String(n).padStart(2, '0');
export const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
};
const timeOfDay = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

// Bildschirm während des Anrufs wach halten (sonst schläft das iPhone ein und der Anruf bricht ab)
function useWakeLock(active) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return undefined;
    let lock = null;
    let gone = false;
    const get = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch { /* nicht erlaubt */ } };
    const vis = () => { if (document.visibilityState === 'visible' && !gone) get(); };
    get();
    document.addEventListener('visibilitychange', vis);
    return () => { gone = true; document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => {}); lock = null; };
  }, [active]);
}

export function CallProvider({ me, other, toast, children }) {
  const [server, setServer] = useState({ members: [], timer_end: null, started_at: null });
  const [phase, setPhase] = useState('idle'); // idle | joining | in
  const [conn, setConn] = useState('new'); // Zustand der Verbindung zum anderen
  const [local, setLocal] = useState(null); // eigener MediaStream (für die Vorschau)
  const [remote, setRemote] = useState(null); // MediaStream des anderen
  const [muted, setMuted] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [open, setOpen] = useState(true); // Vollbild statt kleiner Leiste
  const [dim, setDim] = useState(false);
  const [goodnight, setGoodnight] = useState(false);
  const [, tick] = useState(0);

  const offset = useRef(0); // Serverzeit − Gerätezeit
  const pcRef = useRef(null);
  const localRef = useRef(null);
  const queued = useRef([]); // ICE-Kandidaten, die vor der Beschreibung ankamen
  const iceRef = useRef(null);
  const phaseRef = useRef('idle');
  const serverRef = useRef(server);
  phaseRef.current = phase;
  serverRef.current = server;
  const meId = me ? String(me.id) : null;

  const now = () => Date.now() + offset.current;
  const signal = (to, data) => api.post('/call/signal', { to, data }).catch(() => {});

  // ---- Aufräumen: alles freigeben, damit nichts mehr läuft ----------------------------
  const closePeer = useCallback(() => {
    const pc = pcRef.current;
    pcRef.current = null;
    queued.current = [];
    if (pc) { pc.onicecandidate = null; pc.ontrack = null; pc.onconnectionstatechange = null; try { pc.close(); } catch { /* schon zu */ } }
    setRemote((r) => { r?.getTracks().forEach((t) => t.stop()); return null; });
    setConn('new');
  }, []);
  const hangup = useCallback((post = true) => {
    closePeer();
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    setLocal(null);
    setCamOn(false); setMuted(false); setDim(false); setOpen(true);
    setPhase('idle');
    if (post) fetch('/api/call/leave', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Client': CLIENT_ID, 'X-User': meId || '' }, body: '{}' }).catch(() => {});
  }, [closePeer, meId]);

  // ---- WebRTC -------------------------------------------------------------------------
  const iceServers = async () => {
    if (!iceRef.current) iceRef.current = await api.get('/call/config').then((c) => c.iceServers).catch(() => []);
    return iceRef.current;
  };
  const attachLocal = (pc) => {
    const stream = localRef.current;
    const audio = stream?.getAudioTracks()[0] || null;
    const video = stream?.getVideoTracks()[0] || null;
    for (const tr of pc.getTransceivers()) {
      const kind = tr.receiver.track?.kind;
      if (kind !== 'audio' && kind !== 'video') continue;
      tr.direction = 'sendrecv';
      tr.sender.replaceTrack(kind === 'audio' ? audio : video).catch(() => {});
    }
  };
  const makePeer = async (peer, initiator) => {
    closePeer();
    const pc = new RTCPeerConnection({ iceServers: await iceServers() });
    pc.peer = peer;
    pc.initiator = initiator;
    pcRef.current = pc;
    const stream = new MediaStream();
    setRemote(stream);
    pc.onicecandidate = (e) => { if (e.candidate) signal(peer, { candidate: e.candidate.toJSON() }); };
    pc.ontrack = (e) => {
      if (!stream.getTracks().includes(e.track)) stream.addTrack(e.track);
      setRemote(new MediaStream(stream.getTracks()));
      e.track.onunmute = () => setRemote(new MediaStream(stream.getTracks()));
      e.track.onmute = () => setRemote(new MediaStream(stream.getTracks()));
    };
    pc.onconnectionstatechange = () => {
      setConn(pc.connectionState);
      if (pc.connectionState === 'connected') haptic('success');
      // Netz gewechselt / Verbindung weg: der Anrufer startet neu
      if (pc.connectionState === 'failed' && pc.initiator && pcRef.current === pc) offer(pc, true);
    };
    return pc;
  };
  const offer = async (pc, iceRestart = false) => {
    const o = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
    await pc.setLocalDescription(o);
    signal(pc.peer, { sdp: pc.localDescription.toJSON() });
  };
  const call = async (peer) => {
    const pc = await makePeer(peer, true);
    const stream = localRef.current;
    pc.addTransceiver(stream.getAudioTracks()[0] || 'audio', { direction: 'sendrecv', streams: [stream] });
    pc.addTransceiver(stream.getVideoTracks()[0] || 'video', { direction: 'sendrecv', streams: [stream] });
    await offer(pc);
  };
  const flush = async (pc) => {
    const list = queued.current; queued.current = [];
    for (const c of list) await pc.addIceCandidate(c).catch(() => {});
  };
  const onSignal = async (from, data) => {
    if (phaseRef.current !== 'in') return;
    try {
      if (data.sdp?.type === 'offer') {
        let pc = pcRef.current;
        if (!pc || pc.peer !== from) pc = await makePeer(from, false);
        await pc.setRemoteDescription(data.sdp);
        attachLocal(pc);
        await pc.setLocalDescription(await pc.createAnswer());
        signal(from, { sdp: pc.localDescription.toJSON() });
        await flush(pc);
      } else if (data.sdp?.type === 'answer') {
        const pc = pcRef.current;
        if (pc && pc.peer === from && pc.signalingState === 'have-local-offer') { await pc.setRemoteDescription(data.sdp); await flush(pc); }
      } else if (data.candidate) {
        const pc = pcRef.current;
        if (pc && pc.peer === from && pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
        else queued.current.push(data.candidate);
      }
    } catch (err) {
      console.warn('Anruf-Signal', err);
    }
  };

  // ---- Ereignisse vom Server ----------------------------------------------------------
  const handlers = useRef({});
  handlers.current = {
    state: (s) => {
      offset.current = s.now - Date.now();
      const prevPeer = serverRef.current.members.find((m) => m.user !== meId);
      const peer = s.members.find((m) => m.user !== meId);
      setServer(s);
      // Der andere war kurz weg (Funkloch) und ist zurück: als Anrufer neu verbinden
      const pc = pcRef.current;
      if (phaseRef.current === 'in' && pc?.initiator && prevPeer?.away && peer && !peer.away && pc.connectionState !== 'connected') offer(pc, true).catch(() => {});
      // Ich bin nicht mehr drin (Server neu gestartet, zu lange offline …)
      if (phaseRef.current === 'in' && !s.members.some((m) => m.user === meId)) {
        const prev = serverRef.current;
        hangup(false);
        if (prev.timer_end && now() >= prev.timer_end - 2000) setGoodnight(true);
        else toast('Anruf beendet', PhoneOff);
      }
    },
    'peer-joined': () => { if (phaseRef.current === 'in') closePeer(); }, // gleich kommt sein Angebot
    'peer-left': () => closePeer(),
    signal: (m) => onSignal(m.from, m.data),
    ended: (m) => {
      if (phaseRef.current === 'idle') return;
      hangup(false);
      if (m.reason === 'timer') { setGoodnight(true); haptic('success'); } else if (m.reason === 'elsewhere') toast('Auf einem anderen Gerät beigetreten', Phone);
    },
  };
  useEffect(() => {
    if (!meId) return undefined;
    const es = new EventSource(`/api/call/events?user=${encodeURIComponent(meId)}&client=${encodeURIComponent(CLIENT_ID)}`);
    es.onmessage = (e) => { const m = JSON.parse(e.data); handlers.current[m.type]?.(m); };
    return () => es.close();
  }, [meId]);

  // Beim Schließen der Seite den Kanal verlassen
  useEffect(() => {
    const bye = () => { if (phaseRef.current !== 'idle') hangup(true); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, [hangup]);

  // Sekundentakt nur während des Anrufs (Dauer, Countdown). Fallback, falls „ended“ nicht ankommt.
  useEffect(() => {
    if (phase !== 'in') return undefined;
    const id = setInterval(() => {
      tick((n) => n + 1);
      const end = serverRef.current.timer_end;
      if (end && now() > end + 4000) { hangup(true); setGoodnight(true); }
    }, 1000);
    return () => clearInterval(id);
  }, [phase, hangup]);

  useWakeLock(phase === 'in');

  // ---- Aktionen -----------------------------------------------------------------------
  const join = async (video = false) => {
    if (phaseRef.current !== 'idle' || !meId) return;
    haptic('success');
    setPhase('joining'); setGoodnight(false); setOpen(true);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: video ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
      });
    } catch (err) {
      setPhase('idle');
      toast(err?.name === 'NotAllowedError' ? 'Mikrofon/Kamera nicht erlaubt' : 'Mikrofon nicht verfügbar', AlertTriangle);
      return;
    }
    localRef.current = stream;
    setLocal(stream); setCamOn(video); setMuted(false);
    try {
      const s = await api.post('/call/join', { video });
      offset.current = s.now - Date.now();
      setServer(s);
      setPhase('in');
      phaseRef.current = 'in';
      const peer = s.members.find((m) => m.user !== meId);
      if (peer) await call(peer.user);
    } catch (err) {
      hangup(false);
      toast(err.message || 'Beitreten fehlgeschlagen', AlertTriangle);
    }
  };
  const toggleMute = () => {
    const t = localRef.current?.getAudioTracks()[0];
    if (!t) return;
    t.enabled = muted;
    setMuted(!muted); haptic();
    api.post('/call/media', { muted: !muted }).catch(() => {});
  };
  const toggleCam = async () => {
    const stream = localRef.current;
    if (!stream) return;
    haptic();
    const vt = () => pcRef.current?.getTransceivers().find((tr) => tr.receiver.track?.kind === 'video');
    if (camOn) {
      stream.getVideoTracks().forEach((t) => { t.stop(); stream.removeTrack(t); });
      await vt()?.sender.replaceTrack(null).catch(() => {});
      setCamOn(false);
    } else {
      try {
        const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
        const track = v.getVideoTracks()[0];
        stream.addTrack(track);
        await vt()?.sender.replaceTrack(track).catch(() => {});
        setCamOn(true);
      } catch { toast('Kamera nicht verfügbar', AlertTriangle); return; }
    }
    setLocal(new MediaStream(stream.getTracks()));
    api.post('/call/media', { video: !camOn }).catch(() => {});
  };
  const setTimer = (minutes) => { haptic(); api.post('/call/timer', { minutes }).then(setServer).catch((e) => toast(e.message, AlertTriangle)); };

  const others = server.members.filter((m) => m.user !== meId);
  const value = {
    phase, server, conn, local, remote, muted, camOn, open, dim, goodnight, others, other, me,
    now, join, hangup: () => { haptic('heavy'); hangup(true); }, toggleMute, toggleCam, setTimer,
    setOpen, setDim, closeGoodnight: () => setGoodnight(false),
  };
  return (
    <CallCtx.Provider value={value}>
      {children}
      <CallLayer />
    </CallCtx.Provider>
  );
}

// ---------- Oberfläche ------------------------------------------------------------------

function Media({ stream, muted, mirror, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    el.srcObject = stream || null;
    if (stream) el.play?.().catch(() => {});
    return () => { el.srcObject = null; };
  }, [stream]);
  return <video ref={ref} className={className} autoPlay playsInline muted={muted} style={mirror ? { transform: 'scaleX(-1)' } : undefined} />;
}
function RemoteAudio({ stream }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    el.srcObject = stream || null;
    if (stream) el.play?.().catch(() => {});
    return () => { el.srcObject = null; };
  }, [stream]);
  return <audio ref={ref} autoPlay />;
}

function CallLayer() {
  const c = useCall();
  return createPortal(
    <>
      {c.phase !== 'idle' && c.remote && <RemoteAudio stream={c.remote} />}
      <AnimatePresence>{c.phase !== 'idle' && c.open && <CallScreen key="call" />}</AnimatePresence>
      <AnimatePresence>{c.goodnight && <GoodNight key="gn" onClose={c.closeGoodnight} />}</AnimatePresence>
      <CallBar />
    </>,
    document.body
  );
}

// Kleine Leiste oben: „Im Anruf …“ (minimiert) oder „Jana ist im Kanal · Beitreten“
function CallBar() {
  const c = useCall();
  const peer = c.others[0];
  const show = (c.phase === 'in' && !c.open) || (c.phase === 'idle' && peer && !c.goodnight);
  if (!show) return null;
  const inCall = c.phase === 'in';
  return (
    <motion.div className="call-bar" initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
      <span className="call-dot" />
      {inCall
        ? <button className="grow call-bar-text" onClick={() => c.setOpen(true)}>{peer ? `Im Anruf mit ${c.other?.name || '…'}` : 'Im Kanal, allein'} · {clock(c.now() - (c.server.started_at || c.now()))}</button>
        : <span className="grow call-bar-text">{c.other?.name || 'Jemand'} ist im Kanal</span>}
      {inCall
        ? <button className="call-bar-btn" onClick={() => c.setOpen(true)} aria-label="Anruf öffnen"><Maximize2 size={16} /></button>
        : <>
          <button className="call-bar-btn" onClick={() => c.join(false)} aria-label="Beitreten"><Phone size={16} /></button>
          <button className="call-bar-btn" onClick={() => c.join(true)} aria-label="Mit Video beitreten"><Video size={16} /></button>
        </>}
    </motion.div>
  );
}

function CallScreen() {
  const c = useCall();
  const peerState = c.others[0];
  const peerVideo = peerState?.video && c.remote?.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted);
  const status = c.phase === 'joining' ? 'Verbinde…'
    : !peerState ? `Warte auf ${c.other?.name || 'den anderen'}…`
      : peerState.away ? `${c.other?.name} hat gerade kein Netz…`
        : c.conn === 'connected' ? clock(c.now() - (c.server.started_at || c.now()))
          : c.conn === 'failed' ? 'Verbindung klappt nicht…' : 'Verbinde…';
  const end = c.server.timer_end;
  const [pick, setPick] = useState(false);
  return (
    <motion.div className="call-screen" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} transition={{ duration: 0.2 }}>
      <div className="call-top">
        <button className="call-icon" onClick={() => c.setOpen(false)} aria-label="Minimieren"><ChevronDown size={22} /></button>
        <div className="grow" style={{ textAlign: 'center' }}>
          <div className="call-title">Unser Kanal</div>
          <div className="call-status">{status}</div>
        </div>
        <button className="call-icon" onClick={() => { haptic(); c.setDim(true); }} aria-label="Bildschirm abdunkeln"><Moon size={20} /></button>
      </div>

      <div className="call-stage">
        {peerVideo
          ? <Media stream={c.remote} muted className="call-remote" />
          : peerState
            ? <div className={`call-avatar ${c.conn === 'connected' ? 'live' : ''}`}><Avatar user={c.other} size={128} />{peerState.muted && <span className="call-muted"><MicOff size={16} /></span>}</div>
            : <div className="call-wait"><Mascot who="both" size={86} mood="calm" /></div>}
        {c.camOn && c.local && <Media stream={c.local} muted mirror className="call-self" />}
      </div>

      <div className="call-timer">
        {end && !pick ? (
          <button className="call-chip on" onClick={() => setPick(true)}><Timer size={15} /> Legt um {timeOfDay(end)} auf · noch {clock(end - c.now())}</button>
        ) : pick || !end ? (
          <div className="call-chips">
            <span className="call-chip-label"><Moon size={15} /> Schlaf-Timer</span>
            {TIMER_OPTIONS.map((m) => <button key={m} className="call-chip" onClick={() => { c.setTimer(m); setPick(false); }}>{m < 60 ? `${m} Min` : `${m / 60} Std`.replace('.5', ',5')}</button>)}
            {end && <button className="call-chip" onClick={() => { c.setTimer(null); setPick(false); }}>Aus</button>}
            {pick && <button className="call-chip" onClick={() => setPick(false)} aria-label="Schließen"><X size={14} /></button>}
          </div>
        ) : null}
      </div>

      <div className="call-controls">
        <button className={`call-btn ${c.muted ? 'off' : ''}`} onClick={c.toggleMute} aria-label={c.muted ? 'Mikrofon an' : 'Stumm'}>{c.muted ? <MicOff size={26} /> : <Mic size={26} />}</button>
        <button className={`call-btn ${c.camOn ? '' : 'off'}`} onClick={c.toggleCam} aria-label={c.camOn ? 'Kamera aus' : 'Kamera an'} disabled={c.phase !== 'in'}>{c.camOn ? <Video size={26} /> : <VideoOff size={26} />}</button>
        <button className="call-btn hang" onClick={c.hangup} aria-label="Auflegen"><PhoneOff size={28} /></button>
      </div>

      <AnimatePresence>
        {c.dim && (
          <motion.button className="call-dim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => c.setDim(false)} aria-label="Bildschirm wieder hell">
            <span>{end ? `legt in ${clock(end - c.now())} auf` : 'tippen zum Aufwecken'}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// Nach dem Schlaf-Timer: dunkelblau, die beiden schlafen aneinandergekuschelt. Bewusst ohne
// Video und Ton – nichts hält das iPhone wach.
const STARS = Array.from({ length: 34 }, (_, i) => ({ x: (i * 37) % 100, y: (i * 53) % 38, r: i % 5 === 0 ? 2.2 : 1.3, d: (i % 7) * 0.7 }));
function GoodNight({ onClose }) {
  return (
    <motion.div className="goodnight" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
      <div className="gn-sky" aria-hidden>
        {STARS.map((s, i) => <span key={i} className="gn-star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 2, height: s.r * 2, animationDelay: `${s.d}s` }} />)}
        <span className="gn-moon" />
      </div>
      <div className="gn-body">
        <SleepingPair size={320} />
        <h1>Gute Nacht</h1>
        <p>Der Anruf ist beendet. Schlaft gut, ihr zwei.</p>
        <button className="gn-close" onClick={() => { haptic(); onClose(); }}>Schließen</button>
      </div>
    </motion.div>
  );
}

// Karte im Beziehung-Tab
export function CallCard() {
  const c = useCall();
  if (!c) return null;
  const peer = c.others[0];
  const inCall = c.phase !== 'idle';
  return (
    <div className="card call-card" style={{ marginBottom: 14 }}>
      <div className="row" style={{ alignItems: 'center' }}>
        <span className="tiny-ico" style={{ width: 44, height: 44, borderRadius: 14 }}><Phone size={21} /></span>
        <div className="grow">
          <h3>Unser Kanal</h3>
          <p className="muted tiny bold">
            {inCall ? (peer ? `Du telefonierst mit ${c.other?.name}` : `Du wartest auf ${c.other?.name || 'den anderen'}`)
              : peer ? <><span className="call-dot" /> {c.other?.name} ist im Kanal und wartet</> : 'Einfach beitreten, der andere kommt dazu. Mit Schlaf-Timer.'}
          </p>
        </div>
      </div>
      <div className="row" style={{ marginTop: 12, gap: 8 }}>
        {inCall
          ? <button className="btn block" onClick={() => c.setOpen(true)}><Phone size={18} strokeWidth={2.6} /> Zum Anruf</button>
          : <>
            <button className="btn block" onClick={() => c.join(false)}><Phone size={18} strokeWidth={2.6} /> {peer ? 'Beitreten' : 'Anrufen'}</button>
            <button className="btn soft block" onClick={() => c.join(true)}><Video size={18} strokeWidth={2.6} /> Video</button>
          </>}
      </div>
    </div>
  );
}
