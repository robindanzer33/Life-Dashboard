import { useState } from 'react';
import { motion } from 'motion/react';
import { haptic } from './lib.js';

// Maskottchen: ein Frettchen (hellbraun-beige) und ein Otter (dunkelbraun).
//   who: 'ferret' | 'otter' | 'both' | 'auto' (zufällig, beide gleich oft)
//   mood: 'happy' | 'calm' | 'party'
// <Loader /> zeigt beide von oben, wie sie im Kreis rennen.

const C = {
  ferret: { fur: '#D8B48A', dark: '#9C6F47', light: '#F6E7D0', ear: '#F2B8B0' },
  otter: { fur: '#6B4630', dark: '#4A2E1E', light: '#C9A27E', ear: '#8A5D40' },
  ink: '#2B2340',
  nose: '#E58C98',
  cheek: '#FF6F91',
};

const pickAuto = () => (Math.random() < 0.5 ? 'ferret' : 'otter');

function Eyes({ y = 50, dx = 11 }) {
  return (
    <>
      <g className="blink">
        <ellipse cx={50 - dx} cy={y} rx="3.6" ry="4.4" fill={C.ink} />
        <ellipse cx={50 + dx} cy={y} rx="3.6" ry="4.4" fill={C.ink} />
      </g>
      <circle cx={51.3 - dx} cy={y - 1.4} r="1.2" fill="#fff" />
      <circle cx={51.3 + dx} cy={y - 1.4} r="1.2" fill="#fff" />
    </>
  );
}

function Mouth({ y, mood }) {
  // kleines „w“ beim Ruhigen, offenes Lachen sonst
  return mood === 'calm'
    ? <path d={`M44 ${y} q3 3 6 0 q3 3 6 0`} stroke={C.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    : <path d={`M43.5 ${y - 1} q3 1.5 6.5 0 q3.5 1.5 6.5 0 q-1 8 -6.5 8 q-5.5 0 -6.5 -8 z`} fill="#B2405A" stroke={C.ink} strokeWidth="2.2" strokeLinejoin="round" />;
}

export function Ferret({ mood = 'calm' }) {
  const c = C.ferret;
  return (
    <g>
      {/* Schwanz und Körper */}
      <path d="M66 88 C 82 90, 90 80, 86 70 C 84 64, 78 66, 80 71 C 82 78, 76 83, 66 82 Z" fill={c.dark} />
      <ellipse cx="50" cy="84" rx="19" ry="13" fill={c.fur} />
      <ellipse cx="50" cy="87" rx="11" ry="8" fill={c.light} />
      <ellipse cx="41" cy="94" rx="5" ry="3.4" fill={c.dark} />
      <ellipse cx="59" cy="94" rx="5" ry="3.4" fill={c.dark} />
      {/* Ohren */}
      <ellipse cx="31" cy="31" rx="6.5" ry="6" fill={c.fur} />
      <ellipse cx="69" cy="31" rx="6.5" ry="6" fill={c.fur} />
      <ellipse cx="31" cy="31.5" rx="3.4" ry="3.2" fill={c.ear} />
      <ellipse cx="69" cy="31.5" rx="3.4" ry="3.2" fill={c.ear} />
      {/* Kopf: schmaler, spitzere Schnauze */}
      <path d="M50 24 C 70 24, 78 38, 76 52 C 74 66, 62 74, 50 74 C 38 74, 26 66, 24 52 C 22 38, 30 24, 50 24 Z" fill={c.fur} />
      {/* Frettchen-Maske */}
      <path d="M26 48 C 30 40, 40 40, 46 46 C 48 48, 52 48, 54 46 C 60 40, 70 40, 74 48 C 71 56, 62 57, 56 53 C 53 51, 47 51, 44 53 C 38 57, 29 56, 26 48 Z" fill={c.dark} opacity=".85" />
      <path d="M50 32 C 47 38, 47 44, 50 47 C 53 44, 53 38, 50 32 Z" fill={c.light} />
      {/* helle Schnauze */}
      <ellipse cx="50" cy="63" rx="14" ry="10" fill={c.light} />
      <Eyes y={48} dx={12} />
      <path d="M46.5 57.5 h7 l-3.5 4 z" fill={C.nose} stroke={C.nose} strokeWidth="1.6" strokeLinejoin="round" />
      <Mouth y={64} mood={mood} />
      <circle cx="33" cy="62" r="4" fill={C.cheek} opacity=".35" />
      <circle cx="67" cy="62" r="4" fill={C.cheek} opacity=".35" />
    </g>
  );
}

export function Otter({ mood = 'calm' }) {
  const c = C.otter;
  return (
    <g>
      {/* Körper mit Pfoten vor der Brust, dicker Schwanz */}
      <path d="M64 90 C 80 94, 92 88, 92 80 C 86 84, 76 84, 66 82 Z" fill={c.dark} />
      <ellipse cx="50" cy="84" rx="21" ry="14" fill={c.fur} />
      <ellipse cx="50" cy="86" rx="13" ry="9" fill={c.light} opacity=".55" />
      <ellipse cx="43" cy="77" rx="5.5" ry="4" fill={c.dark} />
      <ellipse cx="57" cy="77" rx="5.5" ry="4" fill={c.dark} />
      {/* kleine, tief sitzende Ohren */}
      <circle cx="24" cy="40" r="5.5" fill={c.dark} />
      <circle cx="76" cy="40" r="5.5" fill={c.dark} />
      {/* breiter, runder Kopf */}
      <ellipse cx="50" cy="50" rx="29" ry="25" fill={c.fur} />
      {/* helles, pausbäckiges Maul */}
      <ellipse cx="43" cy="62" rx="10" ry="8" fill={c.light} />
      <ellipse cx="57" cy="62" rx="10" ry="8" fill={c.light} />
      <ellipse cx="50" cy="68" rx="8" ry="5" fill={c.light} />
      <Eyes y={47} dx={13} />
      <ellipse cx="50" cy="56" rx="5.4" ry="3.8" fill={C.ink} />
      <ellipse cx="48.6" cy="55" rx="1.6" ry="1" fill="#fff" opacity=".5" />
      {/* Schnurrhaare */}
      <g stroke={c.dark} strokeWidth="1.3" strokeLinecap="round" opacity=".8">
        <path d="M34 61 L 22 59" /><path d="M34 64 L 23 65" />
        <path d="M66 61 L 78 59" /><path d="M66 64 L 77 65" />
      </g>
      <Mouth y={63} mood={mood} />
      <circle cx="31" cy="58" r="3.6" fill={C.cheek} opacity=".3" />
      <circle cx="69" cy="58" r="3.6" fill={C.cheek} opacity=".3" />
    </g>
  );
}

export default function Mascot({ size = 78, mood = 'calm', who = 'auto' }) {
  const [auto] = useState(pickAuto);
  const kind = who === 'auto' ? auto : who;
  const both = kind === 'both';
  const label = both ? 'Frettchen und Otter' : kind === 'ferret' ? 'Frettchen' : 'Otter';
  return (
    <motion.svg
      className="mascot" width={both ? size * 1.7 : size} height={size} viewBox={both ? '0 0 170 100' : '0 0 100 100'} role="img" aria-label={label}
      animate={mood === 'party' ? { y: [0, -10, 0], rotate: [0, -4, 4, 0] } : { y: [0, -2, 0] }}
      transition={{ duration: mood === 'party' ? 0.6 : 2.8, repeat: Infinity, ease: 'easeInOut' }}
      whileTap={{ scale: 0.86, rotate: -8 }}
      onTap={() => haptic('success')}
      style={{ cursor: 'pointer', overflow: 'visible' }}
    >
      {both ? (
        <>
          <g transform="translate(-2 2) rotate(-6 50 60)"><Ferret mood={mood} /></g>
          <g transform="translate(70 0) rotate(6 50 60)"><Otter mood={mood} /></g>
        </>
      ) : kind === 'ferret' ? <Ferret mood={mood} /> : <Otter mood={mood} />}
    </motion.svg>
  );
}

// ---------- Ladeanimation: von oben gesehen, die beiden jagen sich im Kreis ----------
// Gezeichnet waagerecht mit Blick nach rechts (+x); oben im Kreis ist das die Laufrichtung im Uhrzeigersinn.
function RunnerFerret() {
  const c = C.ferret;
  return (
    <g>
      <path className="run-tail" d="M-16 0 C -24 -1, -30 3, -36 1 C -30 6, -22 4, -16 3 Z" fill={c.dark} />
      <g className="run-legs-a"><ellipse cx="9" cy="-7.5" rx="3.4" ry="2.2" fill={c.dark} /><ellipse cx="-9" cy="7.5" rx="3.4" ry="2.2" fill={c.dark} /></g>
      <g className="run-legs-b"><ellipse cx="9" cy="7.5" rx="3.4" ry="2.2" fill={c.dark} /><ellipse cx="-9" cy="-7.5" rx="3.4" ry="2.2" fill={c.dark} /></g>
      <ellipse cx="0" cy="0" rx="18" ry="7" fill={c.fur} />
      <ellipse cx="-2" cy="0" rx="10" ry="3" fill={c.light} opacity=".6" />
      <circle cx="14" cy="-5" r="2.6" fill={c.fur} /><circle cx="14" cy="5" r="2.6" fill={c.fur} />
      <ellipse cx="18" cy="0" rx="7" ry="6" fill={c.fur} />
      <path d="M15.5 -5.6 C 19 -6, 22 -4.5, 22 -2.6 L 22 2.6 C 22 4.5, 19 6, 15.5 5.6 C 17.5 3, 17.5 -3, 15.5 -5.6 Z" fill={c.dark} opacity=".85" />
      <circle cx="20" cy="-3.4" r="1.25" fill={C.ink} /><circle cx="20" cy="3.4" r="1.25" fill={C.ink} />
      <ellipse cx="23.8" cy="0" rx="2.8" ry="2.4" fill={c.light} />
      <circle cx="25.8" cy="0" r="1.1" fill={C.nose} />
    </g>
  );
}
function RunnerOtter() {
  const c = C.otter;
  return (
    <g>
      <path className="run-tail" d="M-16 -6 Q -28 -6, -36 -2 Q -40 0, -36 2 Q -28 6, -16 6 Z" fill={c.dark} />
      <g className="run-legs-a"><ellipse cx="9" cy="-8.5" rx="3.6" ry="2.4" fill={c.dark} /><ellipse cx="-9" cy="8.5" rx="3.8" ry="2.6" fill={c.dark} /></g>
      <g className="run-legs-b"><ellipse cx="9" cy="8.5" rx="3.6" ry="2.4" fill={c.dark} /><ellipse cx="-9" cy="-8.5" rx="3.8" ry="2.6" fill={c.dark} /></g>
      <ellipse cx="0" cy="0" rx="19" ry="9" fill={c.fur} />
      <circle cx="15" cy="-6" r="2" fill={c.dark} /><circle cx="15" cy="6" r="2" fill={c.dark} />
      <ellipse cx="18" cy="0" rx="8" ry="7.2" fill={c.fur} />
      <circle cx="19.5" cy="-3.8" r="1.3" fill={C.ink} /><circle cx="19.5" cy="3.8" r="1.3" fill={C.ink} />
      <ellipse cx="23.5" cy="0" rx="3.4" ry="3.8" fill={c.light} />
      <ellipse cx="26" cy="0" rx="1.6" ry="1.5" fill={C.ink} />
      <g stroke={c.light} strokeWidth=".7" strokeLinecap="round" opacity=".9"><path d="M24 -2.5 L 29 -5" /><path d="M24 2.5 L 29 5" /></g>
    </g>
  );
}

export function Loader({ size = 120, text }) {
  return (
    <div className="loader" role="status" aria-label={text || 'Lädt'}>
      <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="38" fill="none" stroke="var(--line-2)" strokeWidth="2.5" strokeDasharray="3 7" strokeLinecap="round" />
        <g className="loader-spin">
          <g transform="translate(60 22)"><g className="run-body"><RunnerFerret /></g></g>
          <g transform="rotate(180 60 60) translate(60 22)"><g className="run-body run-late"><RunnerOtter /></g></g>
        </g>
      </svg>
      {text && <p className="muted bold">{text}</p>}
    </div>
  );
}

// ---------- Schlafend, aneinandergekuschelt (Gute-Nacht-Bildschirm) ----------
const Closed = ({ x, y }) => <path d={`M${x - 4.5} ${y} q4.5 3.6 9 0`} stroke={C.ink} strokeWidth="2.4" strokeLinecap="round" fill="none" />;

function SleepyFerretHead() {
  const c = C.ferret;
  return (
    <g>
      <ellipse cx="31" cy="31" rx="6.5" ry="6" fill={c.fur} />
      <ellipse cx="69" cy="31" rx="6.5" ry="6" fill={c.fur} />
      <ellipse cx="31" cy="31.5" rx="3.4" ry="3.2" fill={c.ear} />
      <ellipse cx="69" cy="31.5" rx="3.4" ry="3.2" fill={c.ear} />
      <path d="M50 24 C 70 24, 78 38, 76 52 C 74 66, 62 74, 50 74 C 38 74, 26 66, 24 52 C 22 38, 30 24, 50 24 Z" fill={c.fur} />
      <path d="M26 48 C 30 40, 40 40, 46 46 C 48 48, 52 48, 54 46 C 60 40, 70 40, 74 48 C 71 56, 62 57, 56 53 C 53 51, 47 51, 44 53 C 38 57, 29 56, 26 48 Z" fill={c.dark} opacity=".85" />
      <path d="M50 32 C 47 38, 47 44, 50 47 C 53 44, 53 38, 50 32 Z" fill={c.light} />
      <ellipse cx="50" cy="63" rx="14" ry="10" fill={c.light} />
      <Closed x={38} y={48} />
      <Closed x={62} y={48} />
      <path d="M46.5 57.5 h7 l-3.5 4 z" fill={C.nose} stroke={C.nose} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M46 65 q4 2.6 8 0" stroke={C.ink} strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <circle cx="33" cy="61" r="4.4" fill={C.cheek} opacity=".4" />
      <circle cx="67" cy="61" r="4.4" fill={C.cheek} opacity=".4" />
    </g>
  );
}

function SleepyOtterHead() {
  const c = C.otter;
  return (
    <g>
      <circle cx="24" cy="40" r="5.5" fill={c.dark} />
      <circle cx="76" cy="40" r="5.5" fill={c.dark} />
      <ellipse cx="50" cy="50" rx="29" ry="25" fill={c.fur} />
      <ellipse cx="43" cy="62" rx="10" ry="8" fill={c.light} />
      <ellipse cx="57" cy="62" rx="10" ry="8" fill={c.light} />
      <ellipse cx="50" cy="68" rx="8" ry="5" fill={c.light} />
      <Closed x={37} y={48} />
      <Closed x={63} y={48} />
      <ellipse cx="50" cy="56" rx="5.4" ry="3.8" fill={C.ink} />
      <g stroke={c.dark} strokeWidth="1.3" strokeLinecap="round" opacity=".8">
        <path d="M34 61 L 22 59" /><path d="M34 64 L 23 65" />
        <path d="M66 61 L 78 59" /><path d="M66 64 L 77 65" />
      </g>
      <path d="M46 64 q4 2.6 8 0" stroke={C.ink} strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <circle cx="31" cy="58" r="4" fill={C.cheek} opacity=".35" />
      <circle cx="69" cy="58" r="4" fill={C.cheek} opacity=".35" />
    </g>
  );
}

// Beide liegen auf einem Kissen, Köpfe aneinander, der Otter hat die Pfote um das Frettchen gelegt.
// Nur CSS-Animation (Atmen, Zzz) – kein Video, nichts, was das Gerät wach hält.
export function SleepingPair({ size = 260 }) {
  const f = C.ferret;
  const o = C.otter;
  return (
    <svg className="sleeping-pair" width={size} height={size * 0.62} viewBox="0 0 220 136" role="img" aria-label="Frettchen und Otter schlafen aneinandergekuschelt" style={{ overflow: 'visible' }}>
      <ellipse cx="110" cy="118" rx="104" ry="17" fill="#2E4384" />
      <ellipse cx="110" cy="114" rx="96" ry="12" fill="#3A529A" />
      <g className="breathe">
        {/* Otter (rechts): runder Körper, dicker Schwanz nach vorn gelegt */}
        <ellipse cx="150" cy="98" rx="38" ry="21" fill={o.fur} />
        <ellipse cx="148" cy="103" rx="26" ry="11" fill={o.light} opacity=".45" />
        <path transform="translate(-6 0)" d="M190 100 C 204 108, 196 122, 172 120 C 158 119, 150 116, 146 112 C 160 114, 178 114, 186 106 Z" fill={o.dark} />
        {/* Frettchen (links): lang gestreckt, Schwanz um die Vorderseite */}
        <ellipse cx="76" cy="101" rx="44" ry="15" fill={f.fur} />
        <ellipse cx="78" cy="106" rx="30" ry="7" fill={f.light} />
        <path transform="translate(6 -2)" d="M24 96 C 10 104, 18 120, 44 120 C 64 120, 80 118, 92 113 C 74 114, 52 114, 38 108 C 30 104, 28 100, 24 96 Z" fill={f.dark} />
        {/* Köpfe aneinander */}
        <g transform="translate(62 42) rotate(12 39 38) scale(0.78)"><SleepyFerretHead /></g>
        <g transform="translate(96 36) rotate(-14 39 39) scale(0.78)"><SleepyOtterHead /></g>
        {/* Otterpfote auf dem Frettchen */}
        <ellipse cx="116" cy="106" rx="9" ry="5" fill={o.dark} transform="rotate(-10 116 106)" />
      </g>
      <g className="zzz" fill="#C9D6FF" fontWeight="900" fontFamily="Nunito Variable, system-ui, sans-serif">
        <text x="168" y="34" fontSize="15">z</text>
        <text x="180" y="20" fontSize="19">z</text>
        <text x="196" y="4" fontSize="24">Z</text>
      </g>
    </svg>
  );
}
