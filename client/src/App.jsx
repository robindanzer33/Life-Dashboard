import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CalendarDays, ChefHat, ShoppingBasket, ListChecks, Heart, Users } from 'lucide-react';
import { AppCtx, Avatar, useToasts } from './ui.jsx';
import { useData, load, save, haptic } from './lib.js';
import Mascot, { Loader } from './Mascot.jsx';
import Calendar from './pages/Calendar.jsx';
import Food from './pages/Food.jsx';
import Shopping from './pages/Shopping.jsx';
import Todos from './pages/Todos.jsx';
import Friends from './pages/Friends.jsx';
import Relationship from './pages/Relationship.jsx';
import Settings from './pages/Settings.jsx';
import { CallProvider } from './call.jsx';

export const PAGES = [
  { id: 'calendar', label: 'Kalender', icon: CalendarDays, color: 'blue', C: Calendar },
  { id: 'food', label: 'Essen', icon: ChefHat, color: 'green', C: Food },
  { id: 'shopping', label: 'Einkauf', icon: ShoppingBasket, color: 'yellow', C: Shopping },
  { id: 'todos', label: 'To-Dos', icon: ListChecks, color: 'purple', C: Todos },
  { id: 'us', label: 'Beziehung', icon: Heart, color: 'red', C: Relationship },
  { id: 'friends', label: 'Freunde', icon: Users, color: 'pink', C: Friends },
];

const fromHash = () => {
  const id = location.hash.slice(1).split('/')[0];
  return PAGES.some((p) => p.id === id) ? id : 'calendar';
};

export default function App() {
  const [page, setPage] = useState(fromHash);
  const [users, , reloadUsers] = useData('/users', ['users']);
  const [meId, setMeId] = useState(() => load('ld.user', null));
  const [theme, setTheme] = useState(() => load('ld.theme', 'auto'));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, toastView] = useToasts();

  useEffect(() => {
    const f = () => setPage(fromHash());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  useEffect(() => {
    if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    save('ld.theme', theme);
  }, [theme]);

  const go = (id) => {
    if (id === page) return;
    haptic();
    location.hash = id;
    window.scrollTo({ top: 0 });
  };

  const me = users?.find((u) => u.id === meId) || null;
  const other = users?.find((u) => u.id !== meId) || null;
  const userById = (id) => users?.find((u) => String(u.id) === String(id));
  // Kalenderfarben in Pastell: gemeinsam = Rot, Robin (1) = Gelb, Jana (2) = Lila
  const ownerColor = (o) => (o === 'both' || !o ? 'var(--cal-both)' : `var(--cal-${o}, ${userById(o)?.color || 'var(--cal-both)'})`);
  const ctx = useMemo(
    () => ({ users: users || [], me, other, userById, ownerColor, toast, go, reloadUsers, theme, setTheme, openSettings: () => setSettingsOpen(true), setMe: (id) => { setMeId(id); save('ld.user', id); } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users, me, other, toast, page, theme]
  );

  const current = PAGES.find((p) => p.id === page);
  const Page = current.C;

  return (
    <AppCtx.Provider value={ctx}>
      <CallProvider me={me} other={other} toast={toast}>
      <div className={`app c-${current.color}`}>
        <nav className="nav" aria-label="Hauptnavigation">
          <div className="nav-brand"><Mascot size={38} /> Zuhause</div>
          {PAGES.map((p) => (
            <button key={p.id} className={`nav-item c-${p.color} ${page === p.id ? 'active' : ''}`} onClick={() => go(p.id)} aria-current={page === p.id ? 'page' : undefined}>
              {page === p.id && <motion.div layoutId="nav-pill" className="pill" transition={{ type: 'spring', stiffness: 520, damping: 36 }} />}
              <motion.span animate={page === p.id ? { y: [0, -4, 0], scale: [1, 1.15, 1] } : {}} transition={{ duration: 0.32 }} style={{ display: 'grid' }}>
                <p.icon size={24} strokeWidth={page === p.id ? 2.8 : 2.3} />
              </motion.span>
              <span>{p.label}</span>
            </button>
          ))}
          {me && (
            <button className="nav-item nav-me" onClick={() => setSettingsOpen(true)}>
              <Avatar user={me} size={30} /> <span>{me.name}</span>
            </button>
          )}
        </nav>

        <main className="main">
          <AnimatePresence mode="wait">
            <motion.div key={page} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
              <Page />
            </motion.div>
          </AnimatePresence>
        </main>

        <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        {toastView}

        <AnimatePresence>
          {!users && (
            <motion.div key="loading" className="app-loading" initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Loader size={140} text="Einen Moment…" />
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {users && !me && (
            <motion.div className="welcome" initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }}>
              <div>
                <Mascot size={110} mood="happy" />
                <h1 style={{ marginTop: 12 }}>Hi! Wer bist du?</h1>
                <p className="muted bold" style={{ marginTop: 6 }}>Das merkt sich dieses Gerät. Namen kannst du später ändern.</p>
                <div className="who">
                  {users.map((u, i) => (
                    <motion.button
                      key={u.id} className="card tap" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.1 + i * 0.08 } }}
                      onClick={() => { haptic('success'); ctx.setMe(u.id); }}
                    >
                      <Avatar user={u} size={72} />
                      {u.name}
                    </motion.button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </CallProvider>
    </AppCtx.Provider>
  );
}
