#!/usr/bin/env bash
# Erstinstallation UND Update des Life-Dashboards auf einem Linux-Host mit Docker.
# Idempotent: kann beliebig oft ausgeführt werden.
#   ./scripts/deploy.sh            → Backup (falls Daten da), git pull, Build, Neustart, Health-Check
#   ./scripts/deploy.sh --no-pull  → ohne git pull (z. B. lokal geänderter Stand)
set -euo pipefail
cd "$(dirname "$0")/.."

log() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mFEHLER: %s\033[0m\n' "$*" >&2; exit 1; }

command -v docker >/dev/null || die "Docker ist nicht installiert."
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 (docker compose) fehlt."
command -v curl >/dev/null || die "curl fehlt (apt install curl)."

if [[ ! -f .env ]]; then
  log ".env fehlt – lege sie aus .env.example an"
  cp .env.example .env
  echo "Bitte .env prüfen (v. a. APP_PASSWORD, BIND_ADDR) und das Skript erneut starten."
  exit 1
fi

set -a; source .env; set +a
DATA_PATH="${DATA_PATH:-./data}"
HOST_PORT="${HOST_PORT:-8787}"
mkdir -p "$DATA_PATH"

if [[ -f "$DATA_PATH/life.db" ]]; then
  log "Backup vor dem Update"
  ./scripts/backup.sh
fi

if [[ "${1:-}" != "--no-pull" ]]; then
  log "Neuesten Stand holen"
  git pull --ff-only
fi

log "Image bauen und Container (neu) starten"
docker compose up -d --build --remove-orphans

log "Warte auf Health-Check"
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${HOST_PORT}/api/health" >/dev/null 2>&1; then
    curl -fsS "http://127.0.0.1:${HOST_PORT}/api/health"; echo
    log "Life-Dashboard läuft auf Port ${HOST_PORT}"
    docker image prune -f >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 2
done
docker compose logs --tail 80 life-dashboard || true
die "Health-Check nach 60 s nicht erfolgreich – siehe Logs oben."
