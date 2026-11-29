import { useEffect, useState } from 'react';
import { Copy, ClipboardCheck, AlertTriangle, SunMoon, Sun, Moon, Vibrate, Apple, RefreshCw, ChevronDown, Eye, EyeOff } from 'lucide-react';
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

        <AppleSync me={me} copy={copy} />
        <p className="muted tiny bold" style={{ textAlign: 'center' }}>Life-Dashboard · v0.1 · selbst gehostet</p>
      </div>
    </Sheet>
  );
}

function AppleSync({ me, copy }) {
  const [token, setToken] = useState(null);
  const [show, setShow] = useState(false);
  const [guide, setGuide] = useState(false);
  useEffect(() => { if (me) api.get(`/users/${me.id}/sync`).then((r) => setToken(r.sync_token)).catch(() => {}); }, [me?.id]); // eslint-disable-line
  const url = `${location.origin}/api/sync/apple`;
  const reset = async () => { const r = await api.post(`/users/${me.id}/sync/reset`); setToken(r.sync_token); haptic('success'); };
  const Line = ({ label, value, secret }) => (
    <div className="stack" style={{ gap: 4 }}>
      <span className="muted tiny bold">{label}</span>
      <div className="row" style={{ gap: 6 }}>
        <code className="code grow" style={{ padding: '9px 10px' }}>{secret && !show ? '••••••••••••••••' : value}</code>
        {secret && <button className="icon-btn" aria-label={show ? 'Verbergen' : 'Anzeigen'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
        <button className="icon-btn" aria-label="Kopieren" onClick={() => copy(value)}><Copy size={18} /></button>
      </div>
    </div>
  );
  return (
    <div className="card flat stack">
      <div className="row"><span className="tiny-ico"><Apple size={18} /></span><h3>Apple Erinnerungen</h3></div>
      <p className="muted tiny bold">
        Apple hat für Erinnerungen keine Web-API. Ein Kurzbefehl auf deinem iPhone gleicht deshalb jede verbundene Liste mit dem Dashboard ab –
        in beide Richtungen, inklusive Abhaken und Löschen. Der Server merkt sich den Stand, es muss also nichts dauerhaft laufen.
      </p>
      <Line label="Adresse" value={url} />
      {token && <Line label={`Dein Sync-Schlüssel (${me?.name})`} value={token} secret />}
      <div className="row wrap">
        <Button variant="soft" small icon={ChevronDown} onClick={() => setGuide(!guide)}>{guide ? 'Anleitung ausblenden' : 'Anleitung zeigen'}</Button>
        <Button variant="ghost" small icon={RefreshCw} onClick={reset}>Neuer Schlüssel</Button>
      </div>
      {guide && (
        <div className="stack">
          <ol className="guide">
            <li><span>In der Liste im Dashboard <b>„Mit Apple Erinnerungen verbinden“</b> einschalten und den Namen der Liste in Erinnerungen eintragen.</span></li>
            <li><span>Kurzbefehle-App → neuer Kurzbefehl → <b>Erinnerungen suchen</b>, Filter: <i>Liste ist</i> deine Liste. Keinen Filter auf „Erledigt“ setzen.</span></li>
            <li><span><b>Wiederholen mit jedem Objekt</b>, darin ein <b>Wörterbuch</b>: <code>title</code> = Titel, <code>done</code> = Ist erledigt (Boolesch), <code>due</code> = Fälligkeitsdatum.</span></li>
            <li><span>Nach der Schleife <b>Inhalte von URL abrufen</b>: die Adresse oben, Methode <code>POST</code>, Header <code>Authorization</code> = <code>Bearer &lt;dein Schlüssel&gt;</code>, Anfragetext JSON mit <code>list</code> (Text, Name der Liste) und <code>items</code> (Array = Wiederholungsergebnisse).</span></li>
            <li><span><b>Wörterbuchwert abrufen</b> <code>add</code> → Wiederholen → <b>Erinnerung hinzufügen</b> (Wiederholungsobjekt, in deiner Liste).</span></li>
            <li><span>Wert <code>complete</code> → Wiederholen → Erinnerungen suchen (Titel ist Wiederholungsobjekt) → <b>Erinnerung bearbeiten</b>: Erledigt an. Genauso <code>uncomplete</code> mit Erledigt aus.</span></li>
            <li><span>Wert <code>remove</code> → Wiederholen → Erinnerungen suchen (Titel ist Wiederholungsobjekt) → <b>Erinnerungen entfernen</b>.</span></li>
            <li><span>Automation anlegen: <b>App → Erinnerungen → Wird geschlossen</b>, „Sofort ausführen“. Zusätzlich z. B. <b>Tageszeit</b> 7, 12 und 18 Uhr.</span></li>
          </ol>
          <p className="muted tiny bold">Pro Liste ein Kurzbefehl (einfach duplizieren und die Liste ändern). Eine geteilte iCloud-Liste nur auf <b>einem</b> iPhone verbinden – das andere iPhone sieht die Änderungen über iCloud ohnehin. Die Aktionsnamen können je nach iOS-Version leicht abweichen.</p>
        </div>
      )}
    </div>
  );
}
