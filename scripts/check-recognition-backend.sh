#!/usr/bin/env bash
set -euo pipefail

HEALTH_URL="${1:-http://127.0.0.1:8000/health}"

echo "Checking $HEALTH_URL"
curl --fail --silent --show-error "$HEALTH_URL"
echo
