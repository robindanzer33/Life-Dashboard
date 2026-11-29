import { useState } from 'react';
import { Copy, ClipboardCheck, AlertTriangle, SunMoon, Sun, Moon, Vibrate, Apple, Heart } from 'lucide-react';
import { useApp, Sheet, Button, Field, Seg, Toggle, Avatar, ColorPicker } from '../ui.jsx';
import { api, haptic, getHaptics, setHaptics, COLORS } from '../lib.js';

function UserEdit({ user, onSaved }) {
  const [f, setF] = useState({ name: user.name, color: user.color });
  const [open, setOpen] = useState(false);
  const saveIt = async () => {
    await api.patch(`/users/${user.id}`, f);
    haptic('success');
    onSaved();
    setOpen(false);
  };
  return (
    <div className="card flat">
      <button className="row" style={{ width: '100%', background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => { haptic(); setOpen(!open); }}>
        <Avatar user={{ ...user, ...f }} size={44} />
        <span className="bold grow">{f.name}</span>
        <span className="muted tiny bold">{open ? 'Schließen' : 'Bearbeiten'}</span>
      </button>
      {open && (
        <div className="stack" style={{ marginTop: 14 }}>
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Name" />
          <ColorPicker value={f.color} colors={COLORS} onChange={(color) => setF({ ...f, color })} />
          <Button small onClick={saveIt}>Speichern</Button>
        </div>
      )}
    </div>
  );
}

export default function Settings({ open, onClose }) {
  const { users, me, setMe, reloadUsers, theme, setTheme, toast } = useApp();
  const [hap, setHap] = useState(getHaptics());
  const base = `${location.origin}/api/sync/reminders`;
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast('Kopiert', ClipboardCheck); } catch { toast('Kopieren nicht möglich', AlertTriangle); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Einstellungen">
      <div className="stack-lg">
        <Field label="Wer nutzt dieses Gerät?">
          <div className="chips">
            {users.map((u) => (
              <button key={u.id} className={`chip ${me?.id === u.id ? 'on' : ''}`} onClick={() => { haptic('success'); setMe(u.id); }}><Avatar user={u} size={22} /> {u.name}</button>
            ))}
          </div>
        </Field>

        <Field label="Profile">
          <div className="stack">{users.map((u) => <UserEdit key={u.id} user={u} onSaved={reloadUsers} />)}</div>
        </Field>

        <Field label="Aussehen">
          <Seg value={theme} onChange={setTheme} options={[['auto', <><SunMoon size={16} /> Auto</>], ['light', <><Sun size={16} /> Hell</>], ['dark', <><Moon size={16} /> Dunkel</>]]} />
        </Field>

        <Toggle on={hap} onChange={(v) => { setHaptics(v); setHap(v); if (v) haptic('success'); }}><Vibrate size={18} /> Haptisches Feedback</Toggle>

        <div className="card flat stack">
          <div className="row"><span className="tiny-ico"><Apple size={18} /></span><h3>Apple Erinnerungen</h3></div>
          <p className="muted tiny bold">
            Apple bietet für Erinnerungen keine offene Web-API. Der Sync läuft deshalb über die Kurzbefehle-App auf eurem iPhone:
            eine Automation schickt eure Erinnerungen hierher und holt neue To-Dos ab. Die Schritt-für-Schritt-Anleitung steht in der README.
          </p>
          <div className="row">
            <code className="badge grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', padding: '8px 10px' }}>{base}</code>
            <button className="icon-btn" aria-label="URL kopieren" onClick={() => copy(base)}><Copy size={18} /></button>
          </div>
        </div>
        <p className="muted tiny bold" style={{ textAlign: 'center' }}>Life-Dashboard · v0.1 · selbst gehostet</p>
      </div>
    </Sheet>
  );
}
