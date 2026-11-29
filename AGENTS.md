# AGENTS.md

Hinweise für KI-Agenten, die mit diesem Repository arbeiten.

## Projekt

Life-Dashboard: selbst gehostete Web-App für zwei Personen (Robin und Jana). Sie enthält Kalender, Essensplan, Rezepte, Einkauf/Vorrat, To-Dos mit Apple-Erinnerungen-Sync und Freunde.
- `server/`: Node.js 24 + Express, Datenbank `node:sqlite` (keine nativen Module)
- `client/`: React 19 + Vite, wird nach `dist/` gebaut und vom Server ausgeliefert
- Zustand ausschließlich in `DATA_DIR` (SQLite `life.db` + `uploads/`)

## Deployment / Servermanagement

**Maßgeblich ist [DEPLOY.md](DEPLOY.md).** Kurzfassung:

1. Docker + Compose v2, git, curl installieren
2. Repo nach `/opt/life-dashboard` klonen, `cp .env.example .env`, `APP_PASSWORD` und `BIND_ADDR` setzen
3. `./scripts/deploy.sh` (idempotent, für Erstinstallation und Updates)
4. HTTPS per Reverse-Proxy (`deploy/Caddyfile.example` oder `deploy/nginx.conf.example`) oder Tailscale
5. Backup-Cron aus DEPLOY.md einrichten
6. Erfolgskriterium: `curl -s http://127.0.0.1:8787/api/health` → `"ok":true`, `docker compose ps` → `healthy`

## Regeln

- Daten in `./data` und `./backups` niemals löschen; vor jedem Update `./scripts/backup.sh`
- `.env`, Passwörter und Sync-Schlüssel niemals committen oder ausgeben
- `/api/live` (Server-Sent Events) im Proxy nicht puffern
- Keine Änderungen am Code auf dem Server, sondern im Repo, dann `deploy.sh`

## Entwicklung (lokal)

```bash
npm install
npm run dev      # Vite :5173 + API :8787
npm run build    # Frontend nach dist/
npm start        # Produktion auf :8787
```
