# Deployment – Life-Dashboard

Anleitung für den Betrieb auf einem Linux-Server (getestet für Ubuntu 22.04/24.04) mit Docker. Geschrieben so, dass ein Mensch oder ein Server-Agent sie Schritt für Schritt abarbeiten kann.

## Überblick

| | |
| --- | --- |
| Laufzeit | Ein einzelner Docker-Container (`life-dashboard`), Node.js 24, kein externer Datenbankserver |
| Daten | SQLite `life.db` + Ordner `uploads/` im Host-Verzeichnis `DATA_PATH` (Standard `./data`) → **einziger Zustand, unbedingt sichern** |
| Port | Container `8787` → Host `${BIND_ADDR}:${HOST_PORT}` (Standard `127.0.0.1:8787`) |
| Health-Check | `GET /api/health` → `{"ok":true,"version":"…"}` (ohne Passwort) |
| Live-Updates | `GET /api/live` ist ein Server-Sent-Events-Stream → im Reverse-Proxy **Pufferung abschalten** |
| Konfiguration | `.env` (Vorlage: `.env.example`), nicht im Repo |
| Hintergrundjobs | Kalender-Abos werden im Prozess alle 30 Min neu geladen – kein Cron nötig |
| Ausgehender Traffic | HTTPS zu abonnierten Kalendern (z. B. `dhbw.app`, iCloud, Google) und zu Instagram beim Rezept-Import |

## Voraussetzungen

```bash
# Docker Engine + Compose-Plugin (offizielle Repos), git, curl
sudo apt-get update && sudo apt-get install -y git curl ca-certificates
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"   # danach neu einloggen
docker compose version            # muss v2.x zeigen
```

## Erstinstallation

```bash
sudo mkdir -p /opt/life-dashboard && sudo chown "$USER": /opt/life-dashboard
git clone https://github.com/robindanzer33/Life-Dashboard.git /opt/life-dashboard
cd /opt/life-dashboard
cp .env.example .env
# .env bearbeiten:
#   APP_PASSWORD=<starkes Passwort>   (Pflicht, sobald aus dem Internet erreichbar)
#   BIND_ADDR=127.0.0.1               (mit Reverse-Proxy auf demselben Host)
#   TZ=Europe/Berlin
./scripts/deploy.sh
```

`deploy.sh` baut das Image, startet den Container und wartet, bis `/api/health` antwortet. Beim ersten Start legt der Server die Datenbank an, mit den Profilen **Robin** und **Jana**, zwei Start-Listen und je einem zufälligen Sync-Schlüssel für Apple Erinnerungen.

Das Repo ist privat: Zum Klonen braucht der Server einen Zugang, z. B. einen **Deploy-Key** (GitHub → Repo → Settings → Deploy keys, nur Lesen) und `git clone git@github.com:robindanzer33/Life-Dashboard.git`.

## Von außen erreichbar machen

Die iPhones (Kurzbefehle für Apple Erinnerungen) und die Browser unterwegs brauchen eine erreichbare **HTTPS**-Adresse. Basic Auth und Sync-Schlüssel dürfen nur verschlüsselt übertragen werden.

**Variante A – Domain + Reverse-Proxy (empfohlen):**
- DNS-A-Record → IP der VM, Ports 80/443 in Firewall öffnen (`sudo ufw allow 80,443/tcp`)
- Caddy: siehe [`deploy/Caddyfile.example`](deploy/Caddyfile.example) (automatisches Let's Encrypt, `flush_interval -1` für SSE)
- Nginx: siehe [`deploy/nginx.conf.example`](deploy/nginx.conf.example) (+ `certbot --nginx`)
- `.env`: `BIND_ADDR=127.0.0.1`, `APP_PASSWORD` gesetzt

**Variante B – nur über Tailscale:**
- Tailscale auf VM und iPhones/Macs, `BIND_ADDR=<Tailscale-IP der VM>` oder `0.0.0.0` mit Firewall-Regel nur für `tailscale0`
- HTTPS über `tailscale serve --bg --https=443 http://127.0.0.1:8787` (dann wieder `BIND_ADDR=127.0.0.1`)

Port 8787 **nie** ungeschützt ins Internet freigeben.

## Update

```bash
cd /opt/life-dashboard
./scripts/deploy.sh        # Backup → git pull --ff-only → Build → Neustart → Health-Check
```

Datenbank-Migrationen laufen beim Start automatisch (`server/db.js`, nur additive `ALTER TABLE … ADD COLUMN`).

## Backup & Wiederherstellung

```bash
./scripts/backup.sh                                   # → backups/life-<zeit>.tar.gz (konsistent per VACUUM INTO)
KEEP=14 BACKUP_DIR=/mnt/backup ./scripts/backup.sh    # anderes Ziel / Aufbewahrung
./scripts/restore.sh backups/life-20261201-031500.tar.gz
```

Täglich per Cron (als Benutzer mit Docker-Rechten):

```cron
15 3 * * * cd /opt/life-dashboard && ./scripts/backup.sh >> backups/backup.log 2>&1
```

Backups zusätzlich vom Server wegkopieren (z. B. rclone/restic). Die Datei enthält alle persönlichen Daten.

## Betrieb & Fehlersuche

```bash
docker compose ps                         # Status inkl. (healthy)
docker compose logs -f --tail 100         # Logs
curl -s http://127.0.0.1:8787/api/health  # Health-Check
docker compose restart                    # Neustart
```

| Symptom | Ursache / Lösung |
| --- | --- |
| Live-Updates kommen verzögert/gar nicht | Reverse-Proxy puffert `/api/live` → Pufferung aus (siehe Beispiele) |
| Kalender-Termine eine Stunde verschoben | `TZ` in `.env` falsch → `Europe/Berlin` setzen, `docker compose up -d` |
| Kurzbefehl bekommt 401 | Falscher Sync-Schlüssel → in der App unter Einstellungen → Apple Erinnerungen kopieren |
| Kurzbefehl bekommt 409 | Liste wird bereits von einem anderen iPhone synchronisiert → in den Listen-Einstellungen zurücksetzen |
| Browser fragt ständig nach Passwort | `APP_PASSWORD` gesetzt, Benutzername beliebig; Seite nur über HTTPS öffnen |
| Container `unhealthy` | `docker compose logs` prüfen; Schreibrechte auf `DATA_PATH` prüfen |

## Was ein Agent NICHT tun soll

- `DATA_PATH` (`./data`) oder `backups/` löschen, überschreiben oder `docker compose down -v` ausführen
- `.env` committen oder `APP_PASSWORD` / Sync-Schlüssel in Logs, Tickets oder Chats schreiben
- Port 8787 ohne HTTPS und Passwort öffentlich freigeben
- `git push` vom Server aus oder `git reset --hard` ohne vorheriges Backup
