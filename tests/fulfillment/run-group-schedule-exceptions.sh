#!/usr/bin/env bash
# Only disposable local PostgreSQL. Never reads store connection settings.
set -euo pipefail
export LANG=C LC_ALL=C
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE
TMP=$(mktemp -d /tmp/group-schedule-tests.XXXXXX)
PORT=55444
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
"${P[@]}" -f tests/fulfillment/bootstrap.sql
"${P[@]}" -c "CREATE ROLE anon; CREATE TABLE auth.users(id uuid PRIMARY KEY,deleted_at timestamptz,banned_until timestamptz); CREATE TABLE public.user_roles(user_id uuid,role app_role); CREATE OR REPLACE FUNCTION public.has_role(uuid,app_role) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS \$\$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=\$1 AND role=\$2) \$\$; GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;"
"${P[@]}" -f drizzle/migrations/0044_fulfillment_groups.sql
"${P[@]}" -f drizzle/migrations/0052_hub_auxiliary_structure.sql
"${P[@]}" -f tests/fulfillment/hub-pix-structure.sql
"${P[@]}" -f tests/fulfillment/hand-delivery-original-functions.sql
"${P[@]}" -f tests/fulfillment/hand-delivery-area-migration.sql
"${P[@]}" -f drizzle/migrations/0054_schedule_exceptions.sql
"${P[@]}" -f tests/fulfillment/group-schedule-exceptions-migration.sql
"${P[@]}" -f tests/fulfillment/group-schedule-exceptions-scenarios.sql