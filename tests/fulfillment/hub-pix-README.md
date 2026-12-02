# Group Pix storage validation

Run only against a fresh disposable PostgreSQL instance, never the shared store database.

Apply `hub-pix-bootstrap.sql`, `drizzle/migrations/0052_hub_auxiliary_structure.sql`, then `hub-pix-structure.sql`, with `psql -X -v ON_ERROR_STOP=1`. Run `hub-pix-scenarios.sql` afterward. Run `python3 tests/fulfillment/hub-pix-concurrency.py` only with that instance listening on `/tmp/hub-pix-pg`, port 55439, user `nobody`; the script never connects to a remote database.

The structure file is the exact SQL submitted to the migration tool. It extends the existing group payment store, does not create a second payment system, and never writes `orders`.

Scenarios use synthetic accounts/orders and fake Pix strings. Assertions cover R$15 per group, repeated clicks, owner isolation, admin recovery and revoked/blocked users, denial of anonymous/direct writes/provider confirmations, spoofed service claims, two customers at the same Thursday/time, provider identity/reference/amount/currency/method, late approvals, immutable audit, duplicate settlement, stale address and byte-equivalent order preservation.

Provider persistence and confirmation RPCs are granted only to the service role. Only trusted server code that has fetched the authoritative provider response may call them; no gateway call is made by this SQL. Production payment creation, webhook integration and the persistent payment page remain a subsequent implementation step.