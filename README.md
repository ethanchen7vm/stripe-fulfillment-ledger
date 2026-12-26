[![Export Desk · Stripe fulfillment ledger · 2 event IDs · 1 credit grant](docs/cover.svg)](https://ethanchen7vm.github.io/stripe-fulfillment-ledger/)

# Grant export credits once per paid order

**Export Desk**　 /　 AI application repair　 /　 07 of 12　 ·　 Node.js · SQLite · Stripe SDK

**[Open simulation](https://ethanchen7vm.github.io/stripe-fulfillment-ledger/)** · [Visual walkthrough](https://ethanchen7vm.github.io/ethanchen7vm/stripe-fulfillment-ledger/) · [شرح بالعربية](https://ethanchen7vm.github.io/ethanchen7vm/ar/stripe-fulfillment-ledger/) · [Run tests](#verification)

A repeated payment notification can arrive under the original event ID or a different one. An interrupted database write can also leave a payment recorded without a credit entry. This example uses a $12 sample purchase of 100 report credits.

The hosted demo is a **browser simulation**. Run the project locally to exercise the **Node.js and SQLite service**. Each mode has a visible label and uses synthetic data.

![Payment · 2 event IDs → Ledger · + 100 once → One export · 99 left](docs/sequence.svg)

## Try it

1. In a fresh session, choose **Create order** and **Simulate write failure**. The balance should remain **0**.
2. Choose **Simulate payment**, **Replay event**, then **New event ID**. There should be two distinct event IDs and only **100** credits.
3. Use **Export report** to spend one credit. Replay the payment. The first user stays at **99** and the second user stays at **0**.

<table>
<tr>
<td width="50%" valign="top"><a href="evidence/before.png"><img src="evidence/before.png" width="100%" alt="The failed attempt leaves the UI at zero. The local test also checks the paid flag and event count."></a><br><b>Rollback</b><br>The failed attempt leaves the UI at zero. The local test also checks the paid flag and event count.</td>
<td width="50%" valign="top"><a href="evidence/after.png"><img src="evidence/after.png" width="100%" alt="Two distinct event IDs appear on the left. The right side still shows a single 100-credit entry."></a><br><b>Duplicate event</b><br>Two distinct event IDs appear on the left. The right side still shows a single 100-credit entry.</td>
</tr>
</table>

[Compare these states in the interactive viewer](https://ethanchen7vm.github.io/ethanchen7vm/stripe-fulfillment-ledger/#frame-before) · [View all 7 screenshots](#screens)

## How it works

[service.mjs](service.mjs) signs a fixture payload with the Stripe SDK test helper and verifies that same payload with `constructEvent`. The handler checks the event type, paid status, amount, currency and ownership before writing.

The events table uses an event ID. The positive ledger entry uses the order ID, so a distinct delivery for the same order cannot add a second grant. A SQLite transaction covers the event, paid flag and grant. The injected failure occurs after those writes but before commit. A spend creates a separate negative entry. The balance derives from the ledger.

### The key decision

The event row answers “Have I seen this delivery?” The ledger row answers “Has this order funded the account?” A transaction writes them together. Retaining both keys lets the log show two different deliveries for a single credit.

```js
// A retry may receive a new event ID. The credit entry is keyed by order.
write('INSERT OR IGNORE INTO events VALUES (?,?)', event.id, item.id)
write('UPDATE orders SET paid=1 WHERE id=?', item.id)
write('INSERT OR IGNORE INTO entries VALUES (?,?,100)', item.id, who)
if (action === 'fault') fail('Simulated write failure · transaction rolled back')
```

[Read this block in service.mjs](service.mjs#L50-L54) · [Follow the test](test.mjs)

## What can go wrong

| Condition | Reproduce | Expected result |
| --- | --- | --- |
| Failure during a write | Trigger the simulated fault | The transaction rolls back without granting credits. |
| Distinct delivery IDs | Deliver twice with different event IDs for one paid order | Two event rows and one positive ledger entry remain. |
| Replay after use | Spend one credit, then repeat delivery | The balance stays at 99 with one grant and one debit. |
| Second account | Switch to the other identity | The second balance remains zero. |

## Screens

The first account has no events, no purchased credits and no available export. Open any image at full size, or [follow the sequence with captions](https://ethanchen7vm.github.io/ethanchen7vm/stripe-fulfillment-ledger/#viewer).

[![Export Desk at desktop and mobile widths](docs/preview.png)](https://ethanchen7vm.github.io/ethanchen7vm/stripe-fulfillment-ledger/#viewer)

[Original desktop view](evidence/overview.png)　 ·　 [Original mobile view](evidence/mobile.png)　 ·　 The mobile view keeps the event list and the debit available in one vertical flow.

<table>
<tr>
<td width="33%" valign="top"><a href="evidence/order.png"><img src="evidence/order.png" width="100%" alt="An unpaid sample order enables the payment and write-failure actions."></a><br><b>Create order</b><br>An unpaid sample order enables the payment and write-failure actions.</td>
<td width="33%" valign="top"><a href="evidence/grant.png"><img src="evidence/grant.png" width="100%" alt="A successful retry adds one positive entry worth 100 credits."></a><br><b>First grant</b><br>A successful retry adds one positive entry worth 100 credits.</td>
<td width="33%" valign="top"><a href="evidence/spent.png"><img src="evidence/spent.png" width="100%" alt="An export deducts one. Another replay keeps the balance at 99 and preserves both entries."></a><br><b>Spend and replay</b><br>An export deducts one. Another replay keeps the balance at 99 and preserves both entries.</td>
</tr>
</table>

## Verification

Use Node.js 24 with npm. The [lockfile](package-lock.json) pins the dependency tree. Tests look for Chrome or Chromium, including an executable specified by `CHROME_PATH`. If needed, run `npx playwright-core install chromium` after installing dependencies.

```sh
git clone https://github.com/ethanchen7vm/stripe-fulfillment-ledger.git
cd stripe-fulfillment-ledger
npm ci
npm run build
npm test
npm start
```

Open [the local demo](http://127.0.0.1:7107/). Stop the server with Ctrl+C. Tests run their own temporary server.

The [browser test](test.mjs) recorded **12 named checks** in [the local run](evidence/checks.json) with Chromium 159.0.8154.113 and Node.js v24.22.3 on Windows. The page-width check covers 320, 360, 390, 430, 768, 1024 and 1440 CSS pixels. The log gives the exact states covered.

- `npm run capture` refreshes the local browser evidence after a build and copies the listed images to the static output.
- `node test.mjs --online` exercises the hosted simulation only in a fresh browser context.

### Check the local service separately

Start with `npm start`. The service listens on loopback and uses `sample.sqlite` by default. Set `DEMO_DB` to a fresh path to isolate a session. Use `?preview=1` to try the browser model locally.

- [Browser model](web/preview.js) and [UI](web/app.js) drive the two modes.
- [Loopback server](serve.mjs) routes JSON requests to [the service](service.mjs).
- Run `node --test service.test.mjs` for the [database test](service.test.mjs). Check rollback of the paid flag and event row, two IDs for one order, a separate debit and isolation of the second user. [Recorded TAP output](evidence/service.tap)
- `npm test` also repeats the browser exercise in both modes. The test databases are separate from the interactive session.

## Scope

The static simulation models state changes only. The local process generates its own temporary signing secret. No Stripe account, live webhook, checkout session, card data or money transfer is involved. Refunds, disputes and delayed payment methods fall outside this fixture.

This is an independent VerisMetric example with synthetic data. Please use sample inputs.

## Follow a retry through the database

Two notifications can describe the same purchase even when their event IDs differ. The [Stripe webhook fulfillment guide](https://verismetric.com/guides/stripe-webhook-idempotency-ai-apps/) shows where to verify the raw request and how to make the credit grant unique per paid order in PostgreSQL.

---

**Keep exploring**　[Release Room · Catch a bad copy before switching traffic](https://ethanchen7vm.github.io/ethanchen7vm/migration-cutover-lab/)　 ·　 [Relay · Retry an upload without moving focus](https://ethanchen7vm.github.io/ethanchen7vm/accessible-upload-status/)

[All 12 case studies](https://ethanchen7vm.github.io/ethanchen7vm/)　 ·　 [Ethan on GitHub](https://github.com/ethanchen7vm)　 ·　 [Contact VerisMetric](mailto:ethan@verismetric.com)
