#!/usr/bin/env node
// Holt die Sync-Kurzbefehle vom Dashboard und signiert sie auf dem Mac – ein Befehl für alles.
//
//   npm run shortcuts -- --url https://DEINE-DOMAIN --token <Sync-Schlüssel> [--list "Name"]…
//
// Ohne Repo (so steht es auch im Dashboard beim Kurzbefehl-Button):
//   curl -fsSL https://DEINE-DOMAIN/api/sync/apple/sign-shortcuts.mjs | node --input-type=module - --url https://DEINE-DOMAIN --token <Sync-Schlüssel> --list "Name"
//
// Pro Liste:
//   1. iCloud-ID der Liste aus Erinnerungen holen (osascript), damit „Erinnerung hinzufügen“
//      sicher in dieser Liste landet und nicht in der Standardliste.
//   2. Den unsignierten Kurzbefehl von /api/sync/apple/shortcut laden (Schlüssel nur im Header).
//   3. plutil -convert binary1 + shortcuts sign --mode anyone.
//   4. Als ~/Downloads/<Liste> Sync.shortcut speichern (chmod 600, der Schlüssel steckt darin).
// Ohne --list werden alle Listen geholt, die im Dashboard mit Apple verbunden sind.
//
// Nur macOS: `shortcuts sign` gibt es nur dort und braucht eine angemeldete Apple-ID.
// Statt --token geht auch die Umgebungsvariable LD_SYNC_TOKEN.
//
// Bewusst ohne Abhängigkeiten und ohne Importe aus dem Repo, damit es auch per curl | node läuft.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, copyFileSync, chmodSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';

const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };

// ---- Argumente -------------------------------------------------------------------------
function parseArgs(argv) {
  const o = { lists: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { const v = argv[++i]; if (v === undefined) fail(`${a} braucht einen Wert`); return v; };
    if (a === '--url') o.url = val();
    else if (a === '--token') o.token = val();
    else if (a === '--list') o.lists.push(val());
    else if (a === '--out') o.out = val();
    else if (a === '-h' || a === '--help') o.help = true;
    else if (a !== '-') fail(`Unbekannte Option: ${a} (Hilfe: --help)`);
  }
  return o;
}
const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log('Aufruf: npm run shortcuts -- --url https://DEINE-DOMAIN --token <Sync-Schlüssel> [--list "Name"]… [--out <Ordner>]');
  process.exit(0);
}
const token = args.token || process.env.LD_SYNC_TOKEN;
if (!args.url) fail('--url fehlt, z. B. --url https://DEINE-DOMAIN');
if (!token) fail('--token fehlt (Dashboard → Einstellungen → Apple Erinnerungen → Sync-Schlüssel)');
if (process.platform !== 'darwin') fail('Signieren geht nur auf dem Mac (shortcuts sign gibt es nur unter macOS).');
const base = args.url.trim().replace(/\/+$/, '').replace(/\/api\/sync\/apple$/, '');
if (!/^https?:\/\//.test(base)) fail(`--url muss mit https:// beginnen: ${args.url}`);
const outDir = args.out || join(homedir(), 'Downloads');
const headers = { Authorization: `Bearer ${token}` };

// ---- Helfer ------------------------------------------------------------------------------
const fileName = (list) => list.replace(/[\\/:*?"<>|]/g, '-');
const normalizeListId = (v) => {
  const id = String(v || '').trim().replace(/^<|>$/g, '').split('/').pop();
  return /^[A-Za-z0-9-]{8,64}$/.test(id) ? id.toUpperCase() : null;
};

class Missing extends Error {}
function reminderListId(name) {
  const quoted = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  try {
    const out = execFileSync('osascript', ['-e', `tell application "Reminders" to get id of list "${quoted}"`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
    const id = normalizeListId(out);
    if (!id) throw new Error(`Unerwartete Antwort von Erinnerungen: ${out.trim()}`);
    return id;
  } catch (err) {
    const msg = String(err.stderr || err.message || '');
    if (/-1728|Can.t get list|kann .* nicht/i.test(msg)) throw new Missing(`Die Liste „${name}“ gibt es in Erinnerungen auf diesem Mac nicht. Name genau wie in Erinnerungen schreiben (auch Groß/Klein) und prüfen, ob die Liste per iCloud auf dem Mac angekommen ist.`);
    if (/-1743|not authori[sz]ed|nicht berechtigt/i.test(msg)) throw new Error('Das Terminal darf Erinnerungen nicht steuern. Systemeinstellungen → Datenschutz & Sicherheit → Automation → Terminal → Erinnerungen erlauben, dann nochmal starten.');
    throw new Error(`Erinnerungen nicht erreichbar: ${msg.trim() || err.message}`);
  }
}

async function getJson(path) {
  let res;
  try { res = await fetch(`${base}${path}`, { headers }); } catch (err) { throw new Error(`${base} nicht erreichbar: ${err.cause?.message || err.message}`); }
  const body = await res.text();
  if (!res.ok) throw new Error(`Dashboard: ${errorText(body, res.status)}`);
  return { res, body };
}
const errorText = (body, status) => { try { return JSON.parse(body).error || `HTTP ${status}`; } catch { return `HTTP ${status}`; } };

// shortcuts sign meldet bei gültigen Dateien oft „ERROR: Unrecognized attribute string flag …“ – harmlos.
const NOISE = /Unrecognized attribute string flag/;
function run(cmd, cmdArgs) {
  const r = spawnSync(cmd, cmdArgs, { encoding: 'utf8' });
  const noise = (s) => String(s || '').split('\n').filter((l) => l.trim() && !NOISE.test(l)).join('\n');
  if (r.error) throw new Error(`${cmd} nicht gefunden (${r.error.message})`);
  if (r.status !== 0) throw new Error(`${cmd} ist fehlgeschlagen:\n${noise(r.stderr) || noise(r.stdout) || `Exit-Code ${r.status}`}`);
  const rest = noise(r.stderr);
  if (rest) console.error(rest);
}

async function signOne(list, tmp) {
  const listId = reminderListId(list);
  const q = new URLSearchParams({ list, list_id: listId });
  const { body } = await getJson(`/api/sync/apple/shortcut?${q}`);
  const raw = join(tmp, `${fileName(list)}.shortcut`);
  const signed = join(tmp, `${fileName(list)} Sync.shortcut`);
  writeFileSync(raw, body, { mode: 0o600 });
  run('plutil', ['-convert', 'binary1', raw]);
  run('shortcuts', ['sign', '--mode', 'anyone', '--input', raw, '--output', signed]);
  if (!existsSync(signed)) throw new Error('shortcuts sign hat keine Datei erzeugt (mit iCloud angemeldet?)');
  mkdirSync(outDir, { recursive: true });
  const dest = join(outDir, `${fileName(list)} Sync.shortcut`);
  rmSync(dest, { force: true });
  copyFileSync(signed, dest);
  chmodSync(dest, 0o600);
  return { dest, listId };
}

// ---- Los ---------------------------------------------------------------------------------
// Zuerst Adresse und Schlüssel prüfen, bevor Erinnerungen angefasst wird
let info;
try { info = JSON.parse((await getJson('/api/sync/apple')).body); } catch (err) { fail(err.message); }
console.log(`Dashboard ${base} · Sync-Schlüssel von ${info.user}`);
let lists = args.lists.map((name) => ({ apple_list: name, explicit: true }));
if (!lists.length) {
  const seen = new Set();
  lists = (info.apple_lists || []).filter((l) => !seen.has(l.apple_list.toLowerCase()) && seen.add(l.apple_list.toLowerCase()));
  if (!lists.length) fail(`Im Dashboard ist für ${info.user || 'diesen Schlüssel'} keine Liste mit Apple Erinnerungen verbunden.`);
  console.log(`Verbundene Listen: ${lists.map((l) => `„${l.apple_list}“`).join(', ')}`);
}

const tmp = mkdtempSync(join(tmpdir(), 'ld-shortcuts-'));
const done = [];
const skipped = [];
let failure = null;
try {
  for (const l of lists) {
    try {
      const { dest, listId } = await signOne(l.apple_list, tmp);
      done.push(dest);
      console.log(`✓ ${l.apple_list} → ${dest} (iCloud-ID ${listId.slice(0, 8)}…)`);
    } catch (err) {
      // Ausdrücklich genannte Liste fehlt → abbrechen. Automatisch gefundene → überspringen
      // (z. B. eine Liste, die nur in der iCloud des anderen liegt).
      if (err instanceof Missing && !l.explicit) { skipped.push(l.apple_list); console.error(`– übersprungen: ${err.message}`); continue; }
      throw err;
    }
  }
} catch (err) {
  failure = err;
} finally {
  rmSync(tmp, { recursive: true, force: true }); // vor process.exit, sonst bliebe der Ordner liegen
}
if (failure) fail(failure.message);

if (done.length) {
  console.log('\nDie Datei(en) per AirDrop ans iPhone schicken und dort „Kurzbefehl hinzufügen“ tippen.');
  console.log('Die Dateien enthalten deinen Sync-Schlüssel – nicht weitergeben. Nach dem AirDrop kannst du sie löschen.');
}
if (skipped.length) process.exitCode = 1;
