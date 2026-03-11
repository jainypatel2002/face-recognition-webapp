#!/usr/bin/env bash
set -euo pipefail

cd backend
python -m scripts.create_admin --email "${1:?email required}" --password "${2:?password required}"

