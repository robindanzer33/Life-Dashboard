// Zutaten- und Rezept-Parsing (Deutsch + Englisch), ohne externe Dienste.

const UNIT_MAP = {
  g: 'g', gr: 'g', 'gr.': 'g', gramm: 'g', gram: 'g', grams: 'g',
  kg: 'kg', kilo: 'kg',
  ml: 'ml', l: 'l', liter: 'l', cl: 'cl', dl: 'dl',
  el: 'EL', 'el.': 'EL', esslöffel: 'EL', essloeffel: 'EL', tbsp: 'EL', tablespoon: 'EL', tablespoons: 'EL',
  tl: 'TL', 'tl.': 'TL', teelöffel: 'TL', teeloeffel: 'TL', tsp: 'TL', teaspoon: 'TL', teaspoons: 'TL',
  prise: 'Prise', prisen: 'Prise', pinch: 'Prise',
  pck: 'Pck', 'pck.': 'Pck', päckchen: 'Pck', packung: 'Pck', packungen: 'Pck',
  dose: 'Dose', dosen: 'Dose', can: 'Dose', cans: 'Dose',
  bund: 'Bund', stk: 'Stk', 'stk.': 'Stk', stück: 'Stk',
  zehe: 'Zehe', zehen: 'Zehe', clove: 'Zehe', cloves: 'Zehe',
  scheibe: 'Scheibe', scheiben: 'Scheibe', becher: 'Becher',
  tasse: 'Tasse', tassen: 'Tasse', cup: 'Tasse', cups: 'Tasse',
  handvoll: 'Handvoll', msp: 'Msp', 'msp.': 'Msp', glas: 'Glas',
};

const FRAC = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const BULLET = /^[\s\-–—•*·▪►▶︎>]+/u;
const LEAD_EMOJI = /^(?:\p{Extended_Pictographic}|️|‍|\p{Emoji_Modifier})+\s*/u;

export function parseAmount(raw) {
  const s = raw.replace(/\s+/g, '');
  let total = 0;
  const mixed = s.match(/^(\d+)([½¼¾⅓⅔⅛])$/u);
  if (mixed) return Number(mixed[1]) + FRAC[mixed[2]];
  if (FRAC[s] != null) return FRAC[s];
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  total = Number(s.replace(',', '.'));
  return Number.isFinite(total) ? total : null;
}

export function cleanLine(line) {
  return line.replace(BULLET, '').replace(LEAD_EMOJI, '').replace(BULLET, '').trim();
}

export function parseIngredientLine(line) {
  let s = cleanLine(line);
  // "Mehl: 200 g" → "200 g Mehl"
  const rev = s.match(/^([^\d:]{2,40})[:–-]\s*(\d.*)$/u);
  if (rev) s = `${rev[2]} ${rev[1]}`.trim();

  let amount = null;
  let rest = s;
  const m = s.match(/^(\d+\s*[½¼¾⅓⅔⅛]|\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[½¼¾⅓⅔⅛])(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(.*)$/u);
  if (m) {
    amount = parseAmount(m[1]);
    rest = m[2].trim();
  }
  let unit = null;
  const um = rest.match(/^([A-Za-zÄÖÜäöüß]+\.?)(?:\s+|$)(.*)$/u);
  if (um && UNIT_MAP[um[1].toLowerCase()] && (amount != null || /^prise|^etwas|^msp/i.test(um[1]))) {
    unit = UNIT_MAP[um[1].toLowerCase()];
    rest = um[2].trim();
  }
  rest = rest.replace(/^(von|of)\s+/i, '').replace(/[,;.]$/, '').trim();
  return { amount, unit, name: rest || s };
}

export function formatIngredient({ amount, unit, name }) {
  const a = amount == null ? '' : (Number.isInteger(amount) ? String(amount) : String(+amount.toFixed(2)).replace('.', ','));
  return [a, unit, name].filter(Boolean).join(' ');
}

// Für Mengen-Addition auf gemeinsame Basis bringen
export function normUnit(amount, unit) {
  if (amount == null) return { amount, unit };
  switch (unit) {
    case 'kg': return { amount: amount * 1000, unit: 'g' };
    case 'l': return { amount: amount * 1000, unit: 'ml' };
    case 'cl': return { amount: amount * 10, unit: 'ml' };
    case 'dl': return { amount: amount * 100, unit: 'ml' };
    case 'Stk': return { amount, unit: null };
    default: return { amount, unit: unit || null };
  }
}

export const normName = (n) => n.toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();

const ING_START = /^(\d|[½¼¾⅓⅔⅛]|eine?\s|prise|etwas|salz|pfeffer|msp)/iu;
export function looksLikeIngredient(line) {
  const s = cleanLine(line);
  return s.length > 0 && s.length < 80 && ING_START.test(s);
}

const HDR_ING = /^[^\p{L}\d]*(zutaten|ingredients|du brauchst|ihr braucht|you need|you'll need|einkaufsliste)\b[^\p{L}\d]*/iu;
const HDR_STEPS = /^[^\p{L}\d]*(zubereitung|anleitung|instructions|steps|method|so geht'?s|directions|schritte|how to)\b[^\p{L}\d]*/iu;

export function parseCaption(text = '') {
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim());
  let mode = null;
  const ing = [];
  const steps = [];
  const other = [];
  for (const l of lines) {
    if (!l) continue;
    if (/^([#@][\p{L}\d_.]+\s*)+$/u.test(l)) continue; // reine Hashtag-/Mention-Zeilen
    if (HDR_ING.test(l)) {
      mode = 'ing';
      const after = l.replace(HDR_ING, '').trim();
      if (after) ing.push(...after.split(/,\s*/));
      continue;
    }
    if (HDR_STEPS.test(l)) {
      mode = 'steps';
      const after = l.replace(HDR_STEPS, '').trim();
      if (after) steps.push(after);
      continue;
    }
    if (mode === 'ing') {
      if (looksLikeIngredient(l) || cleanLine(l).length < 45) ing.push(l);
      else { mode = 'steps'; steps.push(l); }
    } else if (mode === 'steps') steps.push(l);
    else if (looksLikeIngredient(l)) ing.push(l);
    else other.push(l);
  }
  const strip = (s) => s.replace(/[#@][\p{L}\d_.]+/gu, '').replace(/\s{2,}/g, ' ').trim();
  const titleSrc = other.find((l) => strip(cleanLine(l)).length > 2) || '';
  let title = strip(cleanLine(titleSrc)).replace(/\p{Extended_Pictographic}|️/gu, '').trim();
  if (title.length > 70) title = title.slice(0, 67).replace(/\s+\S*$/, '') + '…';
  const instructions = (steps.length ? steps : other.filter((l) => l !== titleSrc))
    .map((l) => strip(l))
    .filter((l) => l.length > 1)
    .join('\n');
  return {
    title: title || 'Neues Rezept',
    ingredients: ing.map(cleanLine).filter(Boolean),
    instructions,
  };
}

const CATS = [
  ['Gewürze', /(salz|pfeffer|paprikapulver|curry|zimt|kreuzkümmel|kumin|kurkuma|oregano|thymian|rosmarin|muskat|gewürz|chiliflocken|lorbeer|majoran)/i],
  ['Vorrat', /(nudel|pasta|spaghetti|penne|reis|linsen|bohnen|kichererbsen|passierte|tomatenmark|brühe|öl\b|olivenöl|essig|haferflocken|nüsse|nuss|mandel|couscous|quinoa|soja|senf|honig|ketchup|mayo|kokosmilch|dose|bulgur|sesam|erdnuss)/i],
  ['Kühlregal', /(milch|joghurt|quark|käse|butter|sahne|\beier?\b|feta|mozzarella|parmesan|schmand|frischkäse|crème|creme|tofu|hack|hähnchen|huhn|fleisch|lachs|fisch|wurst|schinken|speck|garnele|burrata|ricotta|halloumi)/i],
  ['Obst & Gemüse', /(apfel|äpfel|banane|tomate|gurke|paprika|zwiebel|knoblauch|karotte|möhre|salat|spinat|zucchini|aubergine|kartoffel|zitrone|limette|avocado|beere|brokkoli|pilz|champignon|ingwer|lauch|petersilie|basilikum|koriander|minze|schnittlauch|kürbis|blumenkohl|mango|orange|kohl|rucola|chili|sellerie|obst|gemüse|traube|birne|erbsen|mais|rote bete|radieschen|dill)/i],
  ['Brot & Backen', /(brot|brötchen|mehl|hefe|backpulver|zucker|vanille|kakao|schokolade|toast|wrap|tortilla|natron|stärke)/i],
  ['Getränke', /(wasser|saft|bier|wein|kaffee|tee\b|limo|cola|sprudel)/i],
  ['Haushalt', /(klopapier|toilettenpapier|spülmittel|waschmittel|müllbeutel|küchenrolle|seife|zahnpasta|shampoo|schwamm|tabs)/i],
];

export function categorize(name = '') {
  for (const [cat, re] of CATS) if (re.test(name)) return cat;
  return 'Sonstiges';
}
