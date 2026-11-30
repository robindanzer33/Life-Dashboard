import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus, Settings2, Trash2, ChevronDown, Users, CalendarDays, StickyNote, Apple, Sparkles, Brush, ListPlus, HandHelping, Gift, RefreshCw, Unlink, Info,
} from 'lucide-react';
import { ListIcon } from '../icons.jsx';
import { useApp, Sheet, Button, Field, Check, Empty, SwipeRow, DelBtn, IconBtn, Toggle, Avatar, IconPicker, ColorPicker, PageHead } from '../ui.jsx';
import { useData, api, ymd, today, addDays, haptic, burst, relDay, load, save, COLORS } from '../lib.js';
import Mascot from '../Mascot.jsx';
import { ShortcutMaker, ListIdField, ago, syncSummary } from '../applesync.jsx';


export default function Todos() {
  const { me, toast, userById, users } = useApp();
  const [lists, , reloadLists] = useData('/lists', ['lists', 'sync']);
  const [todos, setTodos, reloadTodos] = useData('/todos', ['todos', 'sync']);
  const [active, setActive] = useState(() => load('ld.list', null));
  const [editList, setEditList] = useState(null);
  const [editTodo, setEditTodo] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const [text, setText] = useState('');
  const [cheer, setCheer] = useState(false);

  // Reihenfolge: gemeinsame Listen, dann meine, dann die der/des anderen – alle sind sichtbar
  const rank = (l) => (l.shared ? 0 : String(l.owner) === String(me?.id) ? 1 : 2);
  const all = [...(lists || [])].sort((a, b) => rank(a) - rank(b) || a.pos - b.pos || a.id - b.id);
  const list = all.find((l) => l.id === active) || all[0];
  useEffect(() => { if (list) save('ld.list', list.id); }, [list?.id]); // eslint-disable-line

  const owner = list && !list.shared ? userById(list.owner) : null;
  const isOthers = !!owner && String(owner.id) !== String(me?.id);
  const items = (todos || []).filter((t) => t.list_id === list?.id);
  const open = items.filter((t) => !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.id - b.id);
  const done = items.filter((t) => t.done);
  const openCount = (id) => (todos || []).filter((t) => t.list_id === id && !t.done).length;

  const add = async (e) => {
    e.preventDefault();
    if (!text.trim() || !list) return;
    const title = text.trim();
    setText('');
    haptic();
    const t = await api.post('/todos', { list_id: list.id, title, created_by: String(me.id) });
    setTodos((ts) => [...ts, t]);
    if (isOthers) toast(`Auf ${owner.name}s Liste gesetzt`, Gift);
  };
  const toggle = async (t, v) => {
    setTodos((ts) => ts.map((x) => (x.id === t.id ? { ...x, done: v ? 1 : 0 } : x)));
    if (v && open.length === 1 && open[0].id === t.id) {
      setCheer(true);
      setTimeout(() => setCheer(false), 2200);
      haptic('success');
    }
    await api.patch(`/todos/${t.id}`, { done: v });
  };
  const takeOver = async (e, t) => {
    e.stopPropagation();
    const mine = String(t.assignee) === String(me.id);
    if (!mine) { burst(e.currentTarget, 10); haptic('success'); }
    setTodos((ts) => ts.map((x) => (x.id === t.id ? { ...x, assignee: mine ? null : String(me.id) } : x)));
    await api.patch(`/todos/${t.id}`, { assignee: mine ? null : String(me.id) });
    if (!mine) toast(isOthers ? `Du übernimmst das für ${owner.name}` : 'Du übernimmst das', HandHelping);
  };
  const remove = async (t) => {
    setTodos((ts) => ts.filter((x) => x.id !== t.id));
    await api.del(`/todos/${t.id}`);
  };
  const dueClass = (d) => (!d ? '' : d < ymd(today()) ? 'red' : d === ymd(today()) ? 'orange' : '');

  const row = (t) => {
    const helper = t.assignee ? userById(t.assignee) : null;
    const from = t.created_by && owner && String(t.created_by) !== String(owner.id) ? userById(t.created_by) : null;
    const mine = String(t.assignee) === String(me?.id);
    return (
      <SwipeRow key={t.id} onDelete={() => remove(t)}>
        <div className={`item ${t.done ? 'done' : ''}`} onClick={() => setEditTodo(t)} style={{ cursor: 'pointer' }}>
          <Check checked={!!t.done} onChange={(v) => toggle(t, v)} color={list?.color} />
          <div className="grow">
            <div className="title">{t.title}</div>
            {(t.due || t.notes || helper || from) && (
              <div className="meta">
                {t.due && <span className={`badge ${dueClass(t.due)}`}><CalendarDays size={12} /> {relDay(t.due)}</span>}
                {from && <span className="badge accent"><Gift size={12} /> von {from.name}</span>}
                {helper && <span className="badge accent"><HandHelping size={12} /> {mine ? 'du übernimmst' : `${helper.name} übernimmt`}</span>}
                {t.notes && <StickyNote size={14} />}
              </div>
            )}
          </div>
          {!t.done && (
            helper && !mine
              ? <Avatar user={helper} size={30} />
              : <motion.button whileTap={{ scale: 0.85 }} className={`take ${mine ? 'on' : ''}`} onClick={(e) => takeOver(e, t)} aria-label={mine ? 'Doch nicht übernehmen' : 'Übernehmen'} title={mine ? 'Doch nicht übernehmen' : 'Ich übernehme das'}>
                  <HandHelping size={18} strokeWidth={2.5} />
                </motion.button>
          )}
          <DelBtn onClick={() => remove(t)} />
        </div>
      </SwipeRow>
    );
  };

  const groupStart = (l, i) => i > 0 && rank(all[i - 1]) !== rank(l);

  return (
    <div className="c-purple">
      <PageHead sub={list ? (list.shared ? 'Gemeinsame Liste' : isOthers ? `Liste von ${owner.name}` : 'Meine Liste') : 'To-Dos'}
        title={list ? <span className="row" style={{ gap: 10 }}><span className="tiny-ico" style={{ background: `${list.color}26`, color: list.color }}><ListIcon name={list.emoji} size={20} /></span>{list.name}</span> : 'Listen'}
        actions={list && <IconBtn icon={Settings2} label="Liste bearbeiten" onClick={() => setEditList(list)} />} />

      <div className="chips" style={{ marginBottom: 10 }}>
        {all.map((l, i) => {
          const o = !l.shared ? userById(l.owner) : null;
          return (
            <span key={l.id} className="row" style={{ gap: 8, flex: '0 0 auto' }}>
              {groupStart(l, i) && <span className="chip-sep" />}
              <motion.button layout whileTap={{ scale: 0.92 }} className={`chip ${list?.id === l.id ? 'on' : ''}`}
                style={list?.id === l.id ? { background: l.color, borderColor: l.color, boxShadow: `0 2px 0 color-mix(in srgb, ${l.color} 70%, #000)` } : undefined}
                onClick={() => { haptic(); setActive(l.id); setShowDone(false); }}>
                {o ? <Avatar user={o} size={20} /> : <ListIcon name={l.emoji} size={15} />} {l.name}
                {l.apple_list && <Apple size={12} />}
                {openCount(l.id) > 0 && <span className="count">{openCount(l.id)}</span>}
              </motion.button>
            </span>
          );
        })}
        <span className="chip-sep" />
        <button className="chip" onClick={() => setEditList({ name: '', emoji: 'list', color: COLORS[2], shared: 1 })}><Plus size={15} /> Neue Liste</button>
      </div>

      {list && (
        <>
          {list.apple_list && (
            <div className="row wrap" style={{ marginBottom: 12, gap: 8 }}>
              <span className="badge"><Apple size={12} /> {list.last_sync ? `Abgeglichen ${ago(list.last_sync)}` : 'Wartet auf ersten Abgleich'}</span>
            </div>
          )}

          {isOthers && (
            <motion.div className="card tint row" style={{ marginBottom: 12 }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              <Avatar user={owner} size={40} />
              <p className="bold tiny grow">Das hat {owner.name} gerade vor. Tipp auf <HandHelping size={14} style={{ verticalAlign: -2 }} />, um etwas zu übernehmen, oder setz etwas für {owner.name} auf die Liste.</p>
            </motion.div>
          )}

          <form className="quick-add" onSubmit={add} style={{ marginBottom: 12 }}>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={isOthers ? `Für ${owner.name} hinzufügen…` : `Zu „${list.name}“ hinzufügen…`} enterKeyHint="done" />
            <button className="btn" type="submit" aria-label="Hinzufügen" disabled={!text.trim()} style={{ '--b': list.color }}><Plus size={22} strokeWidth={3} /></button>
          </form>

          <AnimatePresence>
            {cheer && (
              <motion.div className="card tint row" style={{ marginBottom: 12 }} initial={{ opacity: 0, scale: 0.9, height: 0 }} animate={{ opacity: 1, scale: 1, height: 'auto' }} exit={{ opacity: 0, height: 0, marginBottom: 0 }}>
                <Mascot size={54} mood="party" /><h3>Liste leer gefegt!</h3>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="list">
            <AnimatePresence initial={false}>{open.map(row)}</AnimatePresence>
          </div>
          {todos && !open.length && !cheer && <Empty icon={Sparkles} title="Nichts mehr offen" text={isOthers ? `${owner.name} hat gerade nichts vor.` : 'Genießt die Ruhe – oder fügt oben etwas hinzu.'} />}

          {done.length > 0 && (
            <>
              <button className="section-title" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => { haptic(); setShowDone(!showDone); }}>
                <motion.span animate={{ rotate: showDone ? 0 : -90 }} style={{ display: 'grid' }}><ChevronDown size={16} /></motion.span>
                Erledigt ({done.length})
              </button>
              <AnimatePresence>
                {showDone && (
                  <motion.div className="list" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
                    <AnimatePresence initial={false}>{done.map(row)}</AnimatePresence>
                    <Button variant="ghost" small icon={Trash2} onClick={async () => { for (const t of done) await api.del(`/todos/${t.id}`); reloadTodos(); toast('Aufgeräumt', Brush); }}>Erledigte löschen</Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </>
      )}

      <ListSheet key={editList ? editList.id || 'new' : 'none'} list={editList} users={users} onClose={() => setEditList(null)} onSaved={(l) => { reloadLists(); if (l) setActive(l.id); }} onDeleted={() => { reloadLists(); reloadTodos(); setActive(null); }} />
      <TodoSheet key={editTodo?.id || 'none'} todo={editTodo} onClose={() => setEditTodo(null)} onSaved={reloadTodos} />
    </div>
  );
}

function ListSheet({ list, onClose, onSaved, onDeleted }) {
  const { me, toast, users, userById, openSettings } = useApp();
  const [f, setF] = useState(() => list && {
    name: list.name || '', emoji: list.emoji || 'list', color: list.color || COLORS[2],
    owner: list.id ? (list.shared ? 'both' : String(list.owner)) : 'both',
    apple: !!list.apple_list, apple_list: list.apple_list || '', apple_list_id: list.apple_list_id || '',
  });
  const [confirm, setConfirm] = useState(false);
  if (!f) return <Sheet open={false} onClose={onClose} title="" />;
  const appleName = f.apple ? (f.apple_list.trim() || f.name.trim()) : null;
  const saveIt = async () => {
    if (!f.name.trim()) return;
    const body = {
      name: f.name.trim(), emoji: f.emoji, color: f.color,
      shared: f.owner === 'both' ? 1 : 0, owner: f.owner === 'both' ? null : f.owner,
      apple_list: appleName,
      apple_list_id: appleName ? f.apple_list_id.trim() || null : null,
    };
    const l = list.id ? await api.patch(`/lists/${list.id}`, body) : await api.post('/lists', body);
    if (list.id && (list.apple_list || null) !== appleName) await api.patch(`/lists/${list.id}/apple-reset`, {});
    haptic('success');
    toast(list.id ? 'Liste gespeichert' : 'Neue Liste!', ListPlus);
    onSaved(l);
    onClose();
  };
  const resetSync = async () => {
    await api.patch(`/lists/${list.id}/apple-reset`, {});
    toast('Verbindung zurückgesetzt', Unlink);
    onSaved(null);
  };
  const del = async () => { await api.del(`/lists/${list.id}`); toast('Liste gelöscht', Trash2); onDeleted(); onClose(); };
  const ownerOpts = [['both', 'Gemeinsam', <Users key="b" size={15} />], ...users.map((u) => [String(u.id), u.id === me?.id ? `Meine (${u.name})` : u.name, <Avatar key={u.id} user={u} size={20} />])];
  return (
    <Sheet open={!!list} onClose={onClose} title={list.id ? 'Liste bearbeiten' : 'Neue Liste'}>
      <div className="stack">
        <Field label="Name"><input className="input" autoFocus={!list.id} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="z. B. Urlaub packen" /></Field>
        <Field label="Wem gehört die Liste?">
          <div className="chips">
            {ownerOpts.map(([v, l, ico]) => <button key={v} className={`chip ${f.owner === v ? 'on' : ''}`} onClick={() => { haptic(); setF({ ...f, owner: v }); }}>{ico} {l}</button>)}
          </div>
          <p className="muted tiny bold" style={{ paddingLeft: 4 }}>Ihr seht alle Listen gegenseitig – so wisst ihr, was beim anderen ansteht.</p>
        </Field>
        <Field label="Symbol"><IconPicker value={f.emoji} onChange={(emoji) => setF({ ...f, emoji })} /></Field>
        <Field label="Farbe"><ColorPicker value={f.color} colors={COLORS} onChange={(color) => setF({ ...f, color })} /></Field>

        <div className="card flat stack">
          <Toggle on={f.apple} onChange={(v) => setF({ ...f, apple: v })}><Apple size={18} /> Mit Apple Erinnerungen verbinden</Toggle>
          {f.apple && (
            <>
              <Field label="Name der Liste in Erinnerungen"><input className="input" value={f.apple_list} onChange={(e) => setF({ ...f, apple_list: e.target.value })} placeholder={f.name || 'z. B. Einkaufen'} /></Field>
              <ListIdField name={appleName} value={f.apple_list_id} onChange={(v) => setF({ ...f, apple_list_id: v })} />
              {list.sync_user
                ? <div className="row"><p className="muted tiny bold grow">Wird über das iPhone von {userById(list.sync_user)?.name} abgeglichen, zuletzt {ago(list.last_sync)}.{list.last_result && <><br />{syncSummary(list.last_result)}</>}</p><Button variant="ghost" small icon={RefreshCw} onClick={resetSync}>Zurücksetzen</Button></div>
                : <p className="muted tiny bold">Noch nicht abgeglichen. Die Liste wird von dem iPhone synchronisiert, das sich zuerst meldet.</p>}
              {list.id && list.apple_list && list.apple_list === appleName && (list.apple_list_id || '') === f.apple_list_id.trim().toUpperCase()
                ? <ShortcutMaker list={list} />
                : <p className="muted tiny bold">Speichern, dann kannst du hier den fertigen Kurzbefehl für diese Liste erstellen.</p>}
              <button className="badge" style={{ border: 0, cursor: 'pointer', justifySelf: 'start' }} onClick={() => { onClose(); openSettings(); }}><Info size={12} /> Sync-Schlüssel und Anleitung</button>
            </>
          )}
        </div>

        <Button onClick={saveIt} disabled={!f.name.trim()}>Speichern</Button>
        {list.id && (confirm
          ? <div className="row"><Button variant="ghost" block onClick={() => setConfirm(false)}>Abbrechen</Button><Button variant="danger" block onClick={del}>Mit allen Aufgaben löschen</Button></div>
          : <Button variant="ghost" small icon={Trash2} onClick={() => setConfirm(true)}>Liste löschen</Button>)}
      </div>
    </Sheet>
  );
}

function TodoSheet({ todo, onClose, onSaved }) {
  const { users } = useApp();
  const [f, setF] = useState(() => todo && { title: todo.title, due: todo.due || '', notes: todo.notes || '', assignee: todo.assignee || '' });
  if (!f) return <Sheet open={false} onClose={onClose} title="" />;
  const saveIt = async () => {
    await api.patch(`/todos/${todo.id}`, { ...f, title: f.title.trim() || todo.title });
    haptic('success');
    onSaved();
    onClose();
  };
  const quick = [['Heute', ymd(today())], ['Morgen', ymd(addDays(today(), 1))], ['Nächste Woche', ymd(addDays(today(), 7))]];
  return (
    <Sheet open={!!todo} onClose={onClose} title="Aufgabe">
      <div className="stack">
        <Field label="Was?"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Fällig">
          <div className="chips">
            {quick.map(([l, d]) => <button key={l} className={`chip ${f.due === d ? 'on' : ''}`} onClick={() => { haptic(); setF({ ...f, due: f.due === d ? '' : d }); }}>{l}</button>)}
          </div>
          <input type="date" className="input" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
        </Field>
        <Field label="Wer macht's?">
          <div className="chips">
            <button className={`chip ${!f.assignee ? 'on' : ''}`} onClick={() => setF({ ...f, assignee: '' })}><Users size={15} /> Offen</button>
            {users.map((u) => <button key={u.id} className={`chip ${String(f.assignee) === String(u.id) ? 'on' : ''}`} onClick={() => { haptic(); setF({ ...f, assignee: String(u.id) }); }}><Avatar user={u} size={22} /> {u.name}</button>)}
          </div>
        </Field>
        <Field label="Notizen"><textarea className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Button onClick={saveIt}>Speichern</Button>
      </div>
    </Sheet>
  );
}
