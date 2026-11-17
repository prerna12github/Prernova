#!/usr/bin/env bash
set -euo pipefail

echo "Stopping Prernova container..."
docker stop prernova 2>/dev/null || true
docker rm prernova 2>/dev/null || true
echo "Prernova container stopped and removed."
