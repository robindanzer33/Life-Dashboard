#!/usr/bin/env bash
# Backup wiederherstellen. Stoppt den Container, ersetzt Datenbank + Bilder, startet neu.
#   ./scripts/restore.sh backups/life-20261201-031500.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] && { set -a; source .env; set +a; }
ARCHIVE="${1:?Pfad zum Backup-Archiv angeben}"
DATA_PATH="${DATA_PATH:-./data}"
[[ -f "$ARCHIVE" ]] || { echo "Archiv nicht gefunden: $ARCHIVE"; exit 1; }

TMP="$(mktemp -d)"
tar -xzf "$ARCHIVE" -C "$TMP"
DB="$(ls "$TMP"/.backup-*.db | head -1)"
[[ -f "$DB" ]] || { echo "Keine Datenbank im Archiv."; exit 1; }

docker compose stop life-dashboard || true
mkdir -p "$DATA_PATH"
# Aktuellen Stand zur Sicherheit beiseitelegen
[[ -f "$DATA_PATH/life.db" ]] && mv "$DATA_PATH/life.db" "$DATA_PATH/life.db.before-restore-$(date +%s)"
rm -f "$DATA_PATH/life.db-wal" "$DATA_PATH/life.db-shm"
cp "$DB" "$DATA_PATH/life.db"
[[ -d "$TMP/uploads" ]] && { mkdir -p "$DATA_PATH/uploads"; cp -r "$TMP/uploads/." "$DATA_PATH/uploads/"; }
rm -rf "$TMP"
docker compose up -d
echo "Wiederhergestellt aus $ARCHIVE"
