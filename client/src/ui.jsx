import { createContext, useContext, useEffect, useId, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls, useAnimation } from 'motion/react';
import { X, Trash2, Check as Check2 } from 'lucide-react';
import { haptic, burst, useMedia } from './lib.js';
import { LIST_ICONS } from './icons.jsx';

// ---------- App-Kontext ----------
export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

// ---------- Buttons ----------
export function Button({ children, variant = '', icon: Icon, small, block, className = '', onClick, hapticKind, ...p }) {
  return (
    <button
      type="button"
      {...p}
      className={`btn ${variant} ${small ? 'small' : ''} ${block ? 'block' : ''} ${className}`}
      onClick={(e) => { haptic(hapticKind); onClick?.(e); }}
    >
      {Icon && <Icon size={small ? 16 : 19} strokeWidth={2.7} />}
      {children}
    </button>
  );
}

export function IconBtn({ icon: Icon, label, plain, onClick, size = 20, className = '', ...p }) {
  return (
    <button type="button" aria-label={label} title={label} className={`icon-btn ${plain ? 'plain' : ''} ${className}`} onClick={(e) => { haptic(); onClick?.(e); }} {...p}>
      <Icon size={size} strokeWidth={2.6} />
    </button>
  );
}

export function Fab({ icon: Icon, label, onClick }) {
  return (
    <motion.button
      className="fab" aria-label={label} title={label}
      initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}
      onClick={() => { haptic('heavy'); onClick(); }}
    >
      <Icon size={28} strokeWidth={3} />
    </motion.button>
  );
}

// ---------- Checkbox mit Häkchen-Animation ----------
export function Check({ checked, onChange, color, label = 'Erledigt' }) {
  const ref = useRef(null);
  return (
    <motion.button
      ref={ref} type="button" aria-pressed={!!checked} aria-label={label}
      className={`check ${checked ? 'on' : ''}`} style={color ? { '--accent': color } : undefined}
      whileTap={{ scale: 0.78 }}
      onClick={(e) => {
        e.stopPropagation();
        const v = !checked;
        haptic(v ? 'success' : 'light');
        if (v) burst(ref.current);
        onChange(v);
      }}
    >
      <svg viewBox="0 0 24 24">
        <motion.path
          d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"
          initial={false} animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={{ duration: 0.22, ease: 'easeOut' }}
        />
      </svg>
    </motion.button>
  );
}

// ---------- Segment-Umschalter ----------
export function Seg({ value, onChange, options }) {
  const id = useId();
  return (
    <div className="seg" role="tablist">
      {options.map(([v, label]) => (
        <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => { haptic(); onChange(v); }}>
          {value === v && <motion.div layoutId={`seg-${id}`} className="seg-pill" transition={{ type: 'spring', stiffness: 600, damping: 38 }} />}
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, children }) {
  return (
    <label className={`toggle ${on ? 'on' : ''}`} onClick={(e) => { e.preventDefault(); haptic(); onChange(!on); }}>
      {children}
      <span className="track"><span className="knob" /></span>
    </label>
  );
}

export function Field({ label, children }) {
  return <div className="field"><span>{label}</span>{children}</div>;
}

export function Stepper({ value, onChange, step = 1, min = 0, format = (v) => v }) {
  return (
    <span className="stepper">
      <button type="button" aria-label="Weniger" onClick={() => { haptic(); onChange(Math.max(min, +(value - step).toFixed(2))); }}>−</button>
      <motion.span key={value} className="v" initial={{ scale: 1.25 }} animate={{ scale: 1 }}>{format(value)}</motion.span>
      <button type="button" aria-label="Mehr" onClick={() => { haptic(); onChange(+(value + step).toFixed(2)); }}>+</button>
    </span>
  );
}

export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

// Avatar: Initialen auf Farbkreis mit kleinem "Glanz" – ersetzt Emojis
export function Avatar({ user, size = 36, ring }) {
  if (!user) return null;
  const c = user.color || '#9B7BFF';
  return (
    <span className="avatar" title={user.name} style={{ width: size, height: size, fontSize: size * (initials(user.name).length > 1 ? 0.38 : 0.46), background: c, boxShadow: `inset 0 -${Math.max(2, size / 12)}px 0 rgba(0,0,0,.14)${ring ? `, 0 0 0 3px var(--bg), 0 0 0 5px ${c}` : ''}` }}>
      {initials(user.name)}
    </span>
  );
}

export function IconTile({ icon: Icon, size = 64 }) {
  return <span className="icon-tile" style={{ width: size, height: size, borderRadius: size * 0.32 }}><Icon size={size * 0.48} strokeWidth={2.4} /></span>;
}

export function Empty({ icon, title, text, children }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <motion.div animate={{ y: [0, -6, 0], rotate: [0, -3, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}><IconTile icon={icon} /></motion.div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {children}
    </motion.div>
  );
}

export function Ring({ value, size = 84, stroke = 10, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: '0 0 auto' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent-s)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(1, value)) }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

// ---------- Bottom-Sheet (Handy) / Dialog (Desktop) ----------
export function Sheet({ open, onClose, title, children, wide, actions }) {
  const desktop = useMedia('(min-width: 760px)');
  const controls = useDragControls();
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  const hidden = desktop ? { opacity: 0, scale: 0.94, y: 12 } : { y: '100%' };
  const shown = desktop ? { opacity: 1, scale: 1, y: 0 } : { y: 0 };
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="scrim" className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
          <div key="wrap" className="sheet-wrap">
            <motion.div
              className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}
              initial={hidden} animate={shown} exit={hidden}
              transition={{ type: 'spring', stiffness: 520, damping: 42 }}
              drag={desktop ? false : 'y'} dragListener={false} dragControls={controls}
              dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }}
              onDragEnd={(e, i) => { if (i.offset.y > 110 || i.velocity.y > 500) { haptic(); onClose(); } }}
            >
              <div className="sheet-grab" onPointerDown={(e) => !desktop && controls.start(e)}>
                <div className="sheet-handle" />
                <div className="sheet-head">
                  <h2>{title}</h2>
                  {actions}
                  <IconBtn icon={X} label="Schließen" plain onClick={onClose} />
                </div>
              </div>
              <div className="sheet-body">{children}</div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}

// ---------- Wischen zum Löschen ----------
export function SwipeRow({ onDelete, children }) {
  const ctrl = useAnimation();
  return (
    <motion.div className="swipe-wrap" layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, height: 0, marginBottom: -8 }}>
      <div className="swipe-bg"><Trash2 size={20} /></div>
      <motion.div
        drag="x" dragConstraints={{ left: -120, right: 0 }} dragElastic={{ left: 0.3, right: 0 }} dragDirectionLock
        animate={ctrl} style={{ position: 'relative', touchAction: 'pan-y' }}
        onDragEnd={async (e, i) => {
          if (i.offset.x < -90) { haptic('heavy'); await ctrl.start({ x: -500, transition: { duration: 0.18 } }); onDelete(); }
          else ctrl.start({ x: 0 });
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

export function DelBtn({ onClick }) {
  return <IconBtn icon={Trash2} label="Löschen" plain size={18} className="del-hover" onClick={(e) => { e.stopPropagation(); onClick(); }} />;
}

// ---------- Toasts ----------
export function useToasts() {
  const [toasts, setToasts] = useState([]);
  const show = useCallback((text, icon = Check2) => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, icon }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);
  const view = (
    <div className="toast-wrap" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} className="toast" layout initial={{ opacity: 0, y: -20, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.95 }}>
            <motion.span className="e" initial={{ rotate: -30, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}><t.icon size={18} strokeWidth={2.8} /></motion.span>
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
  return [show, view];
}

// Gestaffeltes Einblenden für Listen
export const listItem = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, x: -20, transition: { duration: 0.15 } },
};
export const stagger = (i) => ({ ...listItem, transition: { delay: Math.min(i, 10) * 0.03 } });

export function IconPicker({ value, onChange }) {
  return (
    <div className="emoji-grid">
      {Object.entries(LIST_ICONS).map(([k, I]) => (
        <motion.button type="button" key={k} aria-label={k} whileTap={{ scale: 0.8 }} className={value === k ? 'on' : ''} onClick={() => { haptic(); onChange(k); }}><I size={20} strokeWidth={2.4} /></motion.button>
      ))}
    </div>
  );
}

// Seitenkopf mit Profil-Button (auf dem Handy; am Desktop sitzt er in der Seitenleiste)
// actions: kleine Buttons in der Titelzeile · children: breitere Steuerung (z. B. Umschalter)
export function PageHead({ sub, title, actions, children }) {
  const { me, openSettings } = useApp();
  return (
    <div className="page-head">
      <div className="head-title">
        <div className="grow"><div className="sub">{sub}</div><h1>{title}</h1></div>
        {actions}
        <button className="avatar-btn mobile-only" onClick={openSettings} aria-label="Einstellungen"><Avatar user={me} size={42} ring /></button>
      </div>
      {children}
    </div>
  );
}
export function ColorPicker({ value, onChange, colors }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <motion.button type="button" key={c} aria-label={c} whileTap={{ scale: 0.85 }} className={`swatch ${value === c ? 'on' : ''}`} style={{ background: c }} onClick={() => { haptic(); onChange(c); }} />
      ))}
    </div>
  );
}
