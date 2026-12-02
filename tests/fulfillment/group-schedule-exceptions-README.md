# Administrative group schedule exceptions

Run only against disposable PostgreSQL:

```sh
nix shell nixpkgs#postgresql_16 nixpkgs#su -c bash tests/fulfillment/run-group-schedule-exceptions.sh
bunx vitest run src/lib/fulfillment-groups.server.test.ts src/lib/schedule-exceptions.test.ts src/lib/fulfillment-groups.test.ts src/lib/hand-delivery-metro.test.ts --maxWorkers=2
```

The runner clears connection environment variables and explicitly targets a fresh local socket. No provider, email sender, or store database is called.

Coverage: caller-JWT active admin authorization, revoked/banned admins (including idempotent retries), mandatory reason, 24-hour override, retroactive/day/time/event exceptions, ordinary customer denial and standard future scheduling, audit RLS and immutability, area/R$25 fee/same-owner/auction eligibility checks, null or true historical-bypass rejection, duplicate confirmation, and rollback when audit insertion fails. Every original order field outside the operational fulfillment overlay remains unchanged.

The browser review used an authorized admin session and the existing order #6440E21B on desktop and 390px mobile. Selecting December 3, 2026 at 19:00 required a reason and enabled review with the exception displayed. The real Confirmar alteração button was not pressed. Successful write/readback was exercised exclusively by the disposable SQL scenarios. No real orders, payments or communications were changed.

Backup: `.lovable/backups/group-schedule-confirmation-2026-12-02.sql`; its definition hash matched the database before migration. The tested function fixture includes the strict validation applied by migrations 0056 and 0057.