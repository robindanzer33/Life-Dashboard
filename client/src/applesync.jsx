import { useEffect, useState } from 'react';
import { Download, Copy, ClipboardCheck, AlertTriangle, Wand2 } from 'lucide-react';
import { useApp, Button } from './ui.jsx';
import { api, haptic } from './lib.js';

// Gemeinsame Bausteine für den Abgleich mit Apple Erinnerungen (To-do-Listen und Einkaufsliste)

// Was der letzte Abgleich gemacht hat, z. B. „2 neu im Dashboard · 1 in Apple abgehakt“
export const syncSummary = (raw) => {
  let r; try { r = JSON.parse(raw || 'null'); } catch { r = null; }
  if (!r) return '';
  const parts = [
    r.created && `${r.created} neu im Dashboard`, r.updated && `${r.updated} im Dashboard geändert`, r.deleted && `${r.deleted} im Dashboard gelöscht`,
    r.add && `${r.add} neu in Apple`, r.complete && `${r.complete} in Apple abgehakt`, r.uncomplete && `${r.uncomplete} in Apple geöffnet`, r.remove && `${r.remove} in Apple gelöscht`,
  ].filter(Boolean);
  return `${r.seen} Erinnerungen gelesen${parts.length ? ` · ${parts.join(' · ')}` : ' · nichts zu tun'}`;
};

export const ago = (iso) => {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  if (min < 60 * 24) return `vor ${Math.round(min / 60)} Std.`;
  return `vor ${Math.round(min / 1440)} Tagen`;
};

// Fertiger Kurzbefehl für genau diese Liste: Listenname, Adresse und Sync-Schlüssel sind eingetragen.
// Apple importiert nur signierte Kurzbefehle und signieren geht nur auf einem Mac – deshalb gibt es
// einen Terminal-Befehl, der laden + signieren in einem Schritt erledigt.
const shq = (v) => `'${String(v).replace(/'/g, "'\\''")}'`;
export function ShortcutMaker({ list }) {
  const { me, toast, userById } = useApp();
  const [token, setToken] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open && me && !token) api.get(`/users/${me.id}/sync`).then((r) => setToken(r.sync_token)).catch(() => toast('Sync-Schlüssel nicht gefunden', AlertTriangle)); }, [open, me?.id]); // eslint-disable-line
  const name = list.apple_list;
  const url = token && `${location.origin}/api/sync/apple/shortcut?list=${encodeURIComponent(name)}&token=${encodeURIComponent(token)}`;
  const file = name.replace(/[\\/:*?"<>|]/g, '-');
  const cmd = url && `cd ~/Downloads && curl -fsSL ${shq(url)} -o ${shq(`${file}.shortcut`)} && shortcuts sign --mode anyone --input ${shq(`${file}.shortcut`)} --output ${shq(`${file} Sync.shortcut`)} && rm ${shq(`${file}.shortcut`)} && open -R ${shq(`${file} Sync.shortcut`)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(cmd); haptic('success'); toast('Befehl kopiert', ClipboardCheck); } catch { toast('Kopieren nicht möglich', AlertTriangle); }
  };
  const otherSyncs = list.sync_user && String(list.sync_user) !== String(me?.id);
  if (!open) return <Button variant="soft" small icon={Wand2} onClick={() => setOpen(true)}>Kurzbefehl erstellen</Button>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="muted tiny bold">
        Kurzbefehl für „{name}“ mit Adresse und Sync-Schlüssel von {me?.name}. Apple nimmt nur signierte Kurzbefehle an, signieren geht nur auf dem Mac:
        Befehl kopieren, im Terminal einfügen, die Datei „{file} Sync.shortcut“ per AirDrop aufs iPhone schicken und hinzufügen.
      </p>
      <p className="muted tiny bold">
        Damit es automatisch läuft: Kurzbefehle → <b>Automation</b> → <b>App</b> → <i>Erinnerungen</i>, <b>„Wird geöffnet“</b> und <b>„Wird geschlossen“</b> anhaken,
        „Sofort ausführen“, Aktion <b>Kurzbefehl ausführen</b> → „{file} Sync“. Hast du schon eine solche Automation, dort nur eine weitere „Kurzbefehl ausführen“-Aktion ergänzen.
      </p>
      {otherSyncs && <p className="tiny bold" style={{ color: 'var(--red)' }}>Das gleicht gerade das iPhone von {userById(list.sync_user)?.name} ab. Mit deinem Schlüssel wird der Abgleich abgelehnt, bis du oben „Zurücksetzen“ tippst.</p>}
      <div className="row wrap">
        <Button small icon={Copy} onClick={copy} disabled={!cmd}>Befehl für den Mac kopieren</Button>
        {url && <a className="btn ghost small" style={{ textDecoration: 'none' }} href={url} download={`${file}.shortcut`}><Download size={16} strokeWidth={2.7} /> Unsigniert laden</a>}
      </div>
    </div>
  );
}
