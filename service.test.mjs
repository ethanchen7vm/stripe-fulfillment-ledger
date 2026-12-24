import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openService } from './service.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
test('Roll back partial writes and grant once across deliveries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vm-service-'))
  const path = join(dir, 'test.sqlite')
  let s = openService(path)
  const { run } = s
  try {
    const order = run({ action: 'order' }).order.id
    assert.throws(() => run({ action: 'use' }), /No credits/)
    assert.throws(() => run({ action: 'fault', order }), /rolled back/)
    assert.equal(run({}).events.length, 0)
    assert.equal(run({}).order.paid, 0)
    assert.throws(() => run({ action: 'retry', user: 'south', order }), /Order mismatch/)
    for (const action of ['retry', 'retry', 'resend'])
      assert.equal(run({ action, order }).entries.length, 1)
    assert.equal(run({}).events.length, 2)
    run({ action: 'use' })
    assert.equal(
      run({ action: 'retry', order }).entries.reduce((a, b) => a + b.delta, 0),
      99,
    )
    assert.equal(run({ user: 'south' }).entries.length, 0)
  } finally {
    s.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
