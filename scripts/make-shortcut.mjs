#!/usr/bin/env node
// Erzeugt einen (unsignierten) Kurzbefehl, der eine Erinnerungen-Liste mit dem Dashboard abgleicht.
//
//   node scripts/make-shortcut.mjs "To-Do Robin"        → shortcuts/To-Do Robin.shortcut
//
// Auf dem Mac signieren und importieren (siehe shortcuts/README.md):
//   shortcuts sign --mode anyone --input "To-Do Robin.shortcut" --output "To-Do Robin Sync.shortcut"
//
// Adresse und Sync-Schlüssel stehen NICHT in der Datei, sie werden beim Import abgefragt.
import { writeFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIST = process.argv[2];
if (!LIST) { console.error('Aufruf: node scripts/make-shortcut.mjs "<Name der Erinnerungen-Liste>"'); process.exit(1); }
const OUT = process.argv[3] || join(dirname(fileURLToPath(import.meta.url)), '..', 'shortcuts', `${LIST}.shortcut`);

const OBJ = '￼'; // Platzhalter für eine Variable im Text
const uuid = () => randomUUID().toUpperCase();

// ---- Bausteine für Variablen -------------------------------------------------------------
const out = (uuid, name) => ({ Type: 'ActionOutput', OutputUUID: uuid, OutputName: name });
const repeatItem = (prop) => ({ Type: 'Variable', VariableName: 'Repeat Item', ...(prop ? { Aggrandizements: [{ Type: 'WFPropertyVariableAggrandizement', PropertyName: prop }] } : {}) });
const repeatIndex = () => ({ Type: 'Variable', VariableName: 'Repeat Index' });
const attach = (v) => ({ Value: v, WFSerializationType: 'WFTextTokenAttachment' });
// Text mit eingebetteten Variablen: tok`Bearer ${var}`
function tok(parts, ...vars) {
  let string = '';
  const attachmentsByRange = {};
  parts.forEach((p, i) => {
    string += p;
    if (i < vars.length) { attachmentsByRange[`{${string.length}, 1}`] = vars[i]; string += OBJ; }
  });
  return { Value: { string, attachmentsByRange }, WFSerializationType: 'WFTextTokenString' };
}
const txt = (s) => tok([s]);
const fields = (items) => ({
  Value: { WFDictionaryFieldValueItems: items.map(([k, v]) => ({ WFItemType: 0, WFKey: txt(k), WFValue: v })) },
  WFSerializationType: 'WFDictionaryFieldValue',
});

// ---- Aktionen ----------------------------------------------------------------------------
const actions = [];
const act = (id, params) => { actions.push({ WFWorkflowActionIdentifier: `is.workflow.actions.${id}`, WFWorkflowActionParameters: params }); return params.UUID; };
function repeatEach(input, body) {
  const g = uuid();
  act('repeat.each', { GroupingIdentifier: g, WFControlFlowMode: 0, WFInput: attach(input) });
  body();
  return act('repeat.each', { GroupingIdentifier: g, WFControlFlowMode: 2, UUID: uuid() });
}
function ifEquals(variable, value, body) {
  const g = uuid();
  act('conditional', { GroupingIdentifier: g, WFControlFlowMode: 0, WFCondition: 4, WFConditionalActionString: value, WFInput: { Type: 'Variable', Variable: attach(variable) } });
  body();
  act('conditional', { GroupingIdentifier: g, WFControlFlowMode: 1 });
  act('conditional', { GroupingIdentifier: g, WFControlFlowMode: 2, UUID: uuid() });
}

// 0/1: Adresse und Schlüssel (werden beim Import abgefragt)
const urlText = act('gettext', { UUID: uuid(), WFTextActionText: txt('https://DEINE-DOMAIN/api/sync/apple') });
const keyText = act('gettext', { UUID: uuid(), WFTextActionText: txt('') });

// Erinnerungen der Liste holen (auch erledigte)
const reminders = act('filter.reminders', {
  UUID: uuid(),
  WFContentItemFilter: {
    Value: {
      WFActionParameterFilterPrefix: 1,
      WFContentPredicateBoundedDate: false,
      WFActionParameterFilterTemplates: [{
        Operator: 4, Property: 'List', Removable: true,
        Values: { Enumeration: { Value: LIST, WFSerializationType: 'WFStringSubstitutableState' } },
      }],
    },
    WFSerializationType: 'WFContentPredicateTableTemplate',
  },
});

// Pro Erinnerung eine Zeile: Titel <Tab> erledigt <Tab> fällig
const lines = repeatEach(out(reminders, 'Reminders'), () => {
  act('gettext', { UUID: uuid(), WFTextActionText: tok(['', '\t', '\t', ''], repeatItem('Title'), repeatItem('Is Completed'), repeatItem('Due Date')) });
});

// An den Server schicken
const response = act('downloadurl', {
  UUID: uuid(),
  WFURL: tok(['', ''], out(urlText, 'Text')),
  WFHTTPMethod: 'POST',
  ShowHeaders: true,
  WFHTTPHeaders: fields([['Authorization', tok(['Bearer ', ''], out(keyText, 'Text'))]]),
  WFHTTPBodyType: 'JSON',
  WFJSONValues: fields([['list', txt(LIST)], ['items', tok(['', ''], out(lines, 'Repeat Results'))]]),
});
const dict = act('detect.dictionary', { UUID: uuid(), WFInput: attach(out(response, 'Contents of URL')) });
const getKey = (key) => act('getvalueforkey', { UUID: uuid(), WFInput: attach(out(dict, 'Dictionary')), WFGetDictionaryValueType: 'Value', WFDictionaryKey: typeof key === 'string' ? txt(key) : key });

// Neu im Dashboard → in Erinnerungen anlegen
const toAdd = getKey('add');
repeatEach(out(toAdd, 'Dictionary Value'), () => {
  act('addnewreminder', {
    UUID: uuid(),
    WFCalendarItemTitle: tok(['', ''], repeatItem()),
    WFCalendarItemCalendar: LIST,
    WFCalendarDescriptor: { Title: LIST, IsAllCalendar: false },
  });
});

// Abhaken / wieder öffnen / löschen – über die Position in der Liste von oben
const ops = getKey('ops');
repeatEach(out(reminders, 'Reminders'), () => {
  const op = act('getvalueforkey', { UUID: uuid(), WFInput: attach(out(ops, 'Dictionary Value')), WFGetDictionaryValueType: 'Value', WFDictionaryKey: tok(['', ''], repeatIndex()) });
  const opVar = out(op, 'Dictionary Value');
  ifEquals(opVar, 'complete', () => act('setters.reminders', { UUID: uuid(), Mode: 'Set', WFContentItemPropertyName: 'Is Completed', WFInput: attach(repeatItem()), WFReminderContentItemIsCompleted: true }));
  ifEquals(opVar, 'uncomplete', () => act('setters.reminders', { UUID: uuid(), Mode: 'Set', WFContentItemPropertyName: 'Is Completed', WFInput: attach(repeatItem()), WFReminderContentItemIsCompleted: false }));
  ifEquals(opVar, 'remove', () => act('removereminders', { UUID: uuid(), WFInput: attach(repeatItem()) }));
});

const workflow = {
  WFWorkflowClientVersion: '2700.0.4',
  WFWorkflowMinimumClientVersion: 900,
  WFWorkflowMinimumClientVersionString: '900',
  WFWorkflowHasOutputFallback: false,
  WFWorkflowHasShortcutInputVariables: false,
  WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59511 },
  WFWorkflowImportQuestions: [
    { ActionIndex: 0, Category: 'Parameter', ParameterKey: 'WFTextActionText', Text: 'Sync-Adresse deines Dashboards (Domain eintragen, Rest so lassen)', DefaultValue: 'https://DEINE-DOMAIN/api/sync/apple' },
    { ActionIndex: 1, Category: 'Parameter', ParameterKey: 'WFTextActionText', Text: 'Dein Sync-Schlüssel (Dashboard → Einstellungen → Apple Erinnerungen)', DefaultValue: '' },
  ],
  WFWorkflowInputContentItemClasses: [],
  WFWorkflowOutputContentItemClasses: [],
  WFWorkflowTypes: [],
  WFWorkflowActions: actions,
};

// ---- XML-Plist schreiben ------------------------------------------------------------------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function plist(v, ind = '') {
  const i2 = `${ind}\t`;
  if (Array.isArray(v)) return v.length ? `<array>\n${v.map((x) => i2 + plist(x, i2)).join('\n')}\n${ind}</array>` : '<array/>';
  if (v === true) return '<true/>';
  if (v === false) return '<false/>';
  if (typeof v === 'number') return `<integer>${v}</integer>`;
  if (typeof v === 'string') return `<string>${esc(v)}</string>`;
  const keys = Object.keys(v);
  return keys.length ? `<dict>\n${keys.map((k) => `${i2}<key>${esc(k)}</key>\n${i2}${plist(v[k], i2)}`).join('\n')}\n${ind}</dict>` : '<dict/>';
}
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plist(workflow)}\n</plist>\n`;
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, xml);
console.log(`${OUT} (${actions.length} Aktionen)`);
