#!/bin/sh
set -e

PRISMA_CLI="/opt/prisma-cli/node_modules/prisma/build/index.js"
SCHEMA_PATH="./prisma/schema.prisma"

if [ -z "$DATABASE_URL" ]; then
  echo "[entrypoint] ERROR: DATABASE_URL is not set. Please configure DATABASE_URL in Coolify Environment Variables." >&2
  exit 1
fi

run_db_sync() {
  if [ -d "./prisma/migrations" ] && [ -n "$(ls -A ./prisma/migrations 2>/dev/null)" ]; then
    echo "[entrypoint] Applying Prisma migrations..."
    node "$PRISMA_CLI" migrate deploy --schema="$SCHEMA_PATH"
  else
    echo "[entrypoint] No prisma/migrations directory found; syncing schema with db push..."
    node "$PRISMA_CLI" db push --skip-generate --schema="$SCHEMA_PATH"
  fi
}

MAX_ATTEMPTS=10
ATTEMPT=1
until run_db_sync; do
  if [ "$ATTEMPT" -ge "$MAX_ATTEMPTS" ]; then
    echo "[entrypoint] ERROR: Database migration failed after ${MAX_ATTEMPTS} attempts." >&2
    exit 1
  fi
  echo "[entrypoint] Migration attempt ${ATTEMPT}/${MAX_ATTEMPTS} failed; retrying in 2s..." >&2
  ATTEMPT=$((ATTEMPT + 1))
  sleep 2
done

echo "[entrypoint] Running idempotent seed..."
node prisma/seed.mjs

echo "[entrypoint] Starting Next.js standalone server..."
exec node server.js
