#!/usr/bin/env bash
# Disposable PostgreSQL only. Explicit local socket/port; never uses store credentials.
set -euo pipefail
export LANG=C LC_ALL=C
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE
ROOT=$(pwd)
TMP=$(mktemp -d /tmp/hand-delivery-tests.XXXXXX)
PORT=55443
PG_BIN=$(dirname "$(command -v initdb)")
chmod 755 "$TMP"
mkdir "$TMP/data"
OWNER=$(id -un)
if [ "$(id -u)" = 0 ]; then OWNER=nobody; chown "$OWNER" "$TMP/data"; fi
as_owner() { if [ "$(id -u)" = 0 ]; then su -s /bin/bash "$OWNER" -c "$*"; else bash -c "$*"; fi; }
cleanup() { as_owner "'$PG_BIN/pg_ctl' -D '$TMP/data' -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT
as_owner "LANG=C LC_ALL=C '$PG_BIN/initdb' -D '$TMP/data' -U postgres --auth=trust" >/dev/null
chown "$OWNER" "$TMP"
as_owner "'$PG_BIN/pg_ctl' -D '$TMP/data' -o '-p $PORT -k $TMP -h 127.0.0.1' -l '$TMP/pg.log' -w start" >/dev/null
P=(psql -X -q -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1)
# Reuse the existing service-order test schema rather than defining a parallel model.
python3 - "$ROOT" "$TMP/service.sql" <<'PY'
from pathlib import Path
import sys
s=(Path(sys.argv[1])/'tests/fulfillment/bootstrap.sql').read_text()
Path(sys.argv[2]).write_text(s[s.index('CREATE TABLE service_orders('):s.index('CREATE TABLE card_stack_items(')])
PY
"${P[@]}" -f tests/fulfillment/hub-pix-bootstrap.sql
"${P[@]}" -f "$TMP/service.sql"
"${P[@]}" -f drizzle/migrations/0052_hub_auxiliary_structure.sql
"${P[@]}" -f tests/fulfillment/hub-pix-structure.sql
"${P[@]}" -f tests/fulfillment/hand-delivery-original-functions.sql
"${P[@]}" -f tests/fulfillment/hand-delivery-area-migration.sql
"${P[@]}" -f tests/fulfillment/hub-pix-scenarios.sql
"${P[@]}" -f tests/fulfillment/hand-delivery-area-scenarios.sql
