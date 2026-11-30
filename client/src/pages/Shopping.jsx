import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, PackageCheck, RefreshCw, ShoppingCart, Trash2, List as ListIco, Package, AlertTriangle, CookingPot, BookOpen, Check as CheckIcon, ShoppingBasket, Apple, Unlink } from 'lucide-react';
import { CatIcon, CAT_ORDER } from '../icons.jsx';
import { useApp, PageHead, Sheet, Button, Field, Seg, Check, Empty, SwipeRow, DelBtn, IconBtn, Toggle } from '../ui.jsx';
import { useData, api, ymd, today, addDays, haptic, burst, fmtAmount, load, save } from '../lib.js';
import { ShortcutMaker, ListIdField, ago, syncSummary } from '../applesync.jsx';

const groupBy = (items) => {
  const g = new Map();
  for (const it of items) {
    const c = it.category || 'Sonstiges';
    if (!g.has(c)) g.set(c, []);
    g.get(c).push(it);
  }
  return [...g.entries()].sort((a, b) => CAT_ORDER.indexOf(a[0]) - CAT_ORDER.indexOf(b[0]));
};

function QuickAdd({ placeholder, onAdd }) {
  const [v, setV] = useState('');
  const submit = async () => {
    if (!v.trim()) return;
    const text = v.trim();
    setV('');
    haptic();
    await onAdd(text);
  };
  return (
    <form className="quick-add" onSubmit={(e) => { e.preventDefault(); submit(); }} style={{ marginBottom: 6 }}>
      <input className="input" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} enterKeyHint="done" />
      <button className="btn" type="submit" aria-label="Hinzufügen" disabled={!v.trim()}><Plus size={22} strokeWidth={3} /></button>
    </form>
  );
}

export default function Shopping() {
  const [tab, setTab] = useState(() => load('ld.shopTab', 'list'));
  return (
    <div className="c-yellow">
      <PageHead sub="Einkauf" title={tab === 'list' ? 'Einkaufsliste' : 'Vorrat'}>
        <Seg value={tab} onChange={(t) => { setTab(t); save('ld.shopTab', t); }} options={[['list', <><ListIco size={16} /> Liste</>], ['pantry', <><Package size={16} /> Vorrat</>]]} />
      </PageHead>
      {tab === 'list' ? <List /> : <Pantry />}
    </div>
  );
}

function List() {
  const { toast } = useApp();
  const [items, setItems, reload] = useData('/shopping', ['shopping']);
  const [busy, setBusy] = useState(false);
  const [apple, , reloadApple] = useData('/shopping/apple', ['shopping']);
  const [appleOpen, setAppleOpen] = useState(false);
  const open = (items || []).filter((i) => !i.checked);
  const inCart = (items || []).filter((i) => i.checked);

  const toggle = (it, v) => {
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, checked: v ? 1 : 0 } : x)));
    api.patch(`/shopping/${it.id}`, { checked: v });
  };
  const remove = async (it) => {
    setItems((xs) => xs.filter((x) => x.id !== it.id));
    await api.del(`/shopping/${it.id}`);
  };
  const checkout = async (e) => {
    burst(e.currentTarget, 16);
    const r = await api.post('/shopping/checkout');
    haptic('success');
    toast(`${r.moved} Sachen im Vorrat verstaut`, PackageCheck);
    reload();
  };
  const regenerate = async () => {
    setBusy(true);
    const r = await api.post('/shopping/generate', { from: ymd(today()), to: ymd(addDays(today(), 6)) });
    toast(r.meals ? `${r.added} Zutaten aus dem Essensplan` : 'Kein Rezept in den nächsten 7 Tagen geplant', CookingPot);
    reload();
    setBusy(false);
  };

  const row = (it) => (
    <SwipeRow key={it.id} onDelete={() => remove(it)}>
      <div className={`item ${it.checked ? 'done' : ''}`} onClick={() => toggle(it, !it.checked)} style={{ cursor: 'pointer' }}>
        <Check checked={!!it.checked} onChange={(v) => toggle(it, v)} />
        <div className="grow">
          <div className="title">{it.name}</div>
          {(it.amount != null || it.source !== 'manual') && (
            <div className="meta">
              {it.amount != null && <span>{fmtAmount(it.amount, it.unit)}</span>}
              {it.source === 'plan' && <span className="badge accent"><CookingPot size={12} /> Essensplan</span>}
              {it.source === 'recipe' && <span className="badge accent"><BookOpen size={12} /> Rezept</span>}
            </div>
          )}
        </div>
        <DelBtn onClick={() => remove(it)} />
      </div>
    </SwipeRow>
  );

  return (
    <>
      <QuickAdd placeholder="z. B. 2 l Milch, Bananen…" onAdd={async (text) => { await api.post('/shopping', { text }); reload(); }} />
      <div className="row" style={{ justifyContent: 'flex-end', margin: '6px 0 4px' }}>
        <IconBtn icon={Apple} label={apple?.apple_list ? `Apple Erinnerungen: ${apple.apple_list}` : 'Mit Apple Erinnerungen verbinden'} plain onClick={() => setAppleOpen(true)} />
        <Button variant="ghost" small icon={RefreshCw} onClick={regenerate} disabled={busy}>Aus Essensplan</Button>
      </div>
      <AppleShopping open={appleOpen} cfg={apple} onClose={() => setAppleOpen(false)} onSaved={reloadApple} />

      {items && !items.length && <Empty icon={ShoppingBasket} title="Alles eingekauft!" text="Tippe oben etwas ein oder lass die Liste aus eurem Essensplan erstellen." />}

      <AnimatePresence>
        {groupBy(open).map(([cat, its]) => (
          <motion.section key={cat} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="cat-head"><CatIcon cat={cat} />{cat}<span className="badge">{its.length}</span></div>
            <div className="list"><AnimatePresence initial={false}>{its.map(row)}</AnimatePresence></div>
          </motion.section>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {inCart.length > 0 && (
          <motion.section layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="cat-head"><span className="cat-ico"><ShoppingCart size={18} strokeWidth={2.5} /></span>Im Wagen<span className="badge">{inCart.length}</span></div>
            <div className="list"><AnimatePresence initial={false}>{inCart.map(row)}</AnimatePresence></div>
            <div style={{ marginTop: 14 }}>
              <Button block icon={PackageCheck} onClick={checkout}>Einkauf fertig – in den Vorrat</Button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

// Einkaufsliste ↔ eine Liste in Apple Erinnerungen (gleicher Kurzbefehl wie bei den To-dos)
function AppleShopping({ open, cfg, onClose, onSaved }) {
  const { toast, userById } = useApp();
  const [on, setOn] = useState(false);
  const [name, setName] = useState('');
  const [listId, setListId] = useState('');
  useEffect(() => { if (open) { setOn(!!cfg?.apple_list); setName(cfg?.apple_list || ''); setListId(cfg?.apple_list_id || ''); } }, [open]); // eslint-disable-line
  const target = on ? (name.trim() || 'Einkaufsliste') : null;
  const idChanged = (cfg?.apple_list_id || '') !== listId.trim().toUpperCase();
  const saved = !!cfg?.apple_list && cfg.apple_list === target && !idChanged;
  const saveIt = async () => {
    await api.patch('/shopping/apple', { apple_list: target, apple_list_id: target ? listId.trim() || null : null });
    haptic('success');
    toast(target ? `Mit „${target}“ verbunden` : 'Verbindung getrennt', target ? Apple : Unlink);
    onSaved();
  };
  const reset = async () => { await api.patch('/shopping/apple-reset', {}); toast('Verbindung zurückgesetzt', Unlink); onSaved(); };
  return (
    <Sheet open={open} onClose={onClose} title="Apple Erinnerungen">
      <div className="stack">
        <p className="muted tiny bold">
          Die Einkaufsliste wird mit einer Liste in Erinnerungen abgeglichen, in beide Richtungen: hinzufügen, abhaken, löschen.
          Artikel erscheinen dort mit Menge, z. B. „2 l Milch“. Was du in Erinnerungen eintippst, wird hier in Menge und Name zerlegt.
          Nach „Einkauf fertig“ verschwinden die gekauften Sachen auch aus Erinnerungen.
        </p>
        <Toggle on={on} onChange={setOn}><Apple size={18} /> Mit Apple Erinnerungen verbinden</Toggle>
        {on && <Field label="Name der Liste in Erinnerungen"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Einkaufsliste" /></Field>}
        {on && <ListIdField name={target} value={listId} onChange={setListId} />}
        {((target || null) !== (cfg?.apple_list || null) || (on && idChanged)) && <Button onClick={saveIt}>Speichern</Button>}
        {saved && (
          <>
            {cfg.sync_user
              ? <div className="row"><p className="muted tiny bold grow">Wird über das iPhone von {userById(cfg.sync_user)?.name} abgeglichen, zuletzt {ago(cfg.last_sync)}.{cfg.last_result && <><br />{syncSummary(cfg.last_result)}</>}</p><Button variant="ghost" small icon={RefreshCw} onClick={reset}>Zurücksetzen</Button></div>
              : <p className="muted tiny bold">Noch nicht abgeglichen. Die Liste wird von dem iPhone synchronisiert, das sich zuerst meldet.</p>}
            <ShortcutMaker list={cfg} />
          </>
        )}
      </div>
    </Sheet>
  );
}

const stepFor = (unit) => (unit === 'g' || unit === 'ml' ? 100 : 1);

function Pantry() {
  const { toast } = useApp();
  const [items, setItems, reload] = useData('/pantry', ['pantry', 'shopping', 'meals']);
  const [edit, setEdit] = useState(null);
  const low = (p) => p.min_amount != null && (p.amount ?? 0) <= p.min_amount;
  const empty = (p) => p.amount != null && p.amount <= 0;

  const setAmount = (p, amount) => {
    setItems((xs) => xs.map((x) => (x.id === p.id ? { ...x, amount } : x)));
    api.patch(`/pantry/${p.id}`, { amount });
  };
  const restock = async (e, p) => {
    e.stopPropagation();
    burst(e.currentTarget, 8);
    await api.post(`/pantry/${p.id}/restock`);
    toast(`${p.name} steht auf der Liste`, ShoppingCart);
  };
  const remove = async (p) => {
    setItems((xs) => xs.filter((x) => x.id !== p.id));
    await api.del(`/pantry/${p.id}`);
  };
  const lowCount = (items || []).filter((p) => low(p) || empty(p)).length;

  return (
    <>
      <QuickAdd placeholder="Was habt ihr da? z. B. 500 g Reis" onAdd={async (text) => { await api.post('/pantry', { text }); reload(); }} />
      {lowCount > 0 && <div className="card tint c-orange row" style={{ margin: '10px 0' }}><span className="tiny-ico"><AlertTriangle size={18} /></span><p className="bold grow">{lowCount} {lowCount === 1 ? 'Sache wird' : 'Sachen werden'} knapp</p></div>}
      {items && !items.length && <Empty icon={Package} title="Vorrat ist leer" text="Trag ein, was ihr zuhause habt – oder hake Einkäufe ab, dann landen sie automatisch hier." />}
      {groupBy(items || []).map(([cat, its]) => (
        <section key={cat}>
          <div className="cat-head"><CatIcon cat={cat} />{cat}</div>
          <div className="list">
            <AnimatePresence initial={false}>
              {its.map((p) => (
                <SwipeRow key={p.id} onDelete={() => remove(p)}>
                  <div className={`item ${low(p) || empty(p) ? 'low' : ''}`} onClick={() => setEdit(p)} style={{ cursor: 'pointer' }}>
                    <div className="grow">
                      <div className="title">{p.name}</div>
                      <div className="meta">
                        {empty(p) ? <span className="badge red">Leer</span> : low(p) ? <span className="badge orange">Fast leer</span> : null}
                        {p.min_amount != null && <span>Min. {fmtAmount(p.min_amount, p.unit)}</span>}
                      </div>
                    </div>
                    {(low(p) || empty(p)) && <IconBtn icon={ShoppingCart} label="Auf die Einkaufsliste" onClick={(e) => restock(e, p)} />}
                    <span onClick={(e) => e.stopPropagation()}>
                      {p.amount != null ? (
                        <span className="stepper">
                          <button aria-label="Weniger" onClick={() => { haptic(); setAmount(p, Math.max(0, p.amount - stepFor(p.unit))); }}>−</button>
                          <motion.span key={p.amount} className="v" initial={{ scale: 1.25 }} animate={{ scale: 1 }}>{fmtAmount(p.amount, p.unit)}</motion.span>
                          <button aria-label="Mehr" onClick={() => { haptic(); setAmount(p, p.amount + stepFor(p.unit)); }}>+</button>
                        </span>
                      ) : <span className="badge"><CheckIcon size={12} /> da</span>}
                    </span>
                  </div>
                </SwipeRow>
              ))}
            </AnimatePresence>
          </div>
        </section>
      ))}
      <PantryEdit item={edit} onClose={() => setEdit(null)} reload={reload} />
    </>
  );
}

function PantryEdit({ item, onClose, reload }) {
  const [f, setF] = useState(null);
  const cur = f && item && f.id === item.id ? f : item && { ...item, amount: item.amount ?? '', min_amount: item.min_amount ?? '', unit: item.unit ?? '' };
  const set = (k) => (e) => setF({ ...cur, [k]: e.target.value });
  const saveIt = async () => {
    const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));
    await api.patch(`/pantry/${item.id}`, { name: cur.name, amount: num(cur.amount), unit: cur.unit || null, min_amount: num(cur.min_amount), category: cur.category });
    haptic('success');
    reload();
    setF(null);
    onClose();
  };
  const del = async () => { await api.del(`/pantry/${item.id}`); reload(); setF(null); onClose(); };
  return (
    <Sheet open={!!item} onClose={() => { setF(null); onClose(); }} title={item?.name || ''}>
      {cur && (
        <div className="stack">
          <Field label="Name"><input className="input" value={cur.name} onChange={set('name')} /></Field>
          <div className="grid-2">
            <Field label="Menge"><input className="input" inputMode="decimal" value={cur.amount} onChange={set('amount')} placeholder="leer = einfach da" /></Field>
            <Field label="Einheit"><input className="input" value={cur.unit} onChange={set('unit')} placeholder="g, ml, Stk…" /></Field>
          </div>
          <Field label="Warnen, wenn weniger als"><input className="input" inputMode="decimal" value={cur.min_amount} onChange={set('min_amount')} placeholder="optional" /></Field>
          <Field label="Kategorie">
            <select className="input" value={cur.category || 'Sonstiges'} onChange={set('category')}>
              {CAT_ORDER.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <div className="row"><Button variant="danger" icon={Trash2} onClick={del} aria-label="Löschen" /><Button block onClick={saveIt}>Speichern</Button></div>
        </div>
      )}
    </Sheet>
  );
}
