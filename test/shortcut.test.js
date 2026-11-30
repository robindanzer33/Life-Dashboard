// npm test  –  Kurzbefehl-Generator (server/shortcut.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildShortcut, normalizeListId } from '../server/shortcut.js';

const ID = '1A2B3C4D-0000-4000-8000-0123456789AB';
const plain = buildShortcut({ list: 'Einkaufsliste', url: 'https://DEINE-DOMAIN/api/sync/apple', token: 'test-token' });
const bound = buildShortcut({ list: 'Einkaufsliste', url: 'https://DEINE-DOMAIN/api/sync/apple', token: 'test-token', listId: ID });

const hasPlutil = spawnSync('plutil', ['-help']).error === undefined;
test('Plist ist gültig (plutil -lint)', { skip: !hasPlutil && 'plutil gibt es nur auf dem Mac' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ld-test-'));
  try {
    for (const [name, { xml }] of Object.entries({ plain, bound })) {
      const f = join(dir, `${name}.shortcut`);
      writeFileSync(f, xml);
      const r = spawnSync('plutil', ['-lint', f], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('kein Wiederholungsindex mehr', () => {
  assert.ok(!plain.xml.includes('Repeat Index'));
  assert.ok(!bound.xml.includes('Repeat Index'));
});

test('drei „enthält“-Bedingungen mit |pos|', () => {
  const contains = plain.xml.match(/<key>WFCondition<\/key>\s*<integer>99<\/integer>/g) || [];
  assert.equal(contains.length, 3);
  assert.ok(plain.xml.includes('<string>pos</string>'));
  assert.ok(plain.xml.includes('<string>All Keys</string>'));
  // Fehleranzeige nutzt weiter „hat einen beliebigen Wert“
  assert.equal((plain.xml.match(/<key>WFCondition<\/key>\s*<integer>100<\/integer>/g) || []).length, 1);
});

test('Identifier nur mit listId', () => {
  assert.ok(!plain.xml.includes('<key>Identifier</key>'));
  assert.ok(!plain.xml.includes('x-apple-reminderkit'));
  assert.ok(bound.xml.includes(`<string>&lt;x-apple-reminderkit://REMCDList/${ID}&gt;</string>`));
  assert.equal((bound.xml.match(/<key>Identifier<\/key>/g) || []).length, 1);
});

test('ohne Adresse/Schlüssel werden sie beim Import abgefragt', () => {
  const { xml } = buildShortcut({ list: 'To-Do Robin' });
  assert.equal((xml.match(/<key>ParameterKey<\/key>/g) || []).length, 2);
  assert.ok(!plain.xml.includes('<key>ParameterKey</key>'));
});

test('normalizeListId', () => {
  assert.equal(normalizeListId(ID.toLowerCase()), ID);
  assert.equal(normalizeListId(`<x-apple-reminderkit://REMCDList/${ID}>`), ID);
  assert.equal(normalizeListId(`x-apple-reminder://${ID}\n`), ID);
  assert.equal(normalizeListId(''), null);
  assert.equal(normalizeListId('abc"; drop'), null);
  assert.throws(() => buildShortcut({ list: 'X', listId: 'nope!' }), /ungültig/);
});
