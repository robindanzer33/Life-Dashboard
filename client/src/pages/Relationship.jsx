import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Heart, Plus, CalendarHeart, Clock, MapPin, Shirt, Gift, Lock, Dices, Shuffle, Sparkles, Trash2, Check as CheckIcon, ChevronDown, PartyPopper,
} from 'lucide-react';
import { useApp, Sheet, Button, Field, Toggle, Empty, Fab, Avatar, PageHead, stagger } from '../ui.jsx';
import { useData, api, haptic, burst, ymd, today, addDays, startOfWeek, fmt, relDay } from '../lib.js';
import { pickIdeas, DATE_CATEGORIES } from '../dateIdeas.js';
import Mascot, { Loader } from '../Mascot.jsx';
import { CallCard } from '../call.jsx';

// Nächster sinnvoller Date-Tag: Freitag dieser Woche, sonst heute
const defaultDay = () => {
  const fri = addDays(startOfWeek(today()), 4);
  return ymd(fri >= today() ? fri : today());
};
const timeText = (d) => (d.time_from ? `${d.time_from}${d.time_to ? `–${d.time_to}` : ''} Uhr` : 'Uhrzeit offen');

export default function Relationship() {
  const { me, users, userById } = useApp();
  const [dates, , reload] = useData('/dates', ['dates']);
  const [edit, setEdit] = useState(null);
  const [showPast, setShowPast] = useState(false);

  const mon = ymd(startOfWeek(today()));
  const sun = ymd(addDays(startOfWeek(today()), 6));
  const t = ymd(today());
  const all = dates || [];
  const thisWeek = all.filter((d) => d.date >= mon && d.date <= sun);
  const upcoming = all.filter((d) => d.date > sun).sort((a, b) => a.date.localeCompare(b.date));
  const past = all.filter((d) => d.date < mon);
  // Abwechselnd: dran ist, wer das letzte Date NICHT geplant hat
  const last = past[0];
  const turn = last ? users.find((u) => String(u.id) !== String(last.planner)) : users[0];
  const myTurn = turn && String(turn.id) === String(me?.id);

  return (
    <div className="c-red">
      <PageHead sub="Beziehung" title="Ihr zwei" actions={<Mascot who="both" size={44} mood={thisWeek.length ? 'happy' : 'calm'} />} />

      <CallCard />

      {/* Wochen-Reminder: nur solange für diese Woche noch nichts geplant ist */}
      {dates && !thisWeek.length && (
        <motion.div className="card tint row" style={{ marginBottom: 14, alignItems: 'center' }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <motion.span className="tiny-ico" style={{ width: 44, height: 44, borderRadius: 14 }} animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 1.6 }}><Heart size={22} fill="currentColor" /></motion.span>
          <div className="grow">
            <h3>{myTurn ? 'Du bist diese Woche dran!' : `Diese Woche plant ${turn?.name || '…'}`}</h3>
            <p className="muted tiny bold">{myTurn ? 'Einmal pro Woche ein Date, abwechselnd vorbereitet.' : 'Sei gespannt.'}</p>
          </div>
          {myTurn && <Button small icon={Plus} onClick={() => setEdit({})}>Planen</Button>}
        </motion.div>
      )}

      {thisWeek.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="cat-head"><span className="cat-ico"><CalendarHeart size={18} strokeWidth={2.5} /></span>Diese Woche</div>
          <div className="stack">{thisWeek.map((d, i) => <DateCard key={d.id} d={d} i={i} onOpen={() => setEdit(d)} />)}</div>
        </section>
      )}

      {upcoming.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="cat-head"><span className="cat-ico"><Sparkles size={18} strokeWidth={2.5} /></span>Demnächst</div>
          <div className="stack">{upcoming.map((d, i) => <DateCard key={d.id} d={d} i={i} onOpen={() => setEdit(d)} />)}</div>
        </section>
      )}

      <RouletteCard onPick={(idea) => setEdit({ title: idea.t, details: idea.d, prep: idea.prep, time_from: idea.from || '' })} />

      {past.length > 0 && (
        <section style={{ marginTop: 18 }}>
          <button className="cat-head" style={{ border: 0, background: 'none', cursor: 'pointer', width: '100%', padding: 0 }} onClick={() => setShowPast(!showPast)}>
            <span className="cat-ico"><Heart size={18} strokeWidth={2.5} /></span>Eure Dates<span className="badge">{past.length}</span>
            <motion.span animate={{ rotate: showPast ? 180 : 0 }} style={{ display: 'grid', marginLeft: 'auto' }}><ChevronDown size={18} /></motion.span>
          </button>
          <AnimatePresence initial={false}>
            {showPast && (
              <motion.div className="stack" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
                {past.map((d, i) => <DateCard key={d.id} d={d} i={i} past onOpen={() => setEdit(d)} />)}
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {!dates && <Loader size={110} />}

      {dates && !dates.length && (
        <div style={{ marginTop: 18 }}>
          <Empty icon={CalendarHeart} title="Noch kein Date geplant" text="Tragt eure Idee ein – sie landet direkt im gemeinsamen Kalender." />
        </div>
      )}

      <Fab icon={Plus} label="Date planen" onClick={() => setEdit({})} />
      <DateSheet key={edit ? edit.id || `new-${edit.title || ''}` : 'none'} date={edit} onClose={() => setEdit(null)} onSaved={reload} today={t} />
    </div>
  );
}

function DateCard({ d, i, past, onOpen }) {
  const { userById, me } = useApp();
  const planner = userById(d.planner);
  const mine = String(d.planner) === String(me?.id);
  return (
    <motion.button {...stagger(i)} whileTap={{ scale: 0.98 }} className="card tap" style={{ textAlign: 'left', display: 'grid', gap: 8, opacity: past && !d.done ? 0.8 : 1 }} onClick={() => { haptic(); onOpen(); }}>
      <div className="row" style={{ gap: 10 }}>
        <Avatar user={planner} size={34} />
        <div className="grow">
          <h3 className="row" style={{ gap: 6 }}>
            {d.hidden ? <><Gift size={18} /> Überraschung von {planner?.name}</> : d.title}
          </h3>
          <div className="muted tiny bold">{fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {timeText(d)}</div>
        </div>
        {d.surprise ? <span className="badge accent">{d.hidden ? <Lock size={12} /> : <Gift size={12} />} {mine && !past ? 'Geheim' : 'Überraschung'}</span> : null}
        {past && d.done ? <span className="badge"><CheckIcon size={12} /> War schön</span> : null}
      </div>
      {(d.location || d.prep) && (
        <div className="row wrap" style={{ gap: 6 }}>
          {d.location && <span className="badge"><MapPin size={12} /> {d.location}</span>}
          {d.prep && <span className="badge"><Shirt size={12} /> {d.prep}</span>}
        </div>
      )}
    </motion.button>
  );
}

function DateSheet({ date, onClose, onSaved, today: t }) {
  const { me, toast, userById } = useApp();
  const [f, setF] = useState(() => date && {
    title: date.title || '', date: date.date || defaultDay(), time_from: date.time_from || '', time_to: date.time_to || '',
    location: date.location || '', details: date.details || '', prep: date.prep || '', surprise: !!date.surprise, done: !!date.done,
  });
  const [confirm, setConfirm] = useState(false);
  if (!date || !f) return <Sheet open={false} onClose={onClose} title="" />;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const isNew = !date.id;
  const hidden = !!date.hidden; // Überraschung der anderen Person: nur Uhrzeit und Dresscode & Gepäck
  const planner = userById(date.planner);

  const saveIt = async (e) => {
    if (!hidden && !f.title.trim()) return;
    const body = hidden
      ? { date: f.date, time_from: f.time_from, time_to: f.time_to, prep: f.prep, done: f.done }
      : { ...f, title: f.title.trim() };
    if (isNew) await api.post('/dates', body); else await api.patch(`/dates/${date.id}`, body);
    if (e?.currentTarget) burst(e.currentTarget, 12);
    haptic('success');
    toast(isNew ? 'Date eingetragen – steht im Kalender' : 'Date gespeichert', CalendarHeart);
    onSaved();
    onClose();
  };
  const del = async () => { await api.del(`/dates/${date.id}`); toast('Date gelöscht', Trash2); onSaved(); onClose(); };

  return (
    <Sheet open onClose={onClose} title={isNew ? 'Date planen' : hidden ? `Überraschung von ${planner?.name}` : 'Date'}>
      <div className="stack c-red">
        {hidden ? (
          <div className="card flat row" style={{ gap: 12 }}>
            <span className="tiny-ico"><Lock size={18} /></span>
            <p className="muted tiny bold grow">{planner?.name} plant eine Überraschung. Was ihr macht, siehst du nach dem Date. Uhrzeit und Dresscode &amp; Gepäck stehen unten, damit du vorbereitet bist.</p>
          </div>
        ) : (
          <>
            <Field label="Idee"><input className="input" autoFocus={isNew && !f.title} value={f.title} onChange={set('title')} placeholder="z. B. Sterne gucken am See" /></Field>
            <Field label="Plan & Details"><textarea className="input" rows={3} value={f.details} onChange={set('details')} placeholder="Was ihr macht, was du reserviert hast …" /></Field>
            <Field label="Ort"><input className="input" value={f.location} onChange={set('location')} placeholder="optional" /></Field>
          </>
        )}

        <div className="row" style={{ gap: 10 }}>
          <Field label="Tag"><input className="input" type="date" value={f.date} min={isNew ? t : undefined} onChange={set('date')} disabled={hidden} /></Field>
          <Field label="Von"><input className="input" type="time" value={f.time_from} onChange={set('time_from')} disabled={hidden} /></Field>
          <Field label="Bis"><input className="input" type="time" value={f.time_to} onChange={set('time_to')} disabled={hidden} /></Field>
        </div>
        <Field label="Dresscode & Gepäck">
          <input className="input" value={f.prep} onChange={set('prep')} placeholder="z. B. warme Jacke, Badesachen, schick anziehen" disabled={hidden} />
        </Field>

        {!hidden && (
          <div className="card flat stack" style={{ gap: 6 }}>
            <Toggle on={f.surprise} onChange={set('surprise')}><Gift size={18} /> Überraschungs-Date</Toggle>
            <p className="muted tiny bold">
              {f.surprise
                ? 'Idee, Ort und Plan siehst nur du. Die andere Person sieht Tag, Uhrzeit und Dresscode & Gepäck – im Kalender steht „Überraschungs-Date“. Nach dem Tag wird alles sichtbar.'
                : 'Ihr seht beide alles. Der Termin landet mit Idee und Ort im gemeinsamen Kalender.'}
            </p>
          </div>
        )}

        {!isNew && date.date <= t && (
          <Toggle on={f.done} onChange={set('done')}><PartyPopper size={18} /> Hat stattgefunden</Toggle>
        )}

        {!hidden && <Button onClick={saveIt} disabled={!f.title.trim()}>{isNew ? 'Eintragen & in den Kalender' : 'Speichern'}</Button>}
        {!isNew && !hidden && String(date.planner) === String(me?.id) && (confirm
          ? <div className="row"><Button variant="ghost" block onClick={() => setConfirm(false)}>Abbrechen</Button><Button variant="danger" block onClick={del}>Date und Termin löschen</Button></div>
          : <Button variant="ghost" small icon={Trash2} onClick={() => setConfirm(true)}>Löschen</Button>)}
      </div>
    </Sheet>
  );
}

// ---------- Date-Roulette ----------
const SEG_COLORS = ['var(--red)', 'var(--pink)', 'var(--purple)', 'var(--blue)', 'var(--green)', 'var(--orange)'];
const N = 10;
const R = 150;
const LABEL_MAX = R - 16 - 44; // Platz zwischen Rand und Drehen-Knopf
const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [R + r * Math.cos(a), R + r * Math.sin(a)]; };

function Roulette({ onPick }) {
  const [cat, setCat] = useState(null);
  const [ideas, setIdeas] = useState(() => pickIdeas(N));
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false); // false oder Index des Ziel-Segments
  const [result, setResult] = useState(null);
  const seg = 360 / ideas.length;

  const spin = () => {
    if (spinning !== false) return;
    const i = Math.floor(Math.random() * ideas.length);
    // Segment i liegt bei i*seg … (i+1)*seg (im Uhrzeigersinn ab oben). Zeiger ist oben.
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    const target = (360 - (i * seg + seg / 2) + jitter + 360) % 360;
    const cur = ((rot % 360) + 360) % 360;
    setRot(rot + 360 * 6 + ((target - cur + 360) % 360));
    setResult(null);
    setSpinning(i);
    haptic();
  };
  const reshuffle = (c = cat) => { if (spinning !== false) return; setIdeas(pickIdeas(N, c)); setResult(null); haptic(); };
  const choose = (c) => { if (spinning !== false) return; setCat(c); reshuffle(c); };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="chips">
        {[{ id: null, label: 'Alles' }, ...DATE_CATEGORIES].map((c) => (
          <button key={c.id || 'all'} type="button" className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => choose(c.id)} disabled={spinning !== false}>{c.label}</button>
        ))}
      </div>

      <div style={{ position: 'relative', width: 'min(100%, 320px)', aspectRatio: '1', margin: '0 auto' }}>
        <svg viewBox="0 0 300 30" style={{ position: 'absolute', top: -14, left: 0, width: '100%', zIndex: 2, overflow: 'visible' }} aria-hidden>
          <path d="M138 0 L162 0 L150 24 Z" fill="var(--ink)" stroke="var(--surface)" strokeWidth="3" strokeLinejoin="round" />
        </svg>
        <motion.svg
          viewBox="0 0 300 300" style={{ width: '100%', height: '100%', display: 'block' }}
          animate={{ rotate: rot }} transition={{ duration: 4.6, ease: [0.12, 0.8, 0.18, 1] }}
          onAnimationComplete={() => { if (spinning !== false) { setResult(ideas[spinning]); setSpinning(false); haptic('success'); } }}
          role="img" aria-label="Date-Roulette"
        >
          {ideas.map((idea, i) => {
            const a0 = i * seg; const a1 = a0 + seg;
            const [x0, y0] = pt(a0, R - 4); const [x1, y1] = pt(a1, R - 4);
            const mid = a0 + seg / 2;
            const [tx, ty] = pt(mid, R - 16);
            return (
              <g key={idea.t}>
                <path d={`M${R} ${R} L${x0} ${y0} A${R - 4} ${R - 4} 0 0 1 ${x1} ${y1} Z`} fill={SEG_COLORS[i % SEG_COLORS.length]} stroke="var(--surface)" strokeWidth="3" />
                <text x={tx} y={ty} transform={`rotate(${mid - 90} ${tx} ${ty})`} textAnchor="end" dominantBaseline="middle" fill="#fff" style={{ fontSize: 10.5, fontWeight: 850 }}
                  {...(idea.t.length * 6.2 > LABEL_MAX ? { textLength: LABEL_MAX, lengthAdjust: 'spacingAndGlyphs' } : {})}>{idea.t}</text>
              </g>
            );
          })}
          <circle cx={R} cy={R} r={R - 4} fill="none" stroke="var(--line-2)" strokeWidth="4" />
        </motion.svg>
        <button
          onClick={spin} disabled={spinning !== false} aria-label="Drehen"
          style={{ position: 'absolute', inset: '50%', width: 74, height: 74, margin: '-37px 0 0 -37px', borderRadius: '50%', border: '4px solid var(--surface)', background: 'var(--ink)', color: 'var(--surface)', fontWeight: 900, fontSize: 15, cursor: spinning !== false ? 'default' : 'pointer', boxShadow: '0 4px 0 var(--line-2)' }}
        >
          {spinning !== false ? '…' : 'Drehen'}
        </button>
      </div>

      {!result && <div className="row" style={{ justifyContent: 'center' }}><Button variant="ghost" small icon={Shuffle} onClick={() => reshuffle()} disabled={spinning !== false}>Andere Ideen aufs Rad</Button></div>}

      <AnimatePresence mode="wait">
        {result && (
          <motion.div key={result.t} className="card flat stack" style={{ gap: 8 }} initial={{ opacity: 0, scale: 0.9, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }}>
            <h3 className="row" style={{ gap: 6 }}><Sparkles size={18} /> {result.t}</h3>
            <p className="tiny bold">{result.d}</p>
            <div className="row wrap" style={{ gap: 6 }}>
              {result.from && <span className="badge"><Clock size={12} /> ab {result.from} Uhr</span>}
              <span className="badge"><Shirt size={12} /> {result.prep}</span>
            </div>
            <div className="row wrap">
              <Button small icon={CalendarHeart} onClick={() => onPick(result)}>Als Date planen</Button>
              <Button variant="ghost" small icon={Dices} onClick={spin}>Nochmal</Button>
              <Button variant="ghost" small icon={Shuffle} onClick={() => reshuffle()}>Neue Ideen</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Auf der Seite nur eine kleine Karte, das Rad öffnet sich im Sheet
function RouletteCard({ onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <motion.button whileTap={{ scale: 0.98 }} className="card tap row" style={{ width: '100%', textAlign: 'left', gap: 12 }} onClick={() => { haptic(); setOpen(true); }}>
        <motion.span className="tiny-ico" style={{ width: 44, height: 44, borderRadius: 14 }} whileHover={{ rotate: 90 }}><Dices size={22} /></motion.span>
        <div className="grow"><h3>Date-Roulette</h3><p className="muted tiny bold">Keine Idee? Dreh am Rad.</p></div>
        <span className="btn soft small">Drehen</span>
      </motion.button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Date-Roulette">
        {open && <div className="c-red"><Roulette onPick={(idea) => { setOpen(false); onPick(idea); }} /></div>}
      </Sheet>
    </>
  );
}
