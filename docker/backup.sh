#!/bin/sh
# Copia de seguridad diaria de la base (incluye logos e imágenes, RF-SEG-05).
# Conserva los últimos BACKUP_KEEP_DAYS días.
set -u
KEEP="${BACKUP_KEEP_DAYS:-14}"
while true; do
  f="/backups/kodra-$(date +%Y%m%d-%H%M).dump"
  if pg_dump -h db -U kodra -d kodra -Fc -f "$f"; then
    echo "[backup] ok $f"
  else
    echo "[backup] ERROR al generar $f"
  fi
  find /backups -name 'kodra-*.dump' -mtime "+$KEEP" -exec rm -f {} \;
  sleep 86400
done
