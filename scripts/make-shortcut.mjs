#!/usr/bin/env node
// Erzeugt einen (unsignierten) Kurzbefehl, der eine Erinnerungen-Liste mit dem Dashboard abgleicht.
//
//   node scripts/make-shortcut.mjs "To-Do Robin"        → shortcuts/To-Do Robin.shortcut
//
// Einfacher geht es im Dashboard: Liste bearbeiten → „Kurzbefehl erstellen“ (Adresse und
// Schlüssel sind dort schon eingetragen). Diese Datei hier fragt beides beim Import ab.
//
// Auf dem Mac signieren und importieren (siehe shortcuts/README.md):
//   shortcuts sign --mode anyone --input "To-Do Robin.shortcut" --output "To-Do Robin Sync.shortcut"
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildShortcut } from '../server/shortcut.js';

const LIST = process.argv[2];
if (!LIST) { console.error('Aufruf: node scripts/make-shortcut.mjs "<Name der Erinnerungen-Liste>"'); process.exit(1); }
const OUT = process.argv[3] || join(dirname(fileURLToPath(import.meta.url)), '..', 'shortcuts', `${LIST}.shortcut`);

const { xml, actions } = buildShortcut({ list: LIST });
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, xml);
console.log(`${OUT} (${actions} Aktionen)`);
