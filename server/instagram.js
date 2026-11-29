// Rezept-Import aus einem Instagram-Reel (oder jeder anderen Seite mit Open-Graph-Tags).
// Instagram liefert die Beschreibung nicht immer aus – dann kann die Beschreibung
// im Frontend eingefügt werden und läuft durch denselben Parser.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { UPLOAD_DIR } from './db.js';
import { parseCaption } from './parse.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function readMeta(html) {
  const out = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const attrs = {};
    for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[m[1].toLowerCase()] = m[2] ?? m[3];
    const key = (attrs.property || attrs.name || '').toLowerCase();
    if (key && attrs.content != null && !(key in out)) out[key] = decode(attrs.content);
  }
  return out;
}

// Instagram: 'xyz likes, 3 comments - user am 1. Mai 2025: "Caption…".'
function captionFrom(desc = '') {
  const m = desc.match(/^[\s\S]*?:\s*["“]([\s\S]*)["”]\s*\.?\s*$/);
  return (m ? m[1] : desc).trim();
}

async function downloadImage(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) return null;
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
    const buf = Buffer.from(await r.arrayBuffer());
    const file = `${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16)}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);
    return `/uploads/${file}`;
  } catch {
    return null;
  }
}

export async function importRecipe({ url, caption }) {
  let meta = {};
  if (url) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8', Accept: 'text/html' },
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      });
      meta = readMeta(await r.text());
    } catch { /* offline oder blockiert */ }
  }
  const text = caption?.trim() || captionFrom(meta['og:description'] || meta.description || '');
  const parsed = parseCaption(text);
  const image = meta['og:image'] ? await downloadImage(meta['og:image']) : null;
  return {
    found: Boolean(text) && parsed.ingredients.length > 0,
    hadCaption: Boolean(text),
    title: parsed.title,
    ingredients: parsed.ingredients,
    instructions: parsed.instructions,
    image,
    source_url: url || null,
  };
}
