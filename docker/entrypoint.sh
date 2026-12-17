#!/bin/sh
# Aplica migraciones pendientes y el seed idempotente antes de iniciar (RF-GEN-06).
set -e
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[kodra] Aplicando migraciones..."
  node_modules/.bin/prisma migrate deploy
  echo "[kodra] Datos base (idempotente)..."
  node dist/seed.js
fi
exec "$@"
