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

P = '00000000-0000-0000-0000-0000000000'
ok(f'''DROP TABLE IF EXISTS order_items;
CREATE TABLE panels(id uuid PRIMARY KEY, stock integer NOT NULL);
CREATE TABLE sealed_products(id uuid PRIMARY KEY, stock integer NOT NULL);
CREATE TABLE videogames(id uuid PRIMARY KEY, stock integer NOT NULL);
CREATE TABLE order_items(order_id uuid, card_id text, card_name text, finish text, quantity integer);
INSERT INTO panels VALUES ('{P}d1', 1);
INSERT INTO sealed_products VALUES ('{P}d1', 1);
INSERT INTO videogames VALUES ('{P}d1', 1);''')
ok(Path(__file__).with_name('product-migration.sql').read_text())

def reserve(order):
    return sql(f"SET ROLE service_role; SELECT product_reserve_order('{P}a{order}', '{P}b{order}', now()+interval '1 hour');")

for kind, table in (('sealed', 'sealed_products'), ('panel', 'panels'), ('videogame', 'videogames')):
    ok(f'''DELETE FROM order_items; DELETE FROM product_stock_reservations;
    INSERT INTO order_items VALUES ('{P}a1','{kind}:{P}d1','Produto','Normal',1), ('{P}a2','{kind}:{P}d1','Produto','Normal',1);''')
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(reserve, [1, 2]))
    assert sum(r.returncode == 0 for r in outcomes) == 1, outcomes
    assert any('Estoque insuficiente para Produto' in r.stderr for r in outcomes)
    assert ok("SELECT count(*)||','||sum(quantity) FROM product_stock_reservations") == '1,1'
    assert ok(f'SELECT stock FROM {table}') == '1'  # reservation never decrements early
    print(f'PASS: only one customer can reserve the last {kind}; stock remains 1')
    winner = 1 if outcomes[0].returncode == 0 else 2
    assert reserve(winner).returncode == 0
    assert ok('SELECT count(*) FROM product_stock_reservations') == '1'
    print(f'PASS: retry does not duplicate the {kind} reservation')

# The same uuid in another product type is a different product.
ok(f'''DELETE FROM order_items; DELETE FROM product_stock_reservations;
INSERT INTO order_items VALUES ('{P}a1','sealed:{P}d1','Box','Normal',1), ('{P}a2','panel:{P}d1','Painel','Normal',1);''')
assert reserve(1).returncode == 0 and reserve(2).returncode == 0
print('PASS: product types do not block each other')

ok(f"DELETE FROM product_stock_reservations; UPDATE product_stock_reservations SET quantity = 1; INSERT INTO product_stock_reservations(order_id,user_id,product_kind,product_id,quantity,expires_at) VALUES ('{P}a9','{P}b9','sealed','{P}d1',1, now()-interval '1 minute');")
assert reserve(1).returncode == 0
print('PASS: an expired reservation frees the unit')

ok(f"DELETE FROM product_stock_reservations; UPDATE sealed_products SET stock = 0;")
assert reserve(1).returncode != 0
assert ok('SELECT count(*) FROM product_stock_reservations') == '0'
print('PASS: sold-out product refuses before payment')

ok(f"UPDATE sealed_products SET stock = 1; INSERT INTO order_items VALUES ('{P}a1','sealed:{P}d1','Box','Normal',1);")
assert reserve(1).returncode != 0
print('PASS: duplicated request lines share the same stock')

ok(f"DELETE FROM order_items; INSERT INTO order_items VALUES ('{P}a1','sealed:{P}d7','Sumiu','Normal',1);")
assert reserve(1).returncode != 0
print('PASS: a removed product refuses')

assert sql("SET ROLE authenticated; SELECT product_reserve_order(gen_random_uuid(), gen_random_uuid(), now());").returncode != 0
assert sql("SET ROLE anon; SELECT product_reserve_order(gen_random_uuid(), gen_random_uuid(), now());").returncode != 0
assert sql("SET ROLE authenticated; SELECT count(*) FROM product_stock_reservations;").returncode != 0
print('PASS: only the server can call the function or read reservations')
