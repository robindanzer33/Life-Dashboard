import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

// ---------- API ----------
export const CLIENT_ID = Math.random().toString(36).slice(2);

async function req(method, url, body) {
  const r = await fetch(`/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Client': CLIENT_ID, 'X-User': String(load('ld.user', '') ?? '') },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    let msg = r.statusText;
    try { msg = (await r.json()).error || msg; } catch { /* kein JSON */ }
    throw new Error(msg);
  }
  return r.json();
}
export const api = {
  get: (u) => req('GET', u),
  post: (u, b = {}) => req('POST', u, b),
  patch: (u, b) => req('PATCH', u, b),
  del: (u) => req('DELETE', u),
};

// Foto hochladen: vorher auf max. 1600 px verkleinern (iPhone-Fotos sind sonst mehrere MB groß)
export async function uploadImage(file, max = 1600) {
  let blob = file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
  } catch { /* Format kann der Browser nicht zeichnen: Original schicken */ }
  const r = await fetch('/api/uploads', { method: 'POST', headers: { 'Content-Type': blob.type || 'image/jpeg', 'X-Client': CLIENT_ID }, body: blob });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Upload fehlgeschlagen');
  return (await r.json()).url;
}

// Live-Updates: Änderungen auf dem anderen Gerät erscheinen sofort
const subs = new Map();
let es;
function connect() {
  es = new EventSource('/api/live');
  es.onmessage = (e) => {
    const { topic, client } = JSON.parse(e.data);
    if (client === CLIENT_ID) return;
    subs.get(topic)?.forEach((f) => f());
  };
}
export function subscribe(topics, fn) {
  if (!es) connect();
  for (const t of topics) {
    if (!subs.has(t)) subs.set(t, new Set());
    subs.get(t).add(fn);
  }
  return () => topics.forEach((t) => subs.get(t)?.delete(fn));
}

export function useData(url, topics = []) {
  const [data, setData] = useState(null);
  const load = useCallback(() => (url ? api.get(url).then(setData).catch(() => setData((d) => d ?? [])) : Promise.resolve()), [url]);
  useEffect(() => { load(); }, [load]);
  const key = topics.join(',');
  useEffect(() => subscribe(key.split(','), load), [load, key]);
  return [data, setData, load];
}

// ---------- Haptik ----------
let hapticsOn = load('ld.haptics', true);
let iosSwitch;
export function setHaptics(v) { hapticsOn = v; save('ld.haptics', v); }
export function getHaptics() { return hapticsOn; }
export function haptic(kind = 'light') {
  if (!hapticsOn) return;
  try {
    if (navigator.vibrate) {
      navigator.vibrate(kind === 'success' ? [12, 50, 18] : kind === 'heavy' ? 22 : kind === 'warn' ? [30, 40, 30] : 9);
      return;
    }
  } catch { /* nicht unterstützt */ }
  // iOS (Safari 17.4+): ein Klick auf einen versteckten Switch löst das Taptic Engine Feedback aus
  try {
    if (!iosSwitch) {
      iosSwitch = document.createElement('label');
      iosSwitch.setAttribute('aria-hidden', 'true');
      iosSwitch.style.cssText = 'position:fixed;opacity:0;pointer-events:none;left:-99px';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      iosSwitch.appendChild(input);
      document.body.appendChild(iosSwitch);
    }
    iosSwitch.click();
  } catch { /* egal */ }
}

// Kleine Konfetti-Explosion an einem Element
const SPARK_COLORS = ['#3CC68A', '#FFC53D', '#FF7EB6', '#4DA3FF', '#9B7BFF', '#FF8A3D'];
export function burst(el, n = 10) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i');
    d.className = 'spark';
    d.style.left = `${cx}px`;
    d.style.top = `${cy}px`;
    d.style.background = SPARK_COLORS[i % SPARK_COLORS.length];
    document.body.appendChild(d);
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
    const dist = 22 + Math.random() * 26;
    d.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * dist}px), calc(-50% + ${Math.sin(a) * dist}px)) scale(0)`, opacity: 0.9 },
      ],
      { duration: 420 + Math.random() * 180, easing: 'cubic-bezier(.2,.7,.3,1)' }
    ).onfinish = () => d.remove();
  }
}

// ---------- Speicher ----------
export function load(key, fallback) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
export function save(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* privat */ }
}

export function useMedia(q) {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => matchMedia(q).matches
  );
}

// ---------- Datum ----------
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const startOfWeek = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); };
export const fmt = (d, o) => (typeof d === 'string' ? parseYmd(d) : d).toLocaleDateString('de-DE', o);
export const timeOf = (s) => (s && s.length > 10 ? s.slice(11, 16) : '');
export const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
}
export function daysUntilBirthday(b) {
  if (!b) return null;
  const t = today();
  const [, m, d] = b.split('-').map(Number);
  let n = new Date(t.getFullYear(), m - 1, d);
  if (n < t) n = new Date(t.getFullYear() + 1, m - 1, d);
  return Math.round((n - t) / 86400000);
}
export function relDay(s) {
  if (!s) return '';
  const diff = Math.round((parseYmd(s) - today()) / 86400000);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Morgen';
  if (diff === -1) return 'Gestern';
  if (diff > 1 && diff < 7) return fmt(s, { weekday: 'long' });
  return fmt(s, { day: 'numeric', month: 'short' });
}
export function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht';
}

export function fmtAmount(a, u) {
  if (a == null || a === '') return u || '';
  let v = Number(a);
  let unit = u;
  if (u === 'g' && v >= 1000) { v /= 1000; unit = 'kg'; }
  if (u === 'ml' && v >= 1000) { v /= 1000; unit = 'l'; }
  const s = Number.isInteger(v) ? String(v) : String(+v.toFixed(v < 10 ? 2 : 1)).replace('.', ',');
  return unit ? `${s} ${unit}` : s;
}

export const COLORS = ['#3CC68A', '#4DA3FF', '#9B7BFF', '#FF7EB6', '#FF8A3D', '#FFC53D', '#FF5C6C', '#2BC4C4'];
