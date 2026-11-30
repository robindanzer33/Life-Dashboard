# Fertige Kurzbefehle für Apple Erinnerungen

Pro Erinnerungen-Liste ein Kurzbefehl. Er schickt die Liste ans Dashboard und setzt die Antwort um: neue Einträge anlegen, abhaken, wieder öffnen, löschen.

Apple importiert nur signierte Kurzbefehle. Signieren geht nur auf einem Mac (macOS 12 oder neuer, mit iCloud angemeldet).

## Am einfachsten: ein Befehl auf dem Mac

Signieren geht nur auf dem Mac. Danach die Datei per AirDrop ans iPhone.

Liste bearbeiten → *Mit Apple Erinnerungen verbinden* → **Kurzbefehl erstellen** → *Befehl für den Mac kopieren* und im Terminal einfügen. Das braucht Node.js 18 oder neuer. Der Befehl lädt `scripts/sign-shortcuts.mjs` vom eigenen Dashboard und führt es für genau diese Liste aus:

```bash
curl -fsSL https://DEINE-DOMAIN/api/sync/apple/sign-shortcuts.mjs | node --input-type=module - --url https://DEINE-DOMAIN --token <Sync-Schlüssel> --list "Einkaufsliste"
```

Aus dem Repo geht dasselbe so, ohne `--list` für alle Listen, die im Dashboard mit Apple verbunden sind (To-dos und Einkaufsliste):

```bash
npm run shortcuts -- --url https://DEINE-DOMAIN --token <Sync-Schlüssel> [--list "Name"]…
```

Pro Liste macht das Skript Folgendes:

1. Es holt die **iCloud-ID** der Liste aus Erinnerungen (`osascript`). Gibt es die Liste auf dem Mac nicht, bricht es mit einer Meldung ab. Beim ersten Mal fragt macOS, ob das Terminal Erinnerungen steuern darf.
2. Es lädt den Kurzbefehl von `/api/sync/apple/shortcut`. Listenname, Adresse, Schlüssel und iCloud-ID sind eingetragen, beim Import wird nichts abgefragt. Der Schlüssel geht nur im `Authorization`-Header mit.
3. Es führt `plutil -convert binary1` und `shortcuts sign --mode anyone` aus. Die harmlosen Meldungen `ERROR: Unrecognized attribute string flag` blendet es aus.
4. Es legt `~/Downloads/<Liste> Sync.shortcut` ab (nur für dich lesbar, weil der Schlüssel darin steckt). Zwischendateien löscht es.

Statt `--token` geht auch die Umgebungsvariable `LD_SYNC_TOKEN`, dann steht der Schlüssel nicht im Terminal-Verlauf.

### iCloud-ID der Liste

Ohne die ID übernimmt iOS beim Import bei **Erinnerung hinzufügen** die Liste oft nicht. Neue Einträge landen dann in der Standardliste. Das Skript trägt die ID selbst ein. Für den Download ohne Skript kann man sie in den Listen-Einstellungen unter *iCloud-ID der Liste* hinterlegen:

```bash
osascript -e 'tell application "Reminders" to get id of list "Einkaufsliste"'
```

## Von Hand signieren

Die Vorlage im Repo fragt Adresse und Schlüssel beim Import ab:

```bash
cd ~/Downloads
curl -L -o todo.shortcut "https://raw.githubusercontent.com/robindanzer33/Life-Dashboard/main/shortcuts/To-Do%20Robin.shortcut"
plutil -convert binary1 todo.shortcut
shortcuts sign --mode anyone --input todo.shortcut --output "To-Do Robin Sync.shortcut"
```

Für eine andere Liste, optional fest an die iCloud-ID gebunden:

```bash
node scripts/make-shortcut.mjs "Name der Liste" [--list-id <iCloud-ID>]    # → shortcuts/Name der Liste.shortcut
```

Der Listenname muss genau so heißen wie in Erinnerungen.

## Einkaufsliste

Geht genauso: Einkauf → Button **Erinnerungen** → verbinden, Namen der Liste eintragen (Standard „Einkaufsliste“) → **Kurzbefehl erstellen**. Artikel stehen in Erinnerungen mit Menge („2 l Milch“). Eingetipptes wird in Menge und Name zerlegt. Erledigte Erinnerungen, die das Dashboard nie kannte, werden nicht übernommen. Nach „Einkauf fertig“ werden die gekauften Sachen auch in Erinnerungen gelöscht.

## Automatisch ausführen

Automationen kann man nicht in eine `.shortcut`-Datei packen, sie werden einmal auf dem iPhone angelegt:

1. Kurzbefehle-App → **Automation** → **+** → **App** → *Erinnerungen*.
2. **Wird geöffnet** und **Wird geschlossen** anhaken, **Sofort ausführen** wählen, Mitteilung aus.
3. Aktion **Kurzbefehl ausführen** → `<Liste> Sync`. Für mehrere Listen mehrere solche Aktionen untereinander.
4. Optional eine zweite Automation **Tageszeit** (z. B. 7, 12, 18 Uhr) mit denselben Aktionen.

Öffnen holt Änderungen aus dem Dashboard in Erinnerungen, Schließen schickt Änderungen aus Erinnerungen ins Dashboard. Einen Auslöser „jede Minute“ oder „Erinnerung abgehakt“ bietet iOS nicht.

## Nach dem Import prüfen

- Aktion **Erinnerungen suchen**: Filter *Liste ist* zeigt die richtige Liste.
- Aktion **Erinnerung hinzufügen**: Die richtige Liste ist ausgewählt.
- Ist eines der Felder leer, die Liste dort von Hand auswählen.

## Ablauf im Kurzbefehl

1. Alle Erinnerungen der Liste holen, auch erledigte.
2. Pro Erinnerung eine Zeile: Titel, erledigt, fällig (Tab-getrennt).
3. POST an `/api/sync/apple`.
4. `add`: neue Erinnerungen anlegen.
5. `done_at` / `open_at` / `remove_at`: je ein Wörterbuch Position → Titel. Der Kurzbefehl verbindet pro Wörterbuch einmal alle Schlüssel zu einem Text wie `|3|7|`. Dann geht er die Liste aus Schritt 1 noch einmal durch, zählt die Position in der Variablen `pos` mit und prüft mit **„enthält“**, ob der Text `|<pos>|` vorkommt. Eine Textprüfung kann nicht abbrechen. Die frühere Wörterbuch-Abfrage pro Erinnerung brach bei leerem Wörterbuch ab, und der *Wiederholungsindex* kam auf dem iPhone als Titel an.
   (`ops` mit Textwerten gibt es weiterhin für ältere Kurzbefehle.)
