import { preview } from './preview.js'
const $ = (s) => document.querySelector(s)
const local =
  location.hostname === '127.0.0.1' &&
  location.pathname === '/' &&
  !new URLSearchParams(location.search).has('preview')
$('#engine').textContent = local ? 'Local service · SQLite' : 'Browser simulation · sample data'
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const requested = new URLSearchParams(location.search).get('as')
let user = ['owner', 'review', 'south', 'guest'].includes(requested) ? requested : 'owner',
  ar = false,
  state,
  timer,
  seq = 0,
  q = '',
  offline = false
const say = (m) => {
  $('#note').textContent = m
  clearTimeout(timer)
  timer = setTimeout(() => ($('#note').textContent = ''), 3500)
}
const btn = (id, title, primary = false, disabled = false) =>
  '<button id="' +
  id +
  '" ' +
  (disabled ? 'disabled' : '') +
  ' class="' +
  (primary ? 'primary' : '') +
  '">' +
  title +
  '</button>'
const on = (id, f) => {
  let b = $('#' + id)
  if (b)
    b.onclick = async () => {
      try {
        await f()
      } catch (e) {
        say(e.message)
      }
    }
}
const entry = (l, r) =>
  '<div class="row entry"><span>' + l + '</span><span>' + r + '</span></div>'
async function api(action = '', more = {}) {
  const payload = { user, q, action, ...more }
  if (!local) return preview(payload)
  const response = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error || 'Local service unavailable')
  return data
}
async function load(action, more) {
  const id = ++seq
  const s = await api(action, more)
  if (seq !== id) return
  state = s
  paid(s)
}
function download(data, title) {
  let a = document.createElement('a')
  a.download = title
  a.href = URL.createObjectURL(new Blob([data]))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function paid(s) {
  const sum = s.entries.reduce((x, r) => x + r.delta, 0),
    o = s.order
  $('#demo').innerHTML =
    '<div class="grid"><div class="stack"><div class="card"><div class="row"><small>SIMULATED CHECKOUT</small><span class="tag">' +
    (o?.paid ? 'Paid' : o ? 'Pending' : 'Ready') +
    '</span></div><h2>100 exports · $12</h2><p>Local fixture only. No payment details or charges.</p><div class="tools">' +
    btn('new', 'Create order', true, !!o && !o.paid) +
    btn('other', user === 'owner' ? 'View second user' : 'Back to first user') +
    '</div></div><div class="card"><small>EVENT DELIVERY</small><p>' +
    (o ? 'Order ' + o.id.slice(0, 8) : 'Create a pending order first.') +
    '</p><div class="tools">' +
    btn('retry', o?.paid ? 'Replay event' : 'Simulate payment', true, !o) +
    btn('resend', 'New event ID', false, !o?.paid) +
    btn('fault', 'Simulate write failure', false, !o || !!o.paid) +
    '</div>' +
    s.events
      .slice(0, 3)
      .map((e) => entry(e.id.slice(0, 12), local ? 'Verified ✓' : 'Simulated ✓'))
      .join('') +
    '</div></div><div class="stack"><div class="card dark"><small>AVAILABLE CREDITS · ' +
    (user === 'owner' ? 'A' : 'B') +
    '</small><div class="number">' +
    sum +
    '</div>' +
    btn('use', 'Export report ↓', false, !sum) +
    '</div><div class="card"><h3>Credit ledger</h3>' +
    (s.entries
      .map((e) =>
        entry(
          e.delta > 0 ? 'Paid order · ' + e.id.slice(0, 8) : 'CSV exported',
          '<strong>' + (e.delta > 0 ? '+' : '') + e.delta + '</strong>',
        ),
      )
      .join('') || '<p>No entries yet.</p>') +
    '</div></div></div>'
  on('other', () => {
    user = user === 'owner' ? 'south' : 'owner'
    return load()
  })
  on('new', () => load('order'))
  for (const k of ['retry', 'resend', 'fault'])
    on(k, async () => {
      await load(k, { order: o.id })
      say(
        o.paid
          ? 'Already fulfilled · no extra credits'
          : local
            ? 'Test event verified · +100'
            : 'Simulated fulfillment · +100',
      )
    })
  on('use', async () => {
    await load('use')
    download('project,status\nSupport Ticket Triage,Active\n', 'report.csv')
  })
}

load().catch((err) => say(err.message))
