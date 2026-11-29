#!/usr/bin/env bash
# Konsistentes Backup von Datenbank + Bildern, auch während der Container läuft.
#   ./scripts/backup.sh              → backups/life-YYYYmmdd-HHMMSS.tar.gz
#   BACKUP_DIR=/mnt/backup ./scripts/backup.sh
#   KEEP=14 ./scripts/backup.sh      → nur die neuesten 14 Backups behalten (Standard 30)
# Für tägliche Backups per cron:
#   15 3 * * * cd /opt/life-dashboard && ./scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] && { set -a; source .env; set +a; }

DATA_PATH="${DATA_PATH:-./data}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${KEEP:-30}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
[[ -f "$DATA_PATH/life.db" ]] || { echo "Keine Datenbank unter $DATA_PATH/life.db – nichts zu sichern."; exit 0; }

TMP="$DATA_PATH/.backup-$STAMP.db"
SNAP_SQL="VACUUM INTO '/data/.backup-$STAMP.db'"
if docker compose ps --status running --services 2>/dev/null | grep -q '^life-dashboard$'; then
  # Im laufenden Container: SQLite erzeugt eine konsistente Kopie (VACUUM INTO)
  docker compose exec -T life-dashboard node -e "new (require('node:sqlite').DatabaseSync)('/data/life.db').exec(\"$SNAP_SQL\")"
else
  docker run --rm -v "$(cd "$DATA_PATH" && pwd)":/data node:24-alpine \
    node -e "new (require('node:sqlite').DatabaseSync)('/data/life.db').exec(\"$SNAP_SQL\")"
fi

tar -czf "$BACKUP_DIR/life-$STAMP.tar.gz" -C "$DATA_PATH" ".backup-$STAMP.db" uploads 2>/dev/null \
  || tar -czf "$BACKUP_DIR/life-$STAMP.tar.gz" -C "$DATA_PATH" ".backup-$STAMP.db"
rm -f "$TMP"
echo "Backup: $BACKUP_DIR/life-$STAMP.tar.gz"

# Alte Backups aufräumen
ls -1t "$BACKUP_DIR"/life-*.tar.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f
