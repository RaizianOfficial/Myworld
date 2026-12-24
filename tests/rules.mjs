import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const url = 'http://127.0.0.1:9000/'
function user(id) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  return (
    b({ alg: 'none', typ: 'JWT' }) +
    '.' +
    b({
      sub: id,
      user_id: id,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      aud: 'demo-myworld',
      iss: 'https://securetoken.google.com/demo-myworld',
    }) +
    '.'
  )
}
async function request(path, id, data) {
  const u = new URL(path + '.json', url)
  u.searchParams.set('ns', 'demo-myworld')
  if (id && id !== 'owner') u.searchParams.set('auth', user(id))
  let response = await fetch(
    u,
    data === undefined
      ? {}
      : {
          headers: id === 'owner' ? { Authorization: 'Bearer owner' } : {},
          method: 'PUT',
          body: JSON.stringify(data),
        },
  )
  if (response.status !== 200)
    console.log(path, response.status, await response.text())
  return response.status
}
test(
  'Room permissions on local Firebase emulator',
  { skip: !process.env.TEST_RULES },
  async () => {
    const room = 'village/ABCDEFGHIJKL'
    assert.equal(
      await request(
        '.settings/rules',
        'owner',
        JSON.parse(readFileSync('database.rules.json')),
      ),
      200,
    )
    await request(room, 'owner', null)
    assert.equal(
      await request(room, 'a', { host: 'a', created: { '.sv': 'timestamp' } }),
      200,
    )
    assert.equal(await request('village', 'a'), 401)
    assert.equal(await request(room, ''), 401)
    assert.equal(await request(room, 'b'), 401)
    assert.equal(await request(room + '/guest', 'b', 'b'), 200)
    assert.equal(await request(room, 'b'), 200)
    assert.equal(await request(room + '/guest', 'c', 'c'), 401)
    assert.equal(await request(room + '/bf', 'b', 'ok'), 200)
    assert.equal(await request(room + '/af', 'b', 'oops'), 401)
    assert.equal(await request(room + '/af', 'a', 'ok'), 200)
    assert.equal(await request(room + '/bf', 'c', 'oops'), 401)
    assert.equal(await request(room, 'b', null), 401)
    assert.equal(await request(room + '/guest', 'b', null), 200)
    assert.equal(await request(room, 'a', null), 200)
  },
)
