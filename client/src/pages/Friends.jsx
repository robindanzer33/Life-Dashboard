import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Pencil, Trash2, Search, Camera, Gift, BellRing, Cake, HeartHandshake, UserPlus, Hand, Check as CheckIcon, ImagePlus, X, Loader2 } from 'lucide-react';
import { useApp, Sheet, Button, Field, Seg, Check, Empty, Fab, SwipeRow, DelBtn, ColorPicker, Avatar, PageHead, stagger } from '../ui.jsx';
import { useData, api, haptic, daysUntilBirthday, fmt, relDay, parseYmd, today, COLORS, uploadImage } from '../lib.js';

const TYPES = {
  memory: { label: <><Camera size={15} /> Erinnerungen</>, one: 'Erinnerung', ph: 'z. B. Wanderung am Königssee', empty: [Camera, 'Noch keine Erinnerungen', 'Haltet schöne Momente fest.'] },
  gift: { label: <><Gift size={15} /> Geschenke</>, one: 'Geschenkidee', ph: 'z. B. Kochkurs, Lieblingsbuch…', empty: [Gift, 'Keine Ideen bisher', 'Sobald euch was einfällt: hier rein damit.'] },
  reminder: { label: <><BellRing size={15} /> Reminder</>, one: 'Reminder', ph: 'z. B. Wegen neuer Wohnung melden', empty: [BellRing, 'Keine Reminder', 'Nie wieder vergessen, nachzufragen.'] },
};

const age = (b) => {
  if (!b) return null;
  const y = Number(b.slice(0, 4));
  if (y < 1900) return null;
  const d = parseYmd(b);
  const t = today();
  let a = t.getFullYear() - y;
  if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a + 1; // Alter am nächsten Geburtstag
};

export default function Friends() {
  const [friends, , reload] = useData('/friends', ['friends', 'entries']);
  const [open, setOpen] = useState(null);
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState('');
  const list = (friends || []).filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));
  const soon = (friends || []).map((f) => ({ ...f, in: daysUntilBirthday(f.birthday) })).filter((f) => f.in != null).sort((a, b) => a.in - b.in)[0];

  return (
    <div className="c-pink">
      <PageHead sub="Freunde" title="Eure Leute" />

      {soon && soon.in <= 30 && (
        <motion.div className="card tint row" style={{ marginBottom: 14 }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <motion.span className="tiny-ico" style={{ width: 48, height: 48, borderRadius: 16 }} animate={{ rotate: [0, -12, 12, 0] }} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 2.5 }}><Cake size={24} /></motion.span>
          <div className="grow">
            <h3>{soon.in === 0 ? `${soon.name} hat heute Geburtstag!` : `${soon.name} hat ${soon.in === 1 ? 'morgen' : `in ${soon.in} Tagen`} Geburtstag`}</h3>
            <p className="muted tiny bold">{soon.gifts ? `${soon.gifts} Geschenkideen gespeichert` : 'Noch keine Geschenkidee – Zeit zum Brainstormen!'}</p>
          </div>
          <Button variant="soft" small onClick={() => setOpen(soon)}>Öffnen</Button>
        </motion.div>
      )}

      {(friends?.length || 0) > 6 && (
        <div className="row input" style={{ padding: '0 12px', marginBottom: 12 }}>
          <Search size={18} className="muted" />
          <input style={{ border: 0, outline: 0, background: 'none', flex: 1, minHeight: 46, fontWeight: 700 }} placeholder="Suchen…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}

      {friends && !friends.length ? (
        <Empty icon={HeartHandshake} title="Noch keine Freunde eingetragen" text="Legt für eure Liebsten einen Bereich an – mit Erinnerungen, Geschenkideen und Remindern.">
          <Button icon={Plus} onClick={() => setEdit({})}>Ersten Freund hinzufügen</Button>
        </Empty>
      ) : (
        <div className="friends">
          {list.map((f, i) => {
            const d = daysUntilBirthday(f.birthday);
            return (
              <motion.button key={f.id} {...stagger(i)} whileTap={{ scale: 0.95 }} className="card tap friend" onClick={() => { haptic(); setOpen(f); }}>
                <motion.span whileHover={{ rotate: [0, -8, 8, 0] }} style={{ display: 'grid' }}><Avatar user={{ ...f, color: f.color || COLORS[3] }} size={64} /></motion.span>
                <h3>{f.name}</h3>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {d != null && <span className={`badge ${d <= 14 ? 'accent' : ''}`}><Cake size={12} /> {d === 0 ? 'Heute!' : `${d} T`}</span>}
                  {f.gifts > 0 && <span className="badge"><Gift size={12} /> {f.gifts}</span>}
                  {f.reminders > 0 && <span className="badge"><BellRing size={12} /> {f.reminders}</span>}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      <Fab icon={Plus} label="Freund hinzufügen" onClick={() => setEdit({})} />
      <FriendSheet friend={open && (friends || []).find((f) => f.id === open.id)} onClose={() => setOpen(null)} onEdit={(f) => setEdit(f)} reloadFriends={reload} />
      <FriendEdit key={edit ? edit.id || 'new' : 'none'} friend={edit} onClose={() => setEdit(null)} onSaved={(f) => { reload(); if (!edit?.id) setOpen(f); }} onDeleted={() => { reload(); setOpen(null); }} />
    </div>
  );
}

function FriendSheet({ friend, onClose, onEdit, reloadFriends }) {
  const [type, setType] = useState('memory');
  const [entries, setEntries, reload] = useData(friend ? `/entries?friend_id=${friend.id}` : null, ['entries']);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [photo, setPhoto] = useState(null); // { file, preview }
  const [busy, setBusy] = useState(false);
  const [big, setBig] = useState(null);
  const { toast } = useApp();
  if (!friend) return <Sheet open={false} onClose={onClose} title="" />;
  const shown = (entries || []).filter((e) => e.type === type);
  const add = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const image = type === 'memory' && photo ? await uploadImage(photo.file) : null;
      const en = await api.post('/entries', { friend_id: friend.id, type, title: title.trim(), date: date || null, image });
      haptic('success');
      setEntries((es) => [en, ...(es || [])]);
      setTitle(''); setDate(''); setPhoto(null);
    } catch (err) { toast(err.message, Camera); }
    setBusy(false);
    reloadFriends();
  };
  const toggle = async (en, v) => {
    setEntries((es) => es.map((x) => (x.id === en.id ? { ...x, done: v ? 1 : 0 } : x)));
    await api.patch(`/entries/${en.id}`, { done: v });
    reloadFriends();
  };
  const addPhoto = async (en, file) => {
    if (!file) return;
    setBusy(true);
    try {
      const image = await uploadImage(file);
      setEntries((es) => es.map((x) => (x.id === en.id ? { ...x, image } : x)));
      await api.patch(`/entries/${en.id}`, { image });
      haptic('success');
    } catch (err) { toast(err.message, Camera); }
    setBusy(false);
  };
  const remove = async (en) => {
    setEntries((es) => es.filter((x) => x.id !== en.id));
    await api.del(`/entries/${en.id}`);
    reloadFriends();
  };
  const d = daysUntilBirthday(friend.birthday);
  const a = age(friend.birthday);
  return (
    <Sheet open={!!friend} onClose={onClose} title="" wide actions={<button className="icon-btn plain" aria-label="Bearbeiten" onClick={() => onEdit(friend)}><Pencil size={20} /></button>}>
      <div className="c-pink stack">
        <div className="row" style={{ gap: 14 }}>
          <motion.span style={{ display: 'grid' }} initial={{ scale: 0.5, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }}><Avatar user={{ ...friend, color: friend.color || COLORS[3] }} size={76} /></motion.span>
          <div className="grow">
            <h1 style={{ fontSize: 28 }}>{friend.name}</h1>
            {friend.birthday && <p className="muted bold row" style={{ gap: 6 }}><Cake size={16} /> {fmt(friend.birthday, { day: 'numeric', month: 'long' })}{d != null && ` · ${d === 0 ? 'heute!' : `in ${d} Tagen`}`}{a ? ` · wird ${a}` : ''}</p>}
          </div>
        </div>
        {friend.notes && <div className="card flat"><p style={{ whiteSpace: 'pre-wrap' }} className="bold">{friend.notes}</p></div>}

        <div style={{ overflowX: 'auto' }}><Seg value={type} onChange={setType} options={Object.entries(TYPES).map(([k, v]) => [k, v.label])} /></div>

        <form className="stack" onSubmit={add} style={{ gap: 8 }}>
          <div className="quick-add">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={TYPES[type].ph} />
            {type === 'memory' && (
              <label className="btn ghost photo-pick" aria-label="Foto auswählen">
                {photo ? <img src={photo.preview} alt="" /> : <ImagePlus size={22} />}
                <input type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) setPhoto({ file, preview: URL.createObjectURL(file) }); e.target.value = ''; }} />
              </label>
            )}
            <button className="btn" type="submit" aria-label={`${TYPES[type].one} hinzufügen`} disabled={!title.trim() || busy}>{busy ? <Loader2 size={22} className="spin" /> : <Plus size={22} strokeWidth={3} />}</button>
          </div>
          {photo && <button type="button" className="badge" style={{ border: 0, cursor: 'pointer', justifySelf: 'start' }} onClick={() => setPhoto(null)}><X size={12} /> Foto entfernen</button>}
          {type !== 'gift' && <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Datum (optional)" />}
        </form>

        <AnimatePresence mode="wait">
          <motion.div key={type} className="list" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }}>
            <AnimatePresence initial={false}>
              {shown.map((en) => (
                <SwipeRow key={en.id} onDelete={() => remove(en)}>
                  <div className={`item ${en.done ? 'done' : ''}`}>
                    {type !== 'memory' ? <Check checked={!!en.done} onChange={(v) => toggle(en, v)} label={type === 'gift' ? 'Verschenkt' : 'Erledigt'} />
                      : en.image ? <button type="button" className="memory-thumb" onClick={() => setBig(en)} aria-label="Foto groß anzeigen"><img src={en.image} alt="" loading="lazy" /></button>
                        : <label className="memory-thumb empty" aria-label="Foto hinzufügen"><Camera size={18} /><input type="file" accept="image/*" hidden onChange={(e) => { addPhoto(en, e.target.files?.[0]); e.target.value = ''; }} /></label>}
                    <div className="grow">
                      <div className="title">{en.title}</div>
                      {(en.date || (type === 'gift' && en.done)) && (
                        <div className="meta">
                          {en.date && <span className={`badge ${type === 'reminder' && !en.done && en.date <= new Date().toISOString().slice(0, 10) ? 'accent' : ''}`}>{type === 'memory' ? fmt(en.date, { day: 'numeric', month: 'long', year: 'numeric' }) : relDay(en.date)}</span>}
                          {type === 'gift' && en.done ? <span className="row" style={{ gap: 4 }}><CheckIcon size={12} /> verschenkt</span> : null}
                        </div>
                      )}
                    </div>
                    <DelBtn onClick={() => remove(en)} />
                  </div>
                </SwipeRow>
              ))}
            </AnimatePresence>
            {entries && !shown.length && <Empty icon={TYPES[type].empty[0]} title={TYPES[type].empty[1]} text={TYPES[type].empty[2]} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {big && (
          <motion.div className="lightbox" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setBig(null)}>
            <motion.img src={big.image} alt={big.title} initial={{ scale: 0.9 }} animate={{ scale: 1 }} />
            <p>{big.title}{big.date ? ` · ${fmt(big.date, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

function FriendEdit({ friend, onClose, onSaved, onDeleted }) {
  const { toast } = useApp();
  const [f, setF] = useState(() => friend && { name: friend.name || '', color: friend.color || COLORS[3], birthday: friend.birthday || '', notes: friend.notes || '' });
  const [confirm, setConfirm] = useState(false);
  if (!f) return <Sheet open={false} onClose={onClose} title="" />;
  const saveIt = async () => {
    if (!f.name.trim()) return;
    const body = { ...f, name: f.name.trim() };
    const r = friend.id ? await api.patch(`/friends/${friend.id}`, body) : await api.post('/friends', body);
    haptic('success');
    toast(friend.id ? 'Gespeichert' : `${r.name} ist dabei!`, UserPlus);
    onSaved(r);
    onClose();
  };
  const del = async () => { await api.del(`/friends/${friend.id}`); toast('Entfernt', Hand); onDeleted(); onClose(); };
  return (
    <Sheet open={!!friend} onClose={onClose} title={friend.id ? 'Bearbeiten' : 'Neuer Freund'}>
      <div className="stack">
        <Field label="Name"><input className="input" autoFocus={!friend.id} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="z. B. Lena" /></Field>
        <Field label="Geburtstag"><input type="date" className="input" value={f.birthday} onChange={(e) => setF({ ...f, birthday: e.target.value })} /></Field>
        <Field label="Farbe"><ColorPicker value={f.color} colors={COLORS} onChange={(color) => setF({ ...f, color })} /></Field>
        <Field label="Notizen (Lieblingsessen, Allergien, Kinder…)"><textarea className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Button onClick={saveIt} disabled={!f.name.trim()}>Speichern</Button>
        {friend.id && (confirm
          ? <div className="row"><Button variant="ghost" block onClick={() => setConfirm(false)}>Abbrechen</Button><Button variant="danger" block icon={Trash2} onClick={del}>Wirklich entfernen</Button></div>
          : <Button variant="ghost" small icon={Trash2} onClick={() => setConfirm(true)}>Entfernen</Button>)}
      </div>
    </Sheet>
  );
}
