import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Settings2, Trash2, ChevronDown, Lock, Users, CalendarDays, StickyNote, Apple, Sparkles, PartyPopper, Brush, ListPlus } from 'lucide-react';
import { ListIcon } from '../icons.jsx';
import { useApp, Sheet, Button, Field, Check, Empty, SwipeRow, DelBtn, IconBtn, Toggle, Avatar, IconPicker, ColorPicker, PageHead } from '../ui.jsx';
import { useData, api, ymd, today, addDays, haptic, relDay, load, save, COLORS } from '../lib.js';
import Mascot from '../Mascot.jsx';

export default function Todos() {
  const { me, toast, userById } = useApp();
  const [lists, , reloadLists] = useData('/lists', ['lists', 'sync']);
  const [todos, setTodos, reloadTodos] = useData('/todos', ['todos', 'sync']);
  const [active, setActive] = useState(() => load('ld.list', null));
  const [editList, setEditList] = useState(null);
  const [editTodo, setEditTodo] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const [text, setText] = useState('');
  const [cheer, setCheer] = useState(false);

  const visible = (lists || []).filter((l) => l.shared || String(l.owner) === String(me?.id));
  const list = visible.find((l) => l.id === active) || visible[0];
  useEffect(() => { if (list) save('ld.list', list.id); }, [list?.id]); // eslint-disable-line

  const items = (todos || []).filter((t) => t.list_id === list?.id);
  const open = items.filter((t) => !t.done).sort((a, b) => (a.due || '9') .localeCompare(b.due || '9') || a.id - b.id);
  const done = items.filter((t) => t.done);
  const openCount = (id) => (todos || []).filter((t) => t.list_id === id && !t.done).length;

  const add = async (e) => {
    e.preventDefault();
    if (!text.trim() || !list) return;
    const title = text.trim();
    setText('');
    haptic();
    const t = await api.post('/todos', { list_id: list.id, title });
    setTodos((ts) => [...ts, t]);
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
  const remove = async (t) => {
    setTodos((ts) => ts.filter((x) => x.id !== t.id));
    await api.del(`/todos/${t.id}`);
  };
  const dueClass = (d) => (!d ? '' : d < ymd(today()) ? 'red' : d === ymd(today()) ? 'orange' : '');

  const row = (t) => (
    <SwipeRow key={t.id} onDelete={() => remove(t)}>
      <div className={`item ${t.done ? 'done' : ''}`} onClick={() => setEditTodo(t)} style={{ cursor: 'pointer' }}>
        <Check checked={!!t.done} onChange={(v) => toggle(t, v)} color={list?.color} />
        <div className="grow">
          <div className="title">{t.title}</div>
          {(t.due || t.notes || t.apple_id) && (
            <div className="meta">
              {t.due && <span className={`badge ${dueClass(t.due)}`}><CalendarDays size={12} /> {relDay(t.due)}</span>}
              {t.notes && <StickyNote size={14} />}
              {t.apple_id && <span title="Mit Apple Erinnerungen verbunden" style={{ display: "inline-flex" }}><Apple size={14} /></span>}
            </div>
          )}
        </div>
        {t.assignee && <Avatar user={userById(t.assignee)} size={28} />}
        <DelBtn onClick={() => remove(t)} />
      </div>
    </SwipeRow>
  );

  return (
    <div className="c-purple">
      <PageHead sub="To-Dos" title={list ? <span className="row" style={{ gap: 10 }}><span className="tiny-ico" style={{ background: `${list.color}26`, color: list.color }}><ListIcon name={list.emoji} size={20} /></span>{list.name}</span> : 'Listen'}
        actions={list && <IconBtn icon={Settings2} label="Liste bearbeiten" onClick={() => setEditList(list)} />} />

      <div className="chips" style={{ marginBottom: 12 }}>
        {visible.map((l) => (
          <motion.button key={l.id} layout whileTap={{ scale: 0.92 }} className={`chip ${list?.id === l.id ? 'on' : ''}`}
            style={list?.id === l.id ? { background: l.color, borderColor: l.color, boxShadow: `0 2px 0 color-mix(in srgb, ${l.color} 70%, #000)` } : undefined}
            onClick={() => { haptic(); setActive(l.id); setShowDone(false); }}>
            <ListIcon name={l.emoji} size={15} /> {l.name} {!l.shared && <Lock size={12} />}
            {openCount(l.id) > 0 && <span className="count">{openCount(l.id)}</span>}
          </motion.button>
        ))}
        <button className="chip" onClick={() => setEditList({ name: '', emoji: 'list', color: COLORS[2], shared: 1 })}><Plus size={15} /> Neue Liste</button>
      </div>

      {list && (
        <>
          <form className="quick-add" onSubmit={add} style={{ marginBottom: 12 }}>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Zu „${list.name}“ hinzufügen…`} enterKeyHint="done" />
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
          {todos && !open.length && !cheer && <Empty icon={Sparkles} title="Nichts mehr offen" text="Genießt die Ruhe – oder fügt oben etwas hinzu." />}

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

      <ListSheet key={editList ? editList.id || 'new' : 'none'} list={editList} onClose={() => setEditList(null)} onSaved={(l) => { reloadLists(); if (l) setActive(l.id); }} onDeleted={() => { reloadLists(); reloadTodos(); setActive(null); }} />
      <TodoSheet key={editTodo?.id || 'none'} todo={editTodo} onClose={() => setEditTodo(null)} onSaved={reloadTodos} />
    </div>
  );
}

function ListSheet({ list, onClose, onSaved, onDeleted }) {
  const { me, toast } = useApp();
  const [f, setF] = useState(() => list && { name: list.name || '', emoji: list.emoji || 'list', color: list.color || COLORS[2], shared: list.shared ?? 1, apple_list: list.apple_list || '' });
  const [confirm, setConfirm] = useState(false);
  if (!f) return <Sheet open={false} onClose={onClose} title="" />;
  const saveIt = async () => {
    if (!f.name.trim()) return;
    const body = { ...f, name: f.name.trim(), shared: f.shared ? 1 : 0, owner: f.shared ? null : String(me.id) };
    const l = list.id ? await api.patch(`/lists/${list.id}`, body) : await api.post('/lists', body);
    haptic('success');
    toast(list.id ? 'Liste gespeichert' : 'Neue Liste!', ListPlus);
    onSaved(l);
    onClose();
  };
  const del = async () => { await api.del(`/lists/${list.id}`); toast('Liste gelöscht', Trash2); onDeleted(); onClose(); };
  return (
    <Sheet open={!!list} onClose={onClose} title={list.id ? 'Liste bearbeiten' : 'Neue Liste'}>
      <div className="stack">
        <Field label="Name"><input className="input" autoFocus={!list.id} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="z. B. Urlaub packen" /></Field>
        <Field label="Symbol"><IconPicker value={f.emoji} onChange={(emoji) => setF({ ...f, emoji })} /></Field>
        <Field label="Farbe"><ColorPicker value={f.color} colors={COLORS} onChange={(color) => setF({ ...f, color })} /></Field>
        <Toggle on={!!f.shared} onChange={(v) => setF({ ...f, shared: v ? 1 : 0 })}>{f.shared ? <><Users size={18} /> Gemeinsame Liste</> : <><Lock size={18} /> Nur für mich</>}</Toggle>
        <Field label="Name der Liste in Apple Erinnerungen (für Sync)"><input className="input" value={f.apple_list} onChange={(e) => setF({ ...f, apple_list: e.target.value })} placeholder={f.name || 'gleich wie oben'} /></Field>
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
            <button className={`chip ${!f.assignee ? 'on' : ''}`} onClick={() => setF({ ...f, assignee: '' })}><Users size={15} /> Egal</button>
            {users.map((u) => <button key={u.id} className={`chip ${String(f.assignee) === String(u.id) ? 'on' : ''}`} onClick={() => { haptic(); setF({ ...f, assignee: String(u.id) }); }}><Avatar user={u} size={22} /> {u.name}</button>)}
          </div>
        </Field>
        <Field label="Notizen"><textarea className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Button onClick={saveIt}>Speichern</Button>
      </div>
    </Sheet>
  );
}
