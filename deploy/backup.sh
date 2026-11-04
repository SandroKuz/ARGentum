#!/usr/bin/env bash
# ================================================================
#  ARdesign — ежедневный бэкап БД + загруженных 3D-моделей.
#
#  Почему так: в 2026 сервер был остановлен, и все загруженные продавцами
#  GLB (public/models/uploads) пропали — старый бэкап копировал ТОЛЬКО
#  SQLite и клал его на ТОТ ЖЕ сервер. Теперь:
#    1. SQLite — онлайн-снимок через `.backup` (безопасно при работающем WAL)
#    2. uploads/ — tar.gz (модели + фото товаров)
#    3. ротация 14 дней
#    4. копия ВНЕ сервера, если задан BACKUP_RCLONE_REMOTE (rclone)
#
#  Ставится через setup-hoster-by.sh в cron 03:00. Ручной запуск:
#    sudo bash /var/www/ardesign/deploy/backup.sh
#  Забрать бэкапы к себе на компьютер (из РБ, без третьих сервисов):
#    scp -r root@<IP>:/var/backups/ardesign ./ardesign-backups
#  Восстановление — см. DEPLOY.md § «Восстановление из бэкапа».
# ================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/ardesign}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/ardesign}"
KEEP_DAYS="${KEEP_DAYS:-14}"
DB_FILE="${DATABASE_URL:-$APP_DIR/database.db}"
UPLOADS_DIR="$APP_DIR/public/models/uploads"
DATE="$(date +%Y%m%d_%H%M)"
LOG=/var/log/ardesign-backup.log

log() { echo "[$DATE] $*" | tee -a "$LOG"; }

mkdir -p "$BACKUP_DIR"

# 1. БД — онлайн-снимок. sqlite3 CLI, а если его нет — better-sqlite3 из
#    самого приложения (он есть везде, где работает сервер). Сбой БД НЕ должен
#    помешать бэкапу моделей (шаг 2), поэтому без `set -e` на этом блоке.
DB_OUT="$BACKUP_DIR/db_$DATE.sqlite"
if [ -f "$DB_FILE" ]; then
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 "$DB_FILE" ".backup '$DB_OUT'" || true
  else
    (cd "$APP_DIR" && node -e "require('better-sqlite3')(process.argv[1]).backup(process.argv[2]).then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)})" "$DB_FILE" "$DB_OUT") || true
  fi
  if [ -s "$DB_OUT" ]; then
    gzip -f "$DB_OUT"
    log "db ok ($(du -h "$DB_OUT.gz" | cut -f1))"
  else
    log "⚠ db FAILED: $DB_FILE"
  fi
else
  log "⚠ БД не найдена: $DB_FILE"
fi

# 2. Загруженные модели и фото
if [ -d "$UPLOADS_DIR" ]; then
  tar -czf "$BACKUP_DIR/uploads_$DATE.tar.gz" -C "$APP_DIR/public/models" uploads
  log "uploads ok ($(find "$UPLOADS_DIR" -type f | wc -l) файлов, $(du -h "$BACKUP_DIR/uploads_$DATE.tar.gz" | cut -f1))"
else
  log "⚠ нет каталога uploads: $UPLOADS_DIR"
fi

# 3. Ротация
find "$BACKUP_DIR" -name "db_*.sqlite.gz"   -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -name "uploads_*.tar.gz" -mtime +"$KEEP_DAYS" -delete

# 4. Копия вне сервера (опционально). Пример: BACKUP_RCLONE_REMOTE=by-s3:ardesign-backups
#    Внимание (99-З): в БД персональные данные покупателей — для внешнего
#    хранилища выбирайте площадку в РБ или оформите трансграничную передачу.
if [ -n "${BACKUP_RCLONE_REMOTE:-}" ] && command -v rclone >/dev/null 2>&1; then
  rclone copy "$BACKUP_DIR" "$BACKUP_RCLONE_REMOTE" --max-age 25h \
    && log "offsite ok → $BACKUP_RCLONE_REMOTE" \
    || log "⚠ offsite FAILED → $BACKUP_RCLONE_REMOTE"
fi
