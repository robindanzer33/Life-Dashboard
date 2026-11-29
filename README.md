# Life-Dashboard

Ein gemeinsames Dashboard für zwei: Kalender, Essensplan, Rezepte, To-Dos, Einkaufsliste mit Vorrat und Freunde. Selbst gehostet und verspielt, mit vielen kleinen Animationen und haptischem Feedback. Funktioniert auf Handy, Tablet und Desktop.

## Funktionen

| Bereich | Was es kann |
| --- | --- |
| **Kalender** (Startscreen) | Gemeinsamer Monatskalender mit Farbe pro Person, Filter, Wischen zum Monatswechsel. Tagesübersicht mit Terminen, Essen, fälligen To-Dos und Geburtstagen. Import von `.ics`-Dateien und Abos per Kalender-URL (iCloud, Google, Outlook), automatisch alle 30 Min aktualisiert. |
| **Essen** | Wochenplan (Frühstück / Mittag / Abend), Rezeptsammlung mit Favoriten, Tags und Portionsrechner. **Import per Instagram-Reel-Link**: Titel, Bild, Zutaten und Schritte werden aus der Beschreibung erkannt. Klappt das nicht, Beschreibung einfügen, der gleiche Parser übernimmt. |
| **Einkauf** | Einkaufsliste nach Kategorien, wird aus Essensplan und Rezepten erzeugt und **zieht automatisch ab, was im Vorrat ist**. Abgehakte Einkäufe wandern per Knopfdruck in den Vorrat; „Gekocht“ im Essensplan zieht die Zutaten wieder ab. Mindestmengen mit Warnung. |
| **To-Dos** | Beliebig viele Listen, gemeinsam oder privat, mit Fälligkeit, Zuständigkeit und Notizen. Sync-API für Apple Erinnerungen (siehe unten). |
| **Freunde** | Pro Person ein Bereich mit Erinnerungen, Geschenkideen und Remindern, Geburtstags-Countdown. |

Änderungen erscheinen live auf allen Geräten (Server-Sent Events).

## Lokal starten

Voraussetzung: Node.js ≥ 22.5 (nutzt die eingebaute SQLite-Datenbank).

```bash
npm install
npm run dev        # Oberfläche: http://localhost:5173 · API: http://localhost:8787
```

Produktiv ohne Docker:

```bash
npm run build
npm start          # alles auf http://localhost:8787
```

## Auf dem eigenen Server (Docker)

```bash
git clone https://github.com/robindanzer33/Life-Dashboard.git
cd Life-Dashboard
docker compose up -d --build
```

Die Daten (SQLite-Datei und Bilder) liegen in `./data`, dieses Verzeichnis sichern.

| Variable | Bedeutung |
| --- | --- |
| `PORT` | Port des Servers (Standard `8787`) |
| `DATA_DIR` | Ablage für Datenbank und Bilder (Standard `./data`) |
| `APP_PASSWORD` | Wenn gesetzt, fragt der Browser beim Öffnen nach einem Passwort (Benutzername egal) |
| `TZ` | Zeitzone für Kalender-Importe, z. B. `Europe/Berlin` |

Von außerhalb des Heimnetzes am besten hinter einen Reverse-Proxy mit HTTPS stellen (z. B. Caddy, Nginx Proxy Manager) oder per Tailscale/WireGuard erreichbar machen. Auf dem iPhone über Safari → Teilen → „Zum Home-Bildschirm“ wie eine App nutzen.

## Apple Erinnerungen synchronisieren

Apple bietet für Erinnerungen keine Web-API, und seit iOS 13 laufen Erinnerungen auch nicht mehr über CalDAV. Ein Server (auch die Ubuntu-VM) kann sie also nicht direkt lesen. Darum dieser Aufbau:

- **Der Server ist die Zentrale.** Er läuft immer und merkt sich pro Liste den Stand des letzten Abgleichs.
- **Die iPhones melden sich per Kurzbefehl** (Automation „Erinnerungen wird geschlossen“ plus ein paar feste Uhrzeiten). Es muss nichts von Apple dauerhaft laufen.
- **Zwei-Wege-Abgleich mit Gedächtnis:** neu, abgehakt, wieder geöffnet und gelöscht werden in beide Richtungen übernommen. Abgeglichen wird über den Titel; ein umbenannter Eintrag zählt als gelöscht + neu.
- **Jede Person hat einen eigenen Sync-Schlüssel** (Einstellungen → Apple Erinnerungen). Listen, die ein iPhone zum ersten Mal schickt, werden als eigene Liste dieser Person angelegt.
- **Ein iPhone pro Liste:** Eine geteilte iCloud-Liste wird nur auf einem iPhone verbunden – das andere bekommt die Änderungen über iCloud. Meldet sich ein zweites iPhone für dieselbe Liste, lehnt der Server mit einer Erklärung ab (zurücksetzbar in den Listen-Einstellungen).
- **Alle Listen sind für beide sichtbar.** Auf der Liste des anderen kann man Aufgaben übernehmen oder etwas für ihn/sie hinzufügen.

Die iPhones müssen den Server erreichen können – von unterwegs z. B. über eine Domain mit HTTPS (Caddy, Nginx Proxy Manager) oder über Tailscale.

### Kurzbefehl einrichten (pro Liste)

1. In der Liste im Dashboard „Mit Apple Erinnerungen verbinden“ einschalten und den Namen der Erinnerungen-Liste eintragen.
2. Kurzbefehle → neuer Kurzbefehl → **Erinnerungen suchen**, Filter „Liste ist …“ (kein Filter auf „Erledigt“).
3. **Wiederholen mit jedem Objekt** → **Wörterbuch**: `title` = Titel, `done` = Ist erledigt, `due` = Fälligkeitsdatum.
4. **Inhalte von URL abrufen**: `POST https://<server>/api/sync/apple`, Header `Authorization: Bearer <Sync-Schlüssel>`, JSON `{ "list": "<Name>", "items": <Wiederholungsergebnisse> }`.
5. Antwort auswerten:
   - `add` → für jeden Titel **Erinnerung hinzufügen**
   - `complete` / `uncomplete` → Erinnerung mit diesem Titel suchen → **Erinnerung bearbeiten**: Erledigt an/aus
   - `remove` → Erinnerung mit diesem Titel suchen → **Erinnerungen entfernen**
6. Automation: App „Erinnerungen“ → „Wird geschlossen“ → Sofort ausführen; dazu z. B. Tageszeit 7/12/18 Uhr.

Verbindungstest: `GET /api/sync/apple` mit dem Header liefert Name und verbundene Listen. Die Aktionsnamen in Kurzbefehle können je nach iOS-Version leicht abweichen.

## API (Auszug)

`/api/events`, `/api/feeds`, `/api/calendar/import`, `/api/recipes` (+ `/import`, `/:id/to-shopping`), `/api/meals` (+ `/:id/cook`), `/api/shopping` (+ `/generate`, `/checkout`), `/api/pantry`, `/api/lists`, `/api/todos`, `/api/friends`, `/api/entries`, `/api/sync/apple`, `/api/live` (SSE).

## Technik

Node.js + Express + `node:sqlite` · React 19 + Vite · Motion für Animationen · lucide-Icons · Nunito.
