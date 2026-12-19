#!/bin/sh
set -e

# Ensure private PDPA upload directory is writable by non-root nextjs user
mkdir -p "${UPLOAD_DIR:-/app/data/uploads}"
chown -R nextjs:nodejs "${UPLOAD_DIR:-/app/data/uploads}"

echo "[entrypoint] Ensuring database schema is up to date..."
su-exec nextjs prisma db push --skip-generate

echo "[entrypoint] Starting Vehicle Access Log System on port ${PORT:-3000}..."
exec su-exec nextjs node server.js
