# Export Desk · Stripe fulfillment ledger

**AI application repair　/　07**　 ·　 Node.js · SQLite · Stripe SDK

[Open browser simulation](https://ethanchen7vm.github.io/stripe-fulfillment-ledger/) · [Verification](#verification)

## Grant export credits once per paid order

A repeated payment notification can arrive under the original event ID or a different one. An interrupted database write can also leave a payment recorded without a credit entry. This example uses a $12 sample purchase of 100 report credits.

The public page simulates the failure and recovery in your browser with sample data. The local build runs a Node service with SQLite. Use the mode label at the top of the page to distinguish them.

## Try it

1. In a fresh session, choose **Create order** and **Simulate write failure**. The balance should remain **0**.
2. Choose **Simulate payment**, **Replay event**, then **New event ID**. There should be two distinct event IDs and only **100** credits.
3. Use **Export report** to spend one credit. Replay the payment. The first user stays at **99** and the second user stays at **0**.

| The interrupted transaction leaves a zero balance | Two event IDs correspond to one grant |
| --- | --- |
| ![The interrupted transaction leaves a zero balance](evidence/before.png) | ![Two event IDs correspond to one grant](evidence/after.png) |

[Full preview](evidence/overview.png) · [Mobile capture](evidence/mobile.png)

## How it works

[service.mjs](service.mjs) signs a fixture payload with the Stripe SDK test helper and verifies that same payload with `constructEvent`. The handler checks the event type, paid status, amount, currency and ownership before writing.

The events table uses an event ID. The positive ledger entry uses the order ID, so a distinct delivery for the same order cannot add a second grant. A SQLite transaction covers the event, paid flag and grant. The injected failure occurs after those writes but before commit. A spend creates a separate negative entry. The balance derives from the ledger.

## Verification

Use Node.js 24 with npm. The tests use an installed Chrome or Chromium browser, or an executable selected by `CHROME_PATH`. With no suitable system browser, run `npx playwright-core install chromium` after installing dependencies. The lockfile pins the dependency tree.

```sh
git clone https://github.com/ethanchen7vm/stripe-fulfillment-ledger.git
cd stripe-fulfillment-ledger
npm ci
npm run build
npm test
npm start
```

Open [the local demo](http://127.0.0.1:7107/) after starting the server. Stop it with Ctrl+C. The test suite launches a separate temporary server automatically.

The [browser test](test.mjs) records **10 named checks** in [the local run](evidence/checks.json) with Chromium 159.0.8154.113 on Windows and Node.js v24.22.3. The page-width check covers 320, 360, 390, 430, 768, 1024 and 1440 CSS pixels. See the log for the exact states checked at each size.

- `node test.mjs --capture` refreshes the local browser evidence after a build.
- `node test.mjs --online` exercises the hosted simulation only in a fresh browser context.

### Local service

Start from the URL printed by `npm start`. The local server listens on loopback. The default database is `sample.sqlite` in this directory. Set `DEMO_DB` to a fresh file path before starting to get a separate session. For the same browser-only mode as the public demo, append `?preview=1`. Use synthetic data in both modes.

- [Browser model](web/preview.js) and [client](web/app.js) implement the interactive scenario.
- [Loopback server](serve.mjs) routes same-origin JSON requests to [the service](service.mjs). [Recorded service test](evidence/service.tap) includes the result from a fresh run.
- `node --test service.test.mjs` runs [the isolated database test](service.test.mjs). Check rollback of the paid flag and event row, two IDs for one order, a separate debit and isolation of the second user.
- `npm test` runs that service test and repeats the interaction against both modes. Temporary databases are separate from the interactive session.

## Scope

The static simulation models state changes only. The local process generates its own temporary signing secret. No Stripe account, live webhook, checkout session, card data or money transfer is involved. Refunds, disputes and delayed payment methods fall outside this fixture.

An independent [VerisMetric](https://verismetric.com/) engineering example with synthetic data. [Browse all twelve projects](https://github.com/ethanchen7vm).
