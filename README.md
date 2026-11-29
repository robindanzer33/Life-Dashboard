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
| `SYNC_TOKEN` | Token für den Apple-Erinnerungen-Sync |
| `TZ` | Zeitzone für Kalender-Importe, z. B. `Europe/Berlin` |

Von außerhalb des Heimnetzes am besten hinter einen Reverse-Proxy mit HTTPS stellen (z. B. Caddy, Nginx Proxy Manager) oder per Tailscale/WireGuard erreichbar machen. Auf dem iPhone über Safari → Teilen → „Zum Home-Bildschirm“ wie eine App nutzen.

## Apple Erinnerungen synchronisieren

Apple bietet für Erinnerungen keine öffentliche Web-API. Der Sync läuft deshalb über die **Kurzbefehle-App** auf dem iPhone, die auf Erinnerungen zugreifen darf.

**Erinnerungen → Dashboard** (z. B. als Automation „täglich“ oder „beim Öffnen von Erinnerungen“):

1. *Erinnerungen suchen*: Liste = „Gemeinsam“
2. *Wiederholen mit jedem*: *Wörterbuch* mit `title` = Titel, `done` = Ist erledigt, `due` = Fälligkeitsdatum (ISO 8601)
3. *Inhalte von URL abrufen*: `POST https://<dein-server>/api/sync/reminders`, Header `Authorization: Bearer <SYNC_TOKEN>`, JSON-Body `{ "list": "Gemeinsam", "items": <Wiederholungsergebnisse> }`

**Dashboard → Erinnerungen**:

1. *Inhalte von URL abrufen*: `GET https://<dein-server>/api/sync/reminders?list=Gemeinsam` (gleicher Header)
2. *Wörterbuchwert abrufen* `todos`, *Wiederholen mit jedem*: wenn `done` falsch ist und keine Erinnerung mit diesem Titel existiert → *Erinnerung hinzufügen*

Abgeglichen wird über den Titel innerhalb der Liste. Welche Erinnerungen-Liste zu welcher Dashboard-Liste gehört, stellst du in den Listen-Einstellungen ein. Hinweis: Der Sync ist in v0.1 noch Beta. Gelöschte Einträge werden nicht übertragen.

## API (Auszug)

`/api/events`, `/api/feeds`, `/api/calendar/import`, `/api/recipes` (+ `/import`, `/:id/to-shopping`), `/api/meals` (+ `/:id/cook`), `/api/shopping` (+ `/generate`, `/checkout`), `/api/pantry`, `/api/lists`, `/api/todos`, `/api/friends`, `/api/entries`, `/api/sync/reminders`, `/api/live` (SSE).

## Technik

Node.js + Express + `node:sqlite` · React 19 + Vite · Motion für Animationen · lucide-Icons · Nunito.
