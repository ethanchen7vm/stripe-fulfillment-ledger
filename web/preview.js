const accounts = new Map()
export async function preview({ action, user, order }) {
  if (!accounts.has(user)) accounts.set(user, { entries: [], events: [] })
  const a = accounts.get(user)
  if (action === 'order') a.order = { id: crypto.randomUUID(), paid: false }
  if (action === 'fault') throw Error('Simulated write failure · transaction rolled back')
  if (action === 'retry' || action === 'resend') {
    if (!a.order || order !== a.order.id) throw Error('Order mismatch')
    const eventId = action === 'retry' ? 'evt_' + order : crypto.randomUUID()
    if (!a.events.some((e) => e.id === eventId)) a.events.unshift({ id: eventId })
    if (!a.order.paid) a.entries.unshift({ id: order, delta: 100 })
    a.order.paid = true
  }
  if (action === 'use') {
    if (a.entries.reduce((n, r) => n + r.delta, 0) < 1) throw Error('No credits')
    a.entries.unshift({ id: crypto.randomUUID(), delta: -1 })
  }
  return structuredClone(a)
}
