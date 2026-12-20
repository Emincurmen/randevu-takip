#!/bin/sh
set -e

PRISMA_CLI="./node_modules/prisma/build/index.js"

if [ -d "./prisma/migrations" ] && [ -n "$(ls -A ./prisma/migrations 2>/dev/null)" ]; then
  echo "[entrypoint] Applying Prisma migrations..."
  node "$PRISMA_CLI" migrate deploy
else
  echo "[entrypoint] No prisma/migrations directory found; syncing schema with db push..."
  node "$PRISMA_CLI" db push --skip-generate
fi

echo "[entrypoint] Running idempotent seed..."
node prisma/seed.mjs

echo "[entrypoint] Starting Next.js standalone server..."
exec node server.js
