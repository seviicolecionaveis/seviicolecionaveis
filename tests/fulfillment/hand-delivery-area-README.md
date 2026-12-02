# Regional hand-delivery fee validation

Run from the project root:

```sh
nix shell nixpkgs#postgresql_16 nixpkgs#su -c bash tests/fulfillment/run-hand-delivery-area.sh
```

The runner creates and removes a fresh PostgreSQL cluster under `/tmp`, uses only its explicit local socket, and never connects to the store database or calls a payment provider. It loads the original function definitions as test fixtures and applies the exact regional-fee migration.

Existing Pix scenarios cover owner/admin authorization, revoked and banned accounts, direct-write denial, provider identity/reference/amount/currency, repeated clicks, settlement idempotency and complete order preservation. Additional scenarios assert Aracaju at 1500 cents; Barra and Marcos Freire 1/2 at 2500 cents; excluded neighborhoods/states; R$25 preparation and confirmation; rejection of R$15 on a R$25 payment; and no order mutations during payment preparation/confirmation.

Browser checks used an authenticated administrator, changed only unsaved form inputs (Barra and Marcos Freire II R$25; Aracaju R$15), confirmed the read-only fee RPC in the connected database, and inspected desktop and 390px mobile. No order, payment, stock or notification was created. Customer request page was opened, but no real customer request/payment was submitted.

Two pre-existing unit-test expectations remain outside this change: tracked shipping editability and the old `America/Maceio` Calendar timezone. Focused new fee tests and applicable existing tests pass; a broad run of those two files is not entirely green.
