#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

echo "Stopping existing container if running..."
docker stop prernova 2>/dev/null || true
docker rm prernova 2>/dev/null || true

echo "Building Docker container for Prernova..."
docker build -t prernova .

echo "Starting Prernova container on port 8000..."
docker run -d --name prernova --env-file .env -p 8000:8000 prernova

echo "Prernova is running at http://localhost:8000 (Admin at http://localhost:8000/admin)"
