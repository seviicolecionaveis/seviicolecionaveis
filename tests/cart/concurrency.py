"""Disposable PostgreSQL test. Never point this test at Lovable Cloud."""
import concurrent.futures
import os
import subprocess
from pathlib import Path

assert os.environ.get('PGHOST', '').startswith('/tmp/sevii-cart-'), 'Use the disposable runner'

def sql(text):
    return subprocess.run(['psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', text], capture_output=True, text=True)

def ok(text):
    r = sql(text)
    assert r.returncode == 0, r.stderr
    return r.stdout.strip()

ok('''CREATE ROLE service_role; CREATE ROLE anon; CREATE ROLE authenticated;
CREATE TABLE cards(id uuid PRIMARY KEY, stock integer NOT NULL, event_reserved integer NOT NULL DEFAULT 0);
CREATE TABLE order_items(order_id uuid, card_id text, card_name text, finish text, quantity integer);
CREATE TABLE stock_reservations(id uuid DEFAULT gen_random_uuid(), user_id uuid, order_id uuid, card_id uuid, quantity integer, expires_at timestamptz);
INSERT INTO cards VALUES ('00000000-0000-0000-0000-0000000000c1', 1, 0);
INSERT INTO order_items VALUES
('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','Pikachu','Normal',1),
('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000c1','Pikachu','Normal',1);''')
ok(Path(__file__).with_name('migration.sql').read_text())

def reserve(order):
    return sql(f"SET ROLE service_role; SELECT card_reserve_order('00000000-0000-0000-0000-0000000000a{order}', '00000000-0000-0000-0000-0000000000b{order}', now()+interval '1 hour');")

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    outcomes = list(pool.map(reserve, [1, 2]))
assert sum(r.returncode == 0 for r in outcomes) == 1, outcomes
assert any('Estoque insuficiente' in r.stderr for r in outcomes)
assert ok('SELECT count(*)||\',\'||sum(quantity) FROM stock_reservations') == '1,1'
assert ok('SELECT stock FROM cards') == '1'  # reservation never decrements early
print('PASS: only one customer can reserve the last unit; stock remains 1')
winner = 1 if outcomes[0].returncode == 0 else 2
assert reserve(winner).returncode == 0
assert ok('SELECT count(*) FROM stock_reservations') == '1'
print('PASS: retry does not duplicate the reservation')
assert sql("SET ROLE authenticated; SELECT card_reserve_order(gen_random_uuid(), gen_random_uuid(), now());").returncode != 0
assert sql("SET ROLE anon; SELECT card_reserve_order(gen_random_uuid(), gen_random_uuid(), now());").returncode != 0
print('PASS: only the server can call the reservation function')
ok('DELETE FROM stock_reservations; UPDATE cards SET stock=0;')
assert reserve(1).returncode != 0
assert ok('SELECT count(*) FROM stock_reservations') == '0'
print('PASS: sold-out card refuses before payment')
ok('UPDATE cards SET stock=2, event_reserved=2;')
assert reserve(1).returncode != 0
print('PASS: units taken to events are not sold online')
ok("UPDATE cards SET stock=1, event_reserved=0; INSERT INTO order_items VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','Pikachu','Normal',1);")
assert reserve(1).returncode != 0
print('PASS: duplicated request lines share the same stock')
