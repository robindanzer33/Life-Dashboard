# Fertige Kurzbefehle für Apple Erinnerungen

Pro Erinnerungen-Liste ein Kurzbefehl. Er schickt die Liste ans Dashboard und setzt die Antwort um: neue Einträge anlegen, abhaken, wieder öffnen, löschen. Adresse und Sync-Schlüssel stehen nicht in der Datei, sie werden beim Import abgefragt.

Apple importiert nur signierte Kurzbefehle. Signieren geht nur auf einem Mac (macOS 12 oder neuer, mit iCloud angemeldet).

## Am einfachsten: aus dem Dashboard

Liste bearbeiten → *Mit Apple Erinnerungen verbinden* → **Kurzbefehl erstellen** → *Befehl für den Mac kopieren*. Der Befehl lädt den Kurzbefehl von `/api/sync/apple/shortcut` (Listenname, Adresse und Sync-Schlüssel sind schon eingetragen, nichts wird beim Import abgefragt), signiert ihn und zeigt die Datei `<Liste> Sync.shortcut` im Finder.

## Auf dem Mac signieren

Im Terminal (Beispiel für „To-Do Robin“):

```bash
cd ~/Downloads
curl -L -o todo.shortcut "https://raw.githubusercontent.com/robindanzer33/Life-Dashboard/main/shortcuts/To-Do%20Robin.shortcut"
plutil -convert binary1 todo.shortcut
shortcuts sign --mode anyone --input todo.shortcut --output "To-Do Robin Sync.shortcut"
```

Danach `To-Do Robin Sync.shortcut` per AirDrop ans iPhone schicken und dort „Kurzbefehl hinzufügen“ tippen. Beim Import fragt er nach der Sync-Adresse (`https://<domain>/api/sync/apple`) und dem Sync-Schlüssel aus Einstellungen → Apple Erinnerungen.

## Für eine andere Liste

```bash
node scripts/make-shortcut.mjs "Name der Liste"    # → shortcuts/Name der Liste.shortcut
```

Dann wie oben signieren. Der Listenname muss genau so heißen wie in Erinnerungen.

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
5. `done_at` / `open_at` / `remove_at`: je ein Wörterbuch Position → Titel. Der Kurzbefehl geht die Liste aus Schritt 1 noch einmal durch, holt pro Erinnerung den Wert für ihre Position (Wiederholungsindex) und prüft mit **„hat einen beliebigen Wert“**, ob sie abgehakt, wieder geöffnet oder gelöscht werden muss.
   (`ops` mit Textwerten gibt es weiterhin für ältere Kurzbefehle.)
