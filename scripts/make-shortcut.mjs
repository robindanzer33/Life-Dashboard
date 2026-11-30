#!/usr/bin/env node
// Erzeugt einen (unsignierten) Kurzbefehl, der eine Erinnerungen-Liste mit dem Dashboard abgleicht.
// Adresse und Sync-Schlüssel werden beim Import abgefragt.
//
//   node scripts/make-shortcut.mjs "To-Do Robin"                       → shortcuts/To-Do Robin.shortcut
//   node scripts/make-shortcut.mjs "Einkaufsliste" --list-id 1A2B3C4D-… → Liste fest gebunden
//   node scripts/make-shortcut.mjs "Einkaufsliste" ziel.shortcut        → eigener Dateiname
//
// iCloud-ID auf dem Mac: osascript -e 'tell application "Reminders" to get id of list "Einkaufsliste"'
//
// Bequemer: npm run shortcuts -- --url https://DEINE-DOMAIN --token <Sync-Schlüssel>
// (holt fertige Kurzbefehle mit Adresse, Schlüssel und iCloud-ID vom Dashboard und signiert sie).
// Von Hand signieren: siehe shortcuts/README.md.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildShortcut } from '../server/shortcut.js';

const rest = [];
let listId;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--list-id') listId = process.argv[++i];
  else rest.push(process.argv[i]);
}
const [LIST, target] = rest;
if (!LIST || (listId !== undefined && !listId)) {
  console.error('Aufruf: node scripts/make-shortcut.mjs "<Name der Erinnerungen-Liste>" [--list-id <iCloud-ID>] [Zieldatei]');
  process.exit(1);
}
const OUT = target || join(dirname(fileURLToPath(import.meta.url)), '..', 'shortcuts', `${LIST}.shortcut`);

const { xml, actions } = buildShortcut({ list: LIST, listId });
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, xml);
console.log(`${OUT} (${actions} Aktionen${listId ? ', Liste per iCloud-ID gebunden' : ''})`);
