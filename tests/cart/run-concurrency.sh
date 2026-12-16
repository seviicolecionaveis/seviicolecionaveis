#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d /tmp/sevii-cart-XXXXXX)
cp "$root/tests/cart/concurrency.py" "$tmp/check.py"
cp "$root/drizzle/migrations/0068_card_reserve_order_atomic.sql" "$tmp/migration.sql"
cp "$root/tests/cart/product-concurrency.py" "$tmp/product-check.py"
cp "${PRODUCT_MIGRATION:-$(ls "$root"/drizzle/migrations/*_product_reserve_order_atomic.sql)}" "$tmp/product-migration.sql"
bin=$(dirname "$(nix shell nixpkgs#postgresql -c which initdb)")
cat > "$tmp/run.sh" <<'RUN'
set -euo pipefail
export PGHOST="$1" PGDATA="$1/data" PGPORT=54398 PGUSER=postgres PGDATABASE=postgres
unset PGPASSWORD PGSSLMODE
initdb -U postgres -A trust >/dev/null
pg_ctl -o "-k $PGHOST -p $PGPORT -c listen_addresses=''" -w start >/dev/null
trap 'pg_ctl -m immediate stop >/dev/null' EXIT
python3 "$PGHOST/check.py"
python3 "$PGHOST/product-check.py"
RUN
if [ "$(id -u)" = 0 ]; then
  chown -R 65534:65534 "$tmp"
  setpriv --reuid=65534 --regid=65534 --clear-groups env HOME="$tmp" PATH="$bin:$PATH" bash "$tmp/run.sh" "$tmp"
else
  PATH="$bin:$PATH" bash "$tmp/run.sh" "$tmp"
fi
rm -rf "$tmp"
