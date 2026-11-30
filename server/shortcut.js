// Erzeugt einen (unsignierten) Kurzbefehl, der eine Erinnerungen-Liste mit dem Dashboard abgleicht.
// Wird vom Server (Button in den Listen-Einstellungen) und von scripts/make-shortcut.mjs benutzt.
//
// buildShortcut({ list, url, token })
//   list  – Name der Liste in Erinnerungen
//   url   – Sync-Adresse (…/api/sync/apple). Fehlt sie, wird sie beim Import abgefragt.
//   token – Sync-Schlüssel. Fehlt er, wird er beim Import abgefragt.
// Ergebnis: XML-Plist als String. Apple importiert nur signierte Kurzbefehle, signiert wird auf
// einem Mac mit `shortcuts sign` (siehe shortcuts/README.md).
import { randomUUID } from 'node:crypto';

const OBJ = '￼'; // Platzhalter für eine Variable im Text
const uuid = () => randomUUID().toUpperCase();

// ---- Bausteine für Variablen -------------------------------------------------------------
const out = (id, name) => ({ Type: 'ActionOutput', OutputUUID: id, OutputName: name });
const repeatItem = (prop) => ({ Type: 'Variable', VariableName: 'Repeat Item', ...(prop ? { Aggrandizements: [{ Type: 'WFPropertyVariableAggrandizement', PropertyName: prop }] } : {}) });
const repeatIndex = () => ({ Type: 'Variable', VariableName: 'Repeat Index' });
const attach = (v) => ({ Value: v, WFSerializationType: 'WFTextTokenAttachment' });
// Text mit eingebetteten Variablen: tok(['Bearer ', ''], var)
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

// Bedingungen der „Wenn“-Aktion
const HAS_ANY_VALUE = 100; // „hat einen beliebigen Wert“

export function buildShortcut({ list, url, token } = {}) {
  const LIST = String(list || '').trim();
  if (!LIST) throw new Error('Name der Erinnerungen-Liste fehlt');

  const actions = [];
  const act = (id, params) => { actions.push({ WFWorkflowActionIdentifier: `is.workflow.actions.${id}`, WFWorkflowActionParameters: params }); return params.UUID; };
  function repeatEach(input, body) {
    const g = uuid();
    act('repeat.each', { GroupingIdentifier: g, WFControlFlowMode: 0, WFInput: attach(input) });
    body();
    return act('repeat.each', { GroupingIdentifier: g, WFControlFlowMode: 2, UUID: uuid() });
  }
  // Wenn <variable> hat einen beliebigen Wert … Ende
  function ifHasValue(variable, body) {
    const g = uuid();
    act('conditional', { GroupingIdentifier: g, WFControlFlowMode: 0, WFCondition: HAS_ANY_VALUE, WFInput: { Type: 'Variable', Variable: attach(variable) } });
    body();
    act('conditional', { GroupingIdentifier: g, WFControlFlowMode: 1 });
    act('conditional', { GroupingIdentifier: g, WFControlFlowMode: 2, UUID: uuid() });
  }

  // 0/1: Adresse und Schlüssel (fest eingetragen oder beim Import abgefragt)
  const urlText = act('gettext', { UUID: uuid(), WFTextActionText: txt(url || 'https://DEINE-DOMAIN/api/sync/apple') });
  const keyText = act('gettext', { UUID: uuid(), WFTextActionText: txt(token || '') });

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
  const getKey = (input, key) => act('getvalueforkey', { UUID: uuid(), WFInput: attach(input), WFGetDictionaryValueType: 'Value', WFDictionaryKey: typeof key === 'string' ? txt(key) : key });

  // Fehler vom Server (falscher Schlüssel, Liste nicht gefunden …) anzeigen und abbrechen
  const err = getKey(out(dict, 'Dictionary'), 'error');
  ifHasValue(out(err, 'Dictionary Value'), () => {
    act('showresult', { Text: tok(['Dashboard-Sync „' + LIST + '“: ', ''], out(err, 'Dictionary Value')) });
    act('exit', {});
  });

  // Neu im Dashboard → in Erinnerungen anlegen
  const toAdd = getKey(out(dict, 'Dictionary'), 'add');
  repeatEach(out(toAdd, 'Dictionary Value'), () => {
    act('addnewreminder', {
      UUID: uuid(),
      WFCalendarItemTitle: tok(['', ''], repeatItem()),
      WFCalendarItemCalendar: LIST,
      WFCalendarDescriptor: { Title: LIST, IsAllCalendar: false },
    });
  });

  // Abhaken / wieder öffnen / löschen. Der Server schickt drei Wörterbücher
  // (Position in der Liste von oben → Titel). Pro Erinnerung wird nachgeschaut, ob ihre
  // Position darin vorkommt – „hat einen beliebigen Wert“ statt Textvergleich.
  const doneAt = getKey(out(dict, 'Dictionary'), 'done_at');
  const openAt = getKey(out(dict, 'Dictionary'), 'open_at');
  const removeAt = getKey(out(dict, 'Dictionary'), 'remove_at');
  repeatEach(out(reminders, 'Reminders'), () => {
    const at = (source) => out(getKey(out(source, 'Dictionary Value'), tok(['', ''], repeatIndex())), 'Dictionary Value');
    ifHasValue(at(doneAt), () => act('setters.reminders', { UUID: uuid(), Mode: 'Set', WFContentItemPropertyName: 'Is Completed', WFInput: attach(repeatItem()), WFReminderContentItemIsCompleted: true }));
    ifHasValue(at(openAt), () => act('setters.reminders', { UUID: uuid(), Mode: 'Set', WFContentItemPropertyName: 'Is Completed', WFInput: attach(repeatItem()), WFReminderContentItemIsCompleted: false }));
    ifHasValue(at(removeAt), () => act('removereminders', { UUID: uuid(), WFInput: attach(repeatItem()) }));
  });

  const questions = [];
  if (!url) questions.push({ ActionIndex: 0, Category: 'Parameter', ParameterKey: 'WFTextActionText', Text: 'Sync-Adresse deines Dashboards (Domain eintragen, Rest so lassen)', DefaultValue: 'https://DEINE-DOMAIN/api/sync/apple' });
  if (!token) questions.push({ ActionIndex: 1, Category: 'Parameter', ParameterKey: 'WFTextActionText', Text: 'Dein Sync-Schlüssel (Dashboard → Einstellungen → Apple Erinnerungen)', DefaultValue: '' });

  const workflow = {
    WFWorkflowClientVersion: '2700.0.4',
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: '900',
    WFWorkflowHasOutputFallback: false,
    WFWorkflowHasShortcutInputVariables: false,
    WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59511 },
    WFWorkflowImportQuestions: questions,
    WFWorkflowInputContentItemClasses: [],
    WFWorkflowOutputContentItemClasses: [],
    WFWorkflowTypes: [],
    WFWorkflowActions: actions,
  };
  return { xml: toPlist(workflow), actions: actions.length };
}

// ---- XML-Plist ---------------------------------------------------------------------------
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
const toPlist = (v) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plist(v)}\n</plist>\n`;
