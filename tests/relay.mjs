import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { relay } from '../functions/room.js'
test('private room sync, occupied seat, leave, reconnect and expiry', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('schema.sql', 'utf8'))
  const adapter = {
    prepare(sql) {
      return {
        bind(...args) {
          const stmt = db.prepare(sql)
          return {
            first: () => stmt.get(...args),
            run: () => stmt.run(...args),
          }
        },
      }
    },
  }
  const call = (id, op, frame, signal, host = id === 'a') =>
    relay(
      new Request('https://game.test/room', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          code: 'MABCDEFG2345',
          key: id.repeat(32),
          op,
          frame,
          signal,
          host,
        }),
      }),
      adapter,
    )
  assert.equal((await call('a', 'open')).status, 200)
  assert.equal((await call('b', 'open')).status, 200)
  assert.equal((await call('c', 'open')).status, 403)
  assert.equal((await call('c', 'sync')).status, 403)
  assert.equal((await call('b', 'sync', 'x', 'y', true)).status, 403)
  await call('a', 'sync', 'movement', 'offer')
  assert.deepEqual(
    await (await call('b', 'sync', 'passenger', 'answer')).json(),
    { online: true, frame: 'movement', signal: 'offer' },
  )
  assert.deepEqual(await (await call('a', 'sync')).json(), {
    online: true,
    frame: 'passenger',
    signal: 'answer',
  })
  await call('b', 'close')
  assert.equal((await call('c', 'open')).status, 200)
  assert.equal((await call('b', 'sync')).status, 403)
  db.exec('update rooms set t=1')
  assert.equal((await call('c', 'sync')).status, 403)
  await call('a', 'close')
  assert.equal((await call('c', 'open')).status, 403)
  db.close()
})
