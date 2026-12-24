import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import Stripe from 'stripe'
/** Open one isolated local lab. Identities and events are synthetic. */
export function openService(path = ':memory:') {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  const get = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const write = (sql, ...args) => db.prepare(sql).run(...args)
  const fail = (message, status = 400) => {
    throw Object.assign(new Error(message), { status })
  }
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const value = work()
      db.exec('COMMIT')
      return value
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  db.exec(`CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,who TEXT,paid INTEGER);
CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,orderId TEXT REFERENCES orders(id));
CREATE TABLE IF NOT EXISTS entries(id TEXT PRIMARY KEY,who TEXT,delta INTEGER)`)
  // No network clients, live API credentials or payment details.
  const stripe = new Stripe('fixture-' + randomUUID())
  const secret = randomUUID()
  function deliver(who, order, action) {
    const payload = JSON.stringify({
      id: action === 'resend' ? randomUUID() : 'evt_' + order,
      type: 'checkout.session.completed',
      data: {
        object: { id: order, payment_status: 'paid', currency: 'usd', amount_total: 1200 },
      },
    })
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret })
    const event = stripe.webhooks.constructEvent(payload, signature, secret)
    const item = event.data.object
    if (
      event.type !== 'checkout.session.completed' ||
      item.payment_status !== 'paid' ||
      item.currency !== 'usd' ||
      item.amount_total !== 1200 ||
      !get('SELECT id FROM orders WHERE id=? AND who=?', item.id, who)
    )
      fail('Order mismatch')
    // A retry may receive a new event ID. The credit entry is keyed by order.
    write('INSERT OR IGNORE INTO events VALUES (?,?)', event.id, item.id)
    write('UPDATE orders SET paid=1 WHERE id=?', item.id)
    write('INSERT OR IGNORE INTO entries VALUES (?,?,100)', item.id, who)
    if (action === 'fault') fail('Simulated write failure · transaction rolled back')
  }
  function run({ action = '', user = 'owner', order }) {
    if (!['owner', 'south'].includes(user)) fail('Unknown sample identity', 403)
    if (action === 'order') write('INSERT INTO orders VALUES(?,?,0)', randomUUID(), user)
    else if (['retry', 'resend', 'fault'].includes(action))
      transaction(() => deliver(user, order, action))
    else if (action === 'use')
      transaction(() => {
        if (get('SELECT coalesce(sum(delta),0) n FROM entries WHERE who=?', user).n < 1)
          fail('No credits')
        write('INSERT INTO entries VALUES(?,?,-1)', randomUUID(), user)
      })
    else if (action) fail('Unknown action')
    return {
      order: get('SELECT * FROM orders WHERE who=? ORDER BY rowid DESC LIMIT 1', user),
      entries: all('SELECT * FROM entries WHERE who=? ORDER BY rowid DESC', user),
      events: all('SELECT e.* FROM events e JOIN orders o ON e.orderId=o.id WHERE o.who=?', user),
    }
  }
  return { run, close: () => db.close() }
}
