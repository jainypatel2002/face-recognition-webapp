#!/usr/bin/env bash
set -euo pipefail

cd frontend
npm run seed:admin -- --email "${1:?email required}" --password "${2:?password required}" "${@:3}"
