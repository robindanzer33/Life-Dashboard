import { useMemo, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft, ChevronRight, Plus, Upload, RefreshCw, Trash2, MapPin, Link2, Users, Layers, CalendarDays, CalendarCheck,
  UtensilsCrossed, ListChecks, Cake, BellRing, FileUp, Rss, PartyPopper, AlertTriangle, Sun,
} from 'lucide-react';
import { useApp, Sheet, Button, IconBtn, Field, Toggle, Avatar, Fab, PageHead, Check, stagger } from '../ui.jsx';
import { useData, api, ymd, today, addDays, startOfWeek, fmt, timeOf, WD, haptic, greeting, relDay } from '../lib.js';
import { FoodArt } from '../icons.jsx';
import Mascot from '../Mascot.jsx';

const SLOT = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend' };

function OwnerChips({ value, onChange, withAll }) {
  const { users } = useApp();
  const opts = [
    ...(withAll ? [['all', 'Alle', <Layers key="a" size={16} />]] : []),
    ...users.map((u) => [String(u.id), u.name, <Avatar key={u.id} user={u} size={22} />]),
    ['both', 'Gemeinsam', <Users key="b" size={16} />],
  ];
  return (
    <div className="chips">
      {opts.map(([v, label, ico]) => (
        <button key={v} type="button" className={`chip ${value === v ? 'on' : ''}`} onClick={() => { haptic(); onChange(v); }}>{ico} {label}</button>
      ))}
    </div>
  );
}

function EventSheet({ event, onClose, onSaved }) {
  const { toast } = useApp();
  const [f] = useState(() => {
    if (!event) return null;
    const d = event.start?.slice(0, 10);
    return {
      title: event.title || '', all_day: !!event.all_day, date: d, endDate: (event.end || event.start || '').slice(0, 10) || d,
      from: timeOf(event.start) || '18:00', to: timeOf(event.end) || '19:00',
      location: event.location || '', notes: event.notes || '', owner: event.owner || 'both',
    };
  });
  const [form, setForm] = useState(f);
  if (!form) return null;
  const set = (k) => (e) => setForm((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const readOnly = !!event?.feed_id;
  const save = async () => {
    if (!form.title.trim()) return;
    const end = form.endDate < form.date ? form.date : form.endDate;
    const body = {
      title: form.title.trim(), all_day: form.all_day, owner: form.owner, location: form.location, notes: form.notes,
      start: form.all_day ? form.date : `${form.date}T${form.from}`,
      end: form.all_day ? end : `${end}T${form.to}`,
    };
    if (event.id) await api.patch(`/events/${event.id}`, body);
    else await api.post('/events', body);
    haptic('success');
    toast(event.id ? 'Termin gespeichert' : 'Termin eingetragen', CalendarCheck);
    onSaved();
    onClose();
  };
  const del = async () => {
    await api.del(`/events/${event.id}`);
    toast('Termin gelöscht', Trash2);
    onSaved();
    onClose();
  };
  return (
    <Sheet open={!!event} onClose={onClose} title={event?.id ? (readOnly ? event.title : 'Termin bearbeiten') : 'Neuer Termin'}>
      {readOnly ? (
        <div className="stack">
          <p className="bold">{fmt(form.date, { weekday: 'long', day: 'numeric', month: 'long' })}{!form.all_day && ` · ${form.from}–${form.to}`}</p>
          {form.location && <p className="row muted bold"><MapPin size={16} /> {form.location}</p>}
          {form.notes && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{form.notes}</p>}
          <p className="badge"><Link2 size={13} /> Aus abonniertem Kalender – dort bearbeiten</p>
        </div>
      ) : (
        <div className="stack">
          <Field label="Was?"><input className="input" autoFocus value={form.title} onChange={set('title')} placeholder="z. B. Abendessen bei Mama" onKeyDown={(e) => e.key === 'Enter' && save()} /></Field>
          <Field label="Für wen?"><OwnerChips value={form.owner} onChange={set('owner')} /></Field>
          <Toggle on={form.all_day} onChange={set('all_day')}>Ganztägig</Toggle>
          <div className="grid-2">
            <Field label="Von"><input type="date" className="input" value={form.date} onChange={(e) => setForm((x) => ({ ...x, date: e.target.value, endDate: x.endDate < e.target.value ? e.target.value : x.endDate }))} /></Field>
            <Field label="Bis"><input type="date" className="input" value={form.endDate} onChange={set('endDate')} /></Field>
          </div>
          {!form.all_day && (
            <div className="grid-2">
              <Field label="Beginn"><input type="time" className="input" value={form.from} onChange={set('from')} /></Field>
              <Field label="Ende"><input type="time" className="input" value={form.to} onChange={set('to')} /></Field>
            </div>
          )}
          <Field label="Ort"><input className="input" value={form.location} onChange={set('location')} placeholder="optional" /></Field>
          <Field label="Notizen"><textarea className="input" value={form.notes} onChange={set('notes')} placeholder="optional" /></Field>
          <div className="row">
            {event?.id && <Button variant="danger" icon={Trash2} onClick={del} aria-label="Löschen" />}
            <Button block onClick={save} disabled={!form.title.trim()}>Speichern</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function ImportSheet({ open, onClose, onDone }) {
  const { toast, users } = useApp();
  const [feeds, , reloadFeeds] = useData(open ? '/feeds' : null, ['feeds']);
  const [owner, setOwner] = useState('both');
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const importFile = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await api.post('/calendar/import', { text: await file.text(), owner });
      toast(`${r.count} Termine importiert`, PartyPopper);
      onDone();
    } catch (e) { toast(e.message, AlertTriangle); }
    setBusy(false);
  };
  const addFeed = async () => {
    if (!url.trim()) return;
    setBusy(true);
    try {
      const feed = await api.post('/feeds', { name: name.trim() || 'Kalender', url: url.trim(), owner });
      const r = await api.post(`/feeds/${feed.id}/sync`);
      toast(`Abonniert – ${r.count} Termine`, Rss);
      setUrl(''); setName('');
      onDone();
    } catch (e) { toast(`Konnte nicht laden: ${e.message}`, AlertTriangle); }
    reloadFeeds();
    setBusy(false);
  };
  const sync = async (f) => {
    try { const r = await api.post(`/feeds/${f.id}/sync`); toast(`${r.count} Termine aktualisiert`, RefreshCw); onDone(); }
    catch (e) { toast(e.message, AlertTriangle); }
    reloadFeeds();
  };
  const ownerName = (o) => (o === 'both' ? 'Gemeinsam' : users.find((u) => String(u.id) === String(o))?.name);

  return (
    <Sheet open={open} onClose={onClose} title="Kalender importieren">
      <div className="stack-lg">
        <Field label="Termine gehören zu"><OwnerChips value={owner} onChange={setOwner} /></Field>
        <div className="card flat stack">
          <div className="row"><span className="tiny-ico"><FileUp size={18} /></span><h3>.ics-Datei</h3></div>
          <p className="muted tiny bold">Einmaliger Import, z. B. ein Export aus Apple Kalender oder Outlook.</p>
          <input ref={fileRef} type="file" accept=".ics,text/calendar" hidden onChange={(e) => importFile(e.target.files[0])} />
          <Button variant="ghost" icon={Upload} disabled={busy} onClick={() => fileRef.current.click()}>Datei auswählen</Button>
        </div>
        <div className="card flat stack">
          <div className="row"><span className="tiny-ico"><Rss size={18} /></span><h3>Kalender abonnieren</h3></div>
          <p className="muted tiny bold">Bleibt automatisch aktuell (alle 30 Min). iCloud: Kalender teilen → „Öffentlicher Kalender“ → Link kopieren. Google: Einstellungen → „Privatadresse im iCal-Format“.</p>
          <input className="input" placeholder="Name, z. B. Arbeit" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input" placeholder="webcal://… oder https://….ics" value={url} onChange={(e) => setUrl(e.target.value)} />
          <Button disabled={busy || !url.trim()} onClick={addFeed}>{busy ? 'Lädt…' : 'Abonnieren'}</Button>
        </div>
        {feeds?.length > 0 && (
          <div className="list">
            {feeds.map((f) => (
              <div key={f.id} className="item">
                <div className="grow">
                  <div className="title">{f.name}</div>
                  <div className="meta">
                    <span>{ownerName(f.owner)}</span>
                    <span>{f.last_error ? `Fehler: ${f.last_error}` : f.last_sync ? `Stand ${new Date(f.last_sync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
                  </div>
                </div>
                <IconBtn icon={RefreshCw} label="Jetzt aktualisieren" plain onClick={() => sync(f)} />
                <IconBtn icon={Trash2} label="Abo entfernen" plain onClick={async () => { await api.del(`/feeds/${f.id}`); reloadFeeds(); onDone(); }} />
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}

// ---------- Tagesübersicht unter / neben dem Kalender ----------
function DaySection({ icon: Icon, title, color, action, children }) {
  return (
    <motion.section className={`day-sec c-${color}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="day-sec-head">
        <span className="tiny-ico"><Icon size={17} strokeWidth={2.6} /></span>
        <h3 className="grow">{title}</h3>
        {action}
      </div>
      {children}
    </motion.section>
  );
}

function DayPanel({ sel, events, onEdit, onAdd }) {
  const { ownerColor, userById, me, go } = useApp();
  const t = ymd(today());
  const isToday = sel === t;
  const [meals] = useData(`/meals?from=${sel}&to=${sel}`, ['meals', 'recipes']);
  const [todos, setTodos] = useData('/todos', ['todos', 'sync']);
  const [lists] = useData('/lists', ['lists']);
  const [friends] = useData('/friends', ['friends']);
  const [reminders] = useData('/entries', ['entries', 'friends']);

  const visible = new Set((lists || []).filter((l) => l.shared || String(l.owner) === String(me?.id)).map((l) => l.id));
  const due = (todos || []).filter((x) => visible.has(x.list_id) && x.due && (isToday ? x.due <= sel && (!x.done || x.due === sel) : x.due === sel));
  const openDue = due.filter((x) => !x.done).length;
  const bdays = (friends || []).filter((f) => f.birthday && f.birthday.slice(5) === sel.slice(5));
  const rems = (reminders || []).filter((r) => r.date === sel);

  const toggle = async (x, v) => {
    setTodos((ts) => ts.map((y) => (y.id === x.id ? { ...y, done: v ? 1 : 0 } : y)));
    await api.patch(`/todos/${x.id}`, { done: v });
  };

  const tip = !todos ? '…'
    : bdays.length ? `Heute hat ${bdays[0].name} Geburtstag!`
    : due.length && !openDue ? 'Alles für heute erledigt – stark!'
    : openDue ? `Noch ${openDue} ${openDue === 1 ? 'Aufgabe' : 'Aufgaben'} für heute. Ihr schafft das!`
    : meals?.length ? `Heute gibt's ${meals[0].recipe_title || meals[0].title}. Lecker!`
    : 'Ein entspannter Tag. Plant doch was Schönes!';

  return (
    <div className="day-panel">
      <div className="row" style={{ margin: '14px 4px 10px' }}>
        <div className="grow">
          <div className="section-title" style={{ margin: 0 }}>{relDay(sel)}</div>
          <h2>{fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        </div>
      </div>

      {isToday && (
        <div className="hero" style={{ marginBottom: 12 }}>
          <Mascot size={64} mood={due.length && !openDue ? 'party' : openDue ? 'calm' : 'happy'} />
          <motion.div className="bubble" key={tip} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>{tip}</motion.div>
        </div>
      )}

      <div className="stack">
        <DaySection icon={CalendarDays} title="Termine" color="blue" action={<IconBtn icon={Plus} label="Termin hinzufügen" plain size={18} onClick={onAdd} />}>
          {events.length ? (
            <div className="list">
              <AnimatePresence mode="popLayout">
                {events.map((e, i) => (
                  <motion.div key={e.id} layout {...stagger(i)} whileTap={{ scale: 0.98 }} className="ev" onClick={() => { haptic(); onEdit(e); }}>
                    <span className="bar" style={{ background: ownerColor(e.owner) }} />
                    <div className="grow">
                      <div className="bold">{e.title}</div>
                      <div className="muted tiny bold">{e.all_day ? 'Ganztägig' : `${timeOf(e.start)} – ${timeOf(e.end)}`}{e.location ? ` · ${e.location}` : ''}</div>
                    </div>
                    {e.owner !== 'both' ? <Avatar user={userById(e.owner)} size={28} /> : <span className="tiny-ico" title="Gemeinsam" style={{ width: 28, height: 28, borderRadius: 10 }}><Users size={15} /></span>}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          ) : <button className="add-slot" style={{ width: '100%' }} onClick={onAdd}><Plus size={15} /> Termin eintragen</button>}
        </DaySection>

        <DaySection icon={UtensilsCrossed} title="Essen" color="green" action={<IconBtn icon={ChevronRight} label="Zum Essensplan" plain size={18} onClick={() => go('food')} />}>
          {meals?.length ? (
            <div className="list">
              {meals.map((m) => (
                <div key={m.id} className={`meal ${m.done ? 'done' : ''}`}>
                  {m.recipe_image ? <img src={m.recipe_image} alt="" /> : <span className="thumb"><FoodArt title={m.recipe_title || m.title} size={17} /></span>}
                  <span className="grow">{m.recipe_title || m.title}</span>
                  <span className="badge">{SLOT[m.slot]}</span>
                </div>
              ))}
            </div>
          ) : <button className="add-slot" style={{ width: '100%' }} onClick={() => go('food')}><Plus size={15} /> Essen planen</button>}
        </DaySection>

        {due.length > 0 && (
          <DaySection icon={ListChecks} title={isToday ? 'Heute fällig' : 'Fällig'} color="purple" action={<IconBtn icon={ChevronRight} label="Zu den To-Dos" plain size={18} onClick={() => go('todos')} />}>
            <div className="list">
              {due.map((x) => (
                <div key={x.id} className={`row ${x.done ? 'muted' : ''}`} style={{ minHeight: 38 }}>
                  <Check checked={!!x.done} onChange={(v) => toggle(x, v)} />
                  <span className="bold grow" style={{ textDecoration: x.done ? 'line-through' : 'none' }}>{x.title}</span>
                  {x.due < sel && !x.done && <span className="badge red">überfällig</span>}
                </div>
              ))}
            </div>
          </DaySection>
        )}

        {(bdays.length > 0 || rems.length > 0) && (
          <DaySection icon={Cake} title="Freunde" color="pink" action={<IconBtn icon={ChevronRight} label="Zu den Freunden" plain size={18} onClick={() => go('friends')} />}>
            <div className="timeline">
              {bdays.map((f) => (
                <div key={`b${f.id}`} className="tl-item"><Avatar user={f} size={30} /><span className="bold grow">{f.name} hat Geburtstag</span><Cake size={18} className="muted" /></div>
              ))}
              {rems.map((r) => (
                <div key={`r${r.id}`} className="tl-item"><span className="tiny-ico" style={{ width: 30, height: 30 }}><BellRing size={15} /></span><span className="bold grow">{r.title} <span className="muted">· {r.friend_name}</span></span></div>
              ))}
            </div>
          </DaySection>
        )}
      </div>
    </div>
  );
}

export default function Calendar() {
  const { ownerColor, me, users } = useApp();
  const [month, setMonth] = useState(() => { const d = today(); d.setDate(1); return d; });
  const [sel, setSel] = useState(() => ymd(today()));
  const [dir, setDir] = useState(0);
  const [filter, setFilter] = useState('all');
  const [edit, setEdit] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const gridStart = startOfWeek(month);
  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)), [month]); // eslint-disable-line
  const from = ymd(days[0]);
  const to = ymd(days[41]);
  const [events, , reload] = useData(`/events?from=${from}&to=${to}`, ['events', 'feeds', 'calendar']);
  const [friends] = useData('/friends', ['friends']);

  const shown = (events || []).filter((e) => filter === 'all' || e.owner === filter || (filter !== 'both' && e.owner === 'both'));
  const on = (d) => shown.filter((e) => e.start.slice(0, 10) <= d && (e.end || e.start).slice(0, 10) >= d);
  const bdayOn = (d) => (friends || []).filter((f) => f.birthday && f.birthday.slice(5) === d.slice(5));
  const t = ymd(today());

  const shift = (n) => { haptic(); setDir(n); setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1)); };
  const goToday = () => {
    haptic();
    const d = today();
    setDir(0);
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    setSel(ymd(d));
  };

  return (
    <div className="c-blue">
      <PageHead sub={`${greeting()}${me ? `, ${me.name}` : ''}`} title={fmt(month, { month: 'long', year: 'numeric' })}
        actions={<IconBtn icon={Upload} label="Kalender importieren" onClick={() => setImportOpen(true)} />} />

      <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: "1 1 280px", minWidth: 0 }}><OwnerChips value={filter} onChange={setFilter} withAll /></div>
        <div className="row" style={{ gap: 6 }}>
          <IconBtn icon={ChevronLeft} label="Vorheriger Monat" onClick={() => shift(-1)} />
          <Button variant="ghost" small icon={Sun} onClick={goToday}>Heute</Button>
          <IconBtn icon={ChevronRight} label="Nächster Monat" onClick={() => shift(1)} />
        </div>
      </div>

      <div className="cal-layout">
        <div className="card" style={{ padding: 10, overflow: 'hidden' }}>
          <div className="cal-grid" style={{ marginBottom: 4 }}>{WD.map((d) => <div key={d} className="cal-dow">{d}</div>)}</div>
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={from} className="cal-grid"
              initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }}
              transition={{ duration: 0.2 }}
              drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.15}
              onDragEnd={(e, i) => { if (i.offset.x < -60) shift(1); else if (i.offset.x > 60) shift(-1); }}
            >
              {days.map((d) => {
                const k = ymd(d);
                const evs = on(k);
                const bd = bdayOn(k);
                return (
                  <button
                    key={k}
                    className={`cal-day ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${k === t ? 'today' : ''} ${k === sel ? 'sel' : ''}`}
                    onClick={() => { haptic(); setSel(k); }}
                    onDoubleClick={() => setEdit({ start: k, owner: 'both' })}
                  >
                    <span className="num">{d.getDate()}</span>
                    <span className="cal-dots">
                      {evs.slice(0, 4).map((e) => <i key={e.id} style={{ background: ownerColor(e.owner) }} />)}
                      {bd.length > 0 && <i style={{ background: 'var(--pink)' }} />}
                    </span>
                    <span className="cal-chips">
                      {bd.map((f) => <span key={`b${f.id}`} className="cal-chip" style={{ background: 'var(--pink)' }}><Cake size={10} strokeWidth={3} /> {f.name}</span>)}
                      {evs.slice(0, 3).map((e) => <span key={e.id} className="cal-chip" title={`${e.all_day ? "" : timeOf(e.start) + " "}${e.title}`} style={{ background: ownerColor(e.owner) }}>{e.title}</span>)}
                      {evs.length > 3 && <span className="muted tiny bold">+{evs.length - 3}</span>}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          </AnimatePresence>
          <div className="cal-legend">
            {users.map((u) => <span key={u.id}><i style={{ background: ownerColor(u.id) }} />{u.name}</span>)}
            <span><i style={{ background: ownerColor('both') }} />Gemeinsam</span>
            <span><i style={{ background: 'var(--pink)' }} />Geburtstag</span>
          </div>
        </div>

        <DayPanel sel={sel} events={on(sel)} onEdit={setEdit} onAdd={() => setEdit({ start: sel, owner: 'both' })} />
      </div>

      <Fab icon={Plus} label="Neuer Termin" onClick={() => setEdit({ start: sel, owner: 'both' })} />
      <EventSheet key={edit ? edit.id || `new-${edit.start}` : 'none'} event={edit} onClose={() => setEdit(null)} onSaved={reload} />
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} onDone={reload} />
    </div>
  );
}
