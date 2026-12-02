"""Concurrency checks for the disposable instance only; no external connections."""
import concurrent.futures
import subprocess
import time

PSQL = ['psql', '-X', '-h', '/tmp/hub-pix-pg', '-p', '55439', '-U', 'nobody', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1']
GROUP = '30000000-0000-0000-0000-000000000002'
OWNER = '20000000-0000-0000-0000-000000000002'
ADMIN = '20000000-0000-0000-0000-000000000003'


def sql(query, success=True):
    result = subprocess.run(PSQL + ['-c', query], capture_output=True, text=True)
    if success and result.returncode != 0:
        raise AssertionError(result.stderr)
    return result


def prepare(actor=OWNER):
    return sql(f"SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','{actor}',false); SELECT hub_prepare_group_pix('{GROUP}')->>'id';")


with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(lambda _: prepare(), range(2)))
assert results[0].stdout.splitlines()[-1] == results[1].stdout.splitlines()[-1], 'Concurrent clicks generated separate attempts'

# Role removal while another transaction owns the customer lock.
sql(f"INSERT INTO user_roles VALUES('{ADMIN}','admin');")
lock_query = f"BEGIN; SELECT pg_advisory_xact_lock(hashtextextended('{OWNER}',6913)); SELECT pg_sleep(1); DELETE FROM user_roles WHERE user_id='{ADMIN}'; COMMIT;"
locker = subprocess.Popen(PSQL + ['-c', lock_query], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
for _ in range(50):
    if sql("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND granted;").stdout.strip() != '0':
        break
    time.sleep(0.02)
else:
    raise AssertionError('Test lock was not acquired')
stale = sql(f"SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','{ADMIN}',false); SELECT hub_prepare_group_pix('{GROUP}');", success=False)
assert stale.returncode != 0 and 'acesso revogado' in stale.stderr, stale.stderr
assert locker.wait() == 0

# A banned admin with a previously valid context must also fail after waiting.
sql(f"INSERT INTO user_roles VALUES('{ADMIN}','admin');")
locker = subprocess.Popen(PSQL + ['-c', f"BEGIN; SELECT pg_advisory_xact_lock(hashtextextended('{OWNER}',6913)); SELECT pg_sleep(1); UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id='{ADMIN}'; COMMIT;"], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
for _ in range(50):
    if sql("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND granted;").stdout.strip() != '0':
        break
    time.sleep(0.02)
else:
    raise AssertionError('Test lock was not acquired')
stale = sql(f"SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','{ADMIN}',false); SELECT hub_prepare_group_pix('{GROUP}');", success=False)
assert stale.returncode != 0 and 'acesso revogado' in stale.stderr, stale.stderr
assert locker.wait() == 0

confirm_query = f"SET ROLE service_role; SELECT hub_confirm_group_pix(id,'22222',reference,15,'BRL','pix','approved',now())->>'duplicate' FROM hub_fee_payments WHERE group_id='{GROUP}';"
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(lambda _: sql(confirm_query), range(2)))
assert sorted(result.stdout.splitlines()[-1] for result in results) == ['false', 'true'], 'Concurrent settlement did not apply exactly once'
sql("SELECT test_assert((SELECT count(*)=2 FROM hub_group_audit WHERE action='pix_paid'),'One settlement per group'); SELECT test_assert(NOT EXISTS((TABLE orders EXCEPT TABLE test_orders_before) UNION ALL (TABLE test_orders_before EXCEPT TABLE orders)),'Orders preserved under concurrency');")
print('Concurrent clicks, live role revocation, live ban and exactly-once settlement passed; orders unchanged.')