import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CalendarDays, BookOpen, PartyPopper, AlertTriangle, Utensils, ChefHat, ListPlus, ChevronLeft, ChevronRight, Plus, Heart, Clock, Users, Clapperboard, Pencil, Trash2, ExternalLink, ShoppingCart, Search, CalendarPlus, Check as CheckIcon, Sparkles } from 'lucide-react';
import { useApp, PageHead, Sheet, Button, IconBtn, Field, Seg, Stepper, Empty, Fab, stagger } from '../ui.jsx';
import { useData, api, ymd, today, addDays, startOfWeek, fmt, isoWeek, haptic, burst, fmtAmount, load, save } from '../lib.js';
import { FoodArt } from '../icons.jsx';
import { Loader } from '../Mascot.jsx';

const SLOTS = [['breakfast', 'Frühstück'], ['lunch', 'Mittag'], ['dinner', 'Abend']];
const ingLine = (i) => [i.amount != null ? fmtAmount(i.amount, null) : '', i.unit, i.name].filter(Boolean).join(' ');

export default function Food() {
  const [tab, setTab] = useState(() => load('ld.foodTab', 'plan'));
  const [recipes, , reloadRecipes] = useData('/recipes', ['recipes']);
  const [view, setView] = useState(null); // Rezept-Detail
  const [edit, setEdit] = useState(null); // Rezept-Editor
  const [importOpen, setImportOpen] = useState(false);
  const [planFor, setPlanFor] = useState(null); // Rezept → Plan

  const switchTab = (t) => { setTab(t); save('ld.foodTab', t); };

  return (
    <div className="c-green">
      <PageHead sub="Essen" title={tab === 'plan' ? 'Wochenplan' : 'Rezepte'}>
        <Seg value={tab} onChange={switchTab} options={[['plan', <><CalendarDays size={16} /> Plan</>], ['recipes', <><BookOpen size={16} /> Rezepte</>]]} />
      </PageHead>

      {tab === 'plan'
        ? <MealPlan recipes={recipes || []} onOpenRecipe={setView} />
        : <Recipes recipes={recipes} onOpen={setView} onNew={() => setEdit({})} onImport={() => setImportOpen(true)} reload={reloadRecipes} />}

      <RecipeDetail recipe={view && (recipes || []).find((r) => r.id === view.id)} onClose={() => setView(null)}
        onEdit={(r) => { setView(null); setEdit(r); }} onPlan={(r) => setPlanFor(r)} reload={reloadRecipes} />
      <RecipeEditor key={edit ? edit.id || 'new' + (edit.title || '') : 'none'} recipe={edit} onClose={() => setEdit(null)}
        onSaved={(r) => { reloadRecipes(); setEdit(null); setView(r); }} />
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} onResult={(draft) => { setImportOpen(false); setEdit(draft); }} />
      <PlanRecipeSheet recipe={planFor} onClose={() => setPlanFor(null)} />
    </div>
  );
}

// ---------------- Wochenplan ----------------
function MealPlan({ recipes, onOpenRecipe }) {
  const { toast } = useApp();
  const [week, setWeek] = useState(() => startOfWeek(today()));
  const [dir, setDir] = useState(0);
  const from = ymd(week);
  const to = ymd(addDays(week, 6));
  const [meals, setMeals, reload] = useData(`/meals?from=${from}&to=${to}`, ['meals', 'recipes']);
  const [pick, setPick] = useState(null); // {date, slot}
  const [action, setAction] = useState(null); // Mahlzeit
  const [busy, setBusy] = useState(false);
  const t = ymd(today());

  const shift = (n) => { haptic(); setDir(n); setWeek((w) => addDays(w, 7 * n)); };
  const generate = async (e) => {
    const el = e.currentTarget;
    setBusy(true);
    try {
      const r = await api.post('/shopping/generate', { from: from < t ? t : from, to });
      haptic('success');
      burst(el, 14);
      toast(r.added ? `${r.added} Zutaten auf die Einkaufsliste${r.covered ? ` · ${r.covered} schon im Vorrat` : ''}` : r.meals ? 'Alles schon im Vorrat' : 'Erst Rezepte einplanen', ShoppingCart);
    } catch (err) { toast(err.message, AlertTriangle); }
    setBusy(false);
  };
  const planned = (meals || []).filter((m) => m.recipe_id).length;

  return (
    <>
      <div className="row" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
        <IconBtn icon={ChevronLeft} label="Vorherige Woche" onClick={() => shift(-1)} />
        <div className="grow" style={{ textAlign: 'center' }}>
          <div className="bold">KW {isoWeek(week)}</div>
          <div className="muted tiny bold">{fmt(week, { day: 'numeric', month: 'short' })} – {fmt(addDays(week, 6), { day: 'numeric', month: 'short' })}</div>
        </div>
        <IconBtn icon={ChevronRight} label="Nächste Woche" onClick={() => shift(1)} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={from} className="week" initial={{ opacity: 0, x: dir * 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -30 }} transition={{ duration: 0.18 }}>
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(week, i);
            const k = ymd(d);
            const dayMeals = (meals || []).filter((m) => m.date === k);
            return (
              <motion.div key={k} className={`card day ${k === t ? 'today' : ''}`} {...stagger(i)}>
                <div className="day-head">
                  <span className="d">{fmt(d, { weekday: 'short' })}</span>
                  <span className="muted bold tiny">{fmt(d, { day: 'numeric', month: 'numeric' })}</span>
                  {k === t && <span className="badge accent">Heute</span>}
                </div>
                {SLOTS.filter(([slot]) => dayMeals.some((m) => m.slot === slot)).map(([slot, label]) => {
                  const sm = dayMeals.filter((m) => m.slot === slot);
                  return (
                    <div key={slot} className="slot">
                      <span className="slot-label">{label}</span>
                      <AnimatePresence initial={false}>
                        {sm.map((m) => (
                          <motion.button key={m.id} layout className={`meal ${m.done ? 'done' : ''}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} whileTap={{ scale: 0.96 }} onClick={() => { haptic(); setAction(m); }}>
                            {m.recipe_image ? <img src={m.recipe_image} alt="" /> : <span className="thumb"><FoodArt title={m.recipe_title || m.title} size={17} /></span>}
                            <span className="grow">{m.recipe_title || m.title}</span>
                            {m.done ? <CheckIcon size={16} /> : null}
                          </motion.button>
                        ))}
                      </AnimatePresence>
                    </div>
                  );
                })}
                {/* Leere Mahlzeiten nur als kleine Knöpfe, statt drei leerer Felder pro Tag */}
                {dayMeals.length < 3 && (
                  <div className="slot-adds">
                    {SLOTS.filter(([slot]) => !dayMeals.some((m) => m.slot === slot)).map(([slot, label]) => (
                      <button key={slot} className="add-slot" onClick={() => { haptic(); setPick({ date: k, slot }); }} aria-label={`${label} am ${fmt(d, { weekday: 'long' })} planen`}><Plus size={13} /> {label}</button>
                    ))}
                  </div>
                )}
              </motion.div>
            );
          })}
        </motion.div>
      </AnimatePresence>

      <div style={{ marginTop: 18 }}>
        <Button block icon={ShoppingCart} onClick={generate} disabled={busy || !planned}>
          {busy ? 'Rechne…' : 'Einkaufsliste für diese Woche erstellen'}
        </Button>
        <p className="muted tiny bold" style={{ textAlign: 'center', marginTop: 8 }}>Zieht automatisch ab, was ihr schon im Vorrat habt.</p>
      </div>

      <PickSheet target={pick} recipes={recipes} onClose={() => setPick(null)} onPicked={reload} />
      <MealSheet meal={action} onClose={() => setAction(null)} reload={reload} setMeals={setMeals} onOpenRecipe={(id) => { setAction(null); onOpenRecipe({ id }); }} />
    </>
  );
}

function PickSheet({ target, recipes, onClose, onPicked }) {
  const { toast } = useApp();
  const [q, setQ] = useState('');
  const [servings, setServings] = useState(2);
  const [free, setFree] = useState('');
  const list = recipes.filter((r) => r.title.toLowerCase().includes(q.toLowerCase()));
  const add = async (body) => {
    await api.post('/meals', { date: target.date, slot: target.slot, servings, ...body });
    haptic('success');
    toast('Eingeplant!', Utensils);
    setQ(''); setFree('');
    onPicked();
    onClose();
  };
  return (
    <Sheet open={!!target} onClose={onClose} title={target ? `${SLOTS.find((s) => s[0] === target.slot)[1]} · ${fmt(target.date, { weekday: 'long' })}` : ''}>
      <div className="stack">
        <div className="row"><span className="bold grow">Portionen</span><Stepper value={servings} onChange={setServings} min={1} /></div>
        <div className="quick-add">
          <input className="input" placeholder="Einfach eintragen, z. B. Reste" value={free} onChange={(e) => setFree(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && free.trim() && add({ title: free.trim() })} />
          <Button disabled={!free.trim()} onClick={() => add({ title: free.trim() })} aria-label="Hinzufügen" icon={Plus} />
        </div>
        {recipes.length > 0 && (
          <>
            <div className="section-title">Aus euren Rezepten</div>
            <div className="row input" style={{ padding: '0 12px' }}><Search size={18} className="muted" /><input style={{ border: 0, outline: 0, background: 'none', flex: 1, minHeight: 46, fontWeight: 700 }} placeholder="Suchen…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="list">
              {list.map((r, i) => (
                <motion.button key={r.id} {...stagger(i)} whileTap={{ scale: 0.97 }} className="item" style={{ textAlign: 'left' }} onClick={() => add({ recipe_id: r.id })}>
                  {r.image ? <img src={r.image} alt="" style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover' }} /> : <span className="tiny-ico" style={{ width: 44, height: 44 }}><FoodArt title={r.title} size={22} /></span>}
                  <div className="grow"><div className="title">{r.title}</div><div className="meta">{r.time_min ? <span>⏱ {r.time_min} Min</span> : null}<span>{r.ingredients.length} Zutaten</span></div></div>
                  {r.favorite ? <Heart size={16} fill="var(--red)" color="var(--red)" /> : null}
                </motion.button>
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

function MealSheet({ meal, onClose, reload, setMeals, onOpenRecipe }) {
  const { toast } = useApp();
  if (!meal) return <Sheet open={false} onClose={onClose} title="" />;
  const cook = async (e) => {
    burst(e.currentTarget, 14);
    await api.post(`/meals/${meal.id}/cook`);
    toast(meal.recipe_id ? 'Guten Appetit! Vorrat aktualisiert' : 'Guten Appetit!', ChefHat);
    reload();
    onClose();
  };
  const del = async () => {
    setMeals((ms) => ms.filter((m) => m.id !== meal.id));
    await api.del(`/meals/${meal.id}`);
    reload();
    onClose();
  };
  return (
    <Sheet open={!!meal} onClose={onClose} title={meal.recipe_title || meal.title}>
      <div className="stack">
        <p className="muted bold">{fmt(meal.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {SLOTS.find((s) => s[0] === meal.slot)?.[1]} · {meal.servings || meal.recipe_servings || 2} Portionen</p>
        {meal.recipe_id && <Button variant="ghost" icon={ChevronRight} onClick={() => onOpenRecipe(meal.recipe_id)}>Rezept ansehen</Button>}
        {!meal.done && <Button icon={CheckIcon} hapticKind="success" onClick={cook}>Gekocht!{meal.recipe_id ? ' (Vorrat abziehen)' : ''}</Button>}
        <Button variant="danger" icon={Trash2} onClick={del}>Aus dem Plan nehmen</Button>
      </div>
    </Sheet>
  );
}

function PlanRecipeSheet({ recipe, onClose }) {
  const { toast } = useApp();
  const [date, setDate] = useState(ymd(today()));
  const [slot, setSlot] = useState('dinner');
  const [servings, setServings] = useState(2);
  const add = async () => {
    await api.post('/meals', { date, slot, recipe_id: recipe.id, servings });
    haptic('success');
    toast(`Für ${fmt(date, { weekday: 'long' })} eingeplant`, CalendarDays);
    onClose();
  };
  return (
    <Sheet open={!!recipe} onClose={onClose} title="Einplanen">
      {recipe && (
        <div className="stack">
          <p className="bold">{recipe.title}</p>
          <div className="chips">
            {Array.from({ length: 7 }, (_, i) => addDays(today(), i)).map((d) => (
              <button key={ymd(d)} className={`chip ${date === ymd(d) ? 'on' : ''}`} onClick={() => { haptic(); setDate(ymd(d)); }}>{i18nDay(d)}</button>
            ))}
          </div>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          <Seg value={slot} onChange={setSlot} options={SLOTS} />
          <div className="row"><span className="bold grow">Portionen</span><Stepper value={servings} onChange={setServings} min={1} /></div>
          <Button icon={CalendarPlus} onClick={add}>Einplanen</Button>
        </div>
      )}
    </Sheet>
  );
}
const i18nDay = (d) => (ymd(d) === ymd(today()) ? 'Heute' : ymd(d) === ymd(addDays(today(), 1)) ? 'Morgen' : fmt(d, { weekday: 'short', day: 'numeric' }));

// ---------------- Rezepte ----------------
function Recipes({ recipes, onOpen, onNew, onImport, reload }) {
  const [q, setQ] = useState('');
  const [tag, setTag] = useState(null);
  const [menu, setMenu] = useState(false);
  const tags = [...new Set((recipes || []).flatMap((r) => (r.tags || '').split(',').map((t) => t.trim()).filter(Boolean)))];
  const list = (recipes || []).filter((r) =>
    (!q || r.title.toLowerCase().includes(q.toLowerCase()) || r.ingredients.some((i) => i.name.toLowerCase().includes(q.toLowerCase())))
    && (!tag || (tag === 'fav' ? r.favorite : (r.tags || '').split(',').map((t) => t.trim()).includes(tag))));

  const fav = async (e, r) => {
    e.stopPropagation();
    haptic(r.favorite ? 'light' : 'success');
    if (!r.favorite) burst(e.currentTarget, 8);
    await api.patch(`/recipes/${r.id}`, { favorite: !r.favorite });
    reload();
  };

  return (
    <>
      <div className="row input" style={{ padding: '0 12px', marginBottom: 10 }}>
        <Search size={18} className="muted" />
        <input style={{ border: 0, outline: 0, background: 'none', flex: 1, minHeight: 46, fontWeight: 700 }} placeholder="Rezept oder Zutat suchen…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {(tags.length > 0 || recipes?.some((r) => r.favorite)) && (
        <div className="chips" style={{ marginBottom: 8 }}>
          {['fav', ...tags].map((t) => <button key={t} className={`chip ${tag === t ? 'on' : ''}`} onClick={() => { haptic(); setTag(tag === t ? null : t); }}>{t === 'fav' ? <><Heart size={15} /> Favoriten</> : t}</button>)}
        </div>
      )}
      {recipes && !recipes.length ? (
        <Empty icon={BookOpen} title="Noch keine Rezepte" text="Fügt eure Lieblingsgerichte hinzu – oder importiert ein Reel von Instagram.">
          <div className="row"><Button icon={Clapperboard} onClick={onImport}>Reel importieren</Button><Button variant="ghost" icon={Plus} onClick={onNew}>Selbst eintragen</Button></div>
        </Empty>
      ) : (
        <div className="recipes">
          <AnimatePresence>
            {list.map((r, i) => (
              <motion.div key={r.id} layout {...stagger(i)} whileTap={{ scale: 0.97 }} className="card tap recipe" onClick={() => { haptic(); onOpen(r); }}>
                <div className="cover">
                  {r.image ? <img src={r.image} alt="" loading="lazy" /> : <FoodArt title={r.title} size={48} />}
                  <motion.button className="heart" whileTap={{ scale: 0.7 }} onClick={(e) => fav(e, r)} aria-label={r.favorite ? 'Kein Favorit mehr' : 'Als Favorit markieren'}>
                    <motion.span key={r.favorite} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 12 }} style={{ display: 'grid' }}>
                      <Heart size={19} strokeWidth={2.6} fill={r.favorite ? 'currentColor' : 'none'} />
                    </motion.span>
                  </motion.button>
                </div>
                <div className="body">
                  <div className="t">{r.title}</div>
                  <div className="row muted tiny bold" style={{ gap: 8 }}>
                    {r.time_min ? <span>⏱ {r.time_min} Min</span> : null}
                    <span>{r.ingredients.length} Zutaten</span>
                    {r.source_url?.includes('instagram') && <Clapperboard size={13} />}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Fab icon={Plus} label="Rezept hinzufügen" onClick={() => setMenu(true)} />
      <Sheet open={menu} onClose={() => setMenu(false)} title="Rezept hinzufügen">
        <div className="stack">
          <Button icon={Clapperboard} onClick={() => { setMenu(false); onImport(); }}>Von Instagram-Reel importieren</Button>
          <Button variant="ghost" icon={Pencil} onClick={() => { setMenu(false); onNew(); }}>Selbst eintragen</Button>
        </div>
      </Sheet>
    </>
  );
}

function RecipeDetail({ recipe, onClose, onEdit, onPlan, reload }) {
  const { toast } = useApp();
  const [servings, setServings] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const s = servings ?? recipe?.servings ?? 2;
  const factor = recipe ? s / (recipe.servings || 1) : 1;
  const close = () => { setServings(null); setConfirm(false); onClose(); };
  const toShopping = async (e) => {
    burst(e.currentTarget, 12);
    const r = await api.post(`/recipes/${recipe.id}/to-shopping`, { servings: s });
    toast(`${r.count} Zutaten auf der Einkaufsliste`, ShoppingCart);
  };
  const del = async () => {
    await api.del(`/recipes/${recipe.id}`);
    toast('Rezept gelöscht', Trash2);
    reload();
    close();
  };
  return (
    <Sheet open={!!recipe} onClose={close} title={recipe?.title || ''} wide
      actions={recipe && <IconBtn icon={Pencil} label="Bearbeiten" plain onClick={() => onEdit(recipe)} />}>
      {recipe && (
        <div className="c-green">
          <div className="detail-cover">{recipe.image ? <img src={recipe.image} alt="" /> : <FoodArt title={recipe.title} size={64} />}</div>
          <div className="row wrap" style={{ marginBottom: 16 }}>
            {recipe.time_min ? <span className="badge accent"><Clock size={13} /> {recipe.time_min} Min</span> : null}
            {(recipe.tags || '').split(',').filter((t) => t.trim()).map((t) => <span key={t} className="badge">{t.trim()}</span>)}
            {recipe.source_url && <a className="badge" href={recipe.source_url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Quelle</a>}
          </div>
          <div className="grid-2" style={{ alignItems: 'start' }}>
            <div>
              <div className="row" style={{ marginBottom: 6 }}>
                <h3 className="grow">Zutaten</h3>
                <Users size={16} className="muted" />
                <Stepper value={s} onChange={setServings} min={1} />
              </div>
              {recipe.ingredients.length ? recipe.ingredients.map((i) => (
                <div key={i.id} className="ing-row">
                  <span className="amt">{i.amount != null ? fmtAmount(i.amount * factor, i.unit) : i.unit || ''}</span>
                  <span>{i.name}</span>
                </div>
              )) : <p className="muted bold">Keine Zutaten eingetragen.</p>}
              <div className="row" style={{ marginTop: 14 }}>
                <Button variant="soft" small icon={ShoppingCart} onClick={toShopping} disabled={!recipe.ingredients.length}>Auf Einkaufsliste</Button>
                <Button variant="soft" small icon={CalendarPlus} onClick={() => onPlan(recipe)}>Einplanen</Button>
              </div>
            </div>
            <div>
              <h3 style={{ marginBottom: 10 }}>Zubereitung</h3>
              {recipe.instructions ? (
                <ol className="steps">{recipe.instructions.split('\n').filter((l) => l.trim()).map((l, i) => <li key={i}>{l.replace(/^\s*\d+[.)]\s*/, '')}</li>)}</ol>
              ) : <p className="muted bold">Noch keine Schritte.</p>}
            </div>
          </div>
          <div style={{ marginTop: 24 }}>
            {confirm
              ? <div className="row"><Button variant="ghost" block onClick={() => setConfirm(false)}>Abbrechen</Button><Button variant="danger" block icon={Trash2} onClick={del}>Wirklich löschen</Button></div>
              : <Button variant="ghost" small icon={Trash2} onClick={() => setConfirm(true)}>Rezept löschen</Button>}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function RecipeEditor({ recipe, onClose, onSaved }) {
  const { toast } = useApp();
  const [f, setF] = useState(() => recipe && {
    title: recipe.title || '', image: recipe.image || '', source_url: recipe.source_url || '',
    servings: recipe.servings || 2, time_min: recipe.time_min || '', tags: recipe.tags || '',
    ingredients: Array.isArray(recipe.ingredients) ? recipe.ingredients.map((i) => (typeof i === 'string' ? i : ingLine(i))).join('\n') : '',
    instructions: recipe.instructions || '',
  });
  const [busy, setBusy] = useState(false);
  if (!f) return <Sheet open={false} onClose={onClose} title="" />;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const save = async () => {
    if (!f.title.trim()) return;
    setBusy(true);
    const body = { ...f, title: f.title.trim(), time_min: f.time_min ? Number(f.time_min) : null };
    try {
      const r = recipe.id ? await api.patch(`/recipes/${recipe.id}`, body) : await api.post('/recipes', body);
      haptic('success');
      toast(recipe.id ? 'Gespeichert' : 'Rezept gespeichert!', BookOpen);
      onSaved(r);
    } catch (e) { toast(e.message, AlertTriangle); }
    setBusy(false);
  };
  return (
    <Sheet open={!!recipe} onClose={onClose} title={recipe.id ? 'Rezept bearbeiten' : recipe.source_url ? 'Import prüfen' : 'Neues Rezept'} wide>
      <div className="stack">
        {recipe.fromImport && (
          <div className="card tint row">
            <Sparkles size={20} />
            <p className="bold tiny grow">{recipe.found ? 'Gefunden! Schau kurz drüber, ob alles passt.' : 'Ich habe nicht alles erkannt – ergänze einfach, was fehlt.'}</p>
          </div>
        )}
        {f.image && <img src={f.image} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 18 }} />}
        <Field label="Name"><input className="input" value={f.title} onChange={set('title')} placeholder="z. B. Cremige Tomatenpasta" /></Field>
        <div className="grid-2">
          <Field label="Portionen"><Stepper value={Number(f.servings) || 1} onChange={set('servings')} min={1} /></Field>
          <Field label="Zeit (Minuten)"><input className="input" inputMode="numeric" value={f.time_min} onChange={set('time_min')} placeholder="30" /></Field>
        </div>
        <Field label="Zutaten – eine pro Zeile"><textarea className="input" rows={7} value={f.ingredients} onChange={set('ingredients')} placeholder={'200 g Spaghetti\n1 Dose Tomaten\n2 Zehen Knoblauch\nSalz'} /></Field>
        <Field label="Zubereitung – ein Schritt pro Zeile"><textarea className="input" rows={6} value={f.instructions} onChange={set('instructions')} /></Field>
        <Field label="Tags (mit Komma)"><input className="input" value={f.tags} onChange={set('tags')} placeholder="schnell, vegetarisch" /></Field>
        <Field label="Bild-URL (optional)"><input className="input" value={f.image} onChange={set('image')} placeholder="https://…" /></Field>
        <Button onClick={save} disabled={busy || !f.title.trim()}>{busy ? 'Speichere…' : 'Speichern'}</Button>
      </div>
    </Sheet>
  );
}

function ImportSheet({ open, onClose, onResult }) {
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [state, setState] = useState('url'); // url | loading | caption
  const close = () => { setState('url'); setUrl(''); setCaption(''); onClose(); };
  const run = async (withCaption) => {
    setState('loading');
    try {
      const r = await api.post('/recipes/import', { url: url.trim(), caption: withCaption ? caption : undefined });
      if (!r.found && !withCaption) { setState('caption'); haptic('warn'); return; }
      haptic('success');
      setState('url'); setUrl(''); setCaption('');
      onResult({ ...r, fromImport: true, servings: 2 });
    } catch {
      setState('caption');
    }
  };
  return (
    <Sheet open={open} onClose={close} title="Reel importieren">
      <AnimatePresence mode="wait">
        {state === 'loading' ? (
          <motion.div key="l" className="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Loader size={130} />
            <h3>Schaue mir das Reel an…</h3>
          </motion.div>
        ) : state === 'caption' ? (
          <motion.div key="c" className="stack" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
            <div className="card tint"><p className="bold">Instagram hat mir die Beschreibung nicht verraten</p><p className="muted tiny bold" style={{ marginTop: 4 }}>Öffne das Reel, tippe auf „mehr“, kopiere die Beschreibung und füge sie hier ein. Den Rest mache ich.</p></div>
            <textarea className="input" rows={8} autoFocus value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={'Cremige Pasta\n\nZutaten:\n200 g Spaghetti\n…'} />
            <Button disabled={!caption.trim()} onClick={() => run(true)}>Rezept erkennen</Button>
          </motion.div>
        ) : (
          <motion.div key="u" className="stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <p className="muted bold">Füge den Link eines Instagram-Reels ein. Ich lese Titel, Bild, Zutaten und Schritte aus der Beschreibung.</p>
            <input className="input" autoFocus inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/reel/…" onKeyDown={(e) => e.key === 'Enter' && url.trim() && run(false)} />
            <Button icon={Clapperboard} disabled={!url.trim()} onClick={() => run(false)}>Importieren</Button>
            <button className="btn ghost small" onClick={() => setState('caption')}>Ich habe nur den Text</button>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}
