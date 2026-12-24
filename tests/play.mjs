import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, player, advance, nearby, act, move } from '../src/game.ts'
const pet = { x: 3, z: 8, a: 0 }
function setup() {
  const w = initial(),
    p = [player(0), player(1)]
  const use = (i, action) => {
    const [s] = nearby(i, w, p, pet, true)
    assert.equal(s, action)
    act(i, s, w, p)
  }
  return { w, p, use }
}
test('accept and release, both lift riders, beds and waking', () => {
  const { w, p, use } = setup()
  use(1, 'invite')
  assert.equal(w.lead, -1)
  use(0, 'accept')
  assert.equal(w.lead, 1)
  use(1, 'release')
  assert.equal(w.lead, -1)
  for (const a of p) Object.assign(a, { x: -10, z: 10.4 })
  use(0, 'ride')
  assert.deepEqual(w.mode, ['lift', 'lift'])
  for (let i = 0; i < 160; i++) advance(w, p, 1 / 60)
  assert.equal(w.lift, 1)
  assert.deepEqual(w.mode, ['', ''])
  for (const [i, a] of p.entries()) {
    Object.assign(a, { x: -16.45 + 4.9 * i, z: 3.6, y: 4 })
    use(i, 'bed' + i)
  }
  assert.deepEqual(w.mode, ['bed0', 'bed1'])
  use(0, 'exit')
  use(1, 'exit')
  Object.assign(p[1], { x: -10, z: 10.4 })
  use(1, 'ride')
  advance(w, p, 3)
  assert.equal(w.lift, 0)
})
test('one driver and passenger per vehicle, swing, tame, grow and harvest', () => {
  const { w, p, use } = setup()
  for (const k of [0, 1]) {
    for (const a of p) Object.assign(a, w.cars[k])
    use(1, 'd' + k)
    use(0, 'p' + k)
    use(1, 'exit')
    assert.deepEqual(w.mode, ['', ''])
  }
  Object.assign(p[0], { x: 7.8, z: 8 })
  use(0, 'swing0')
  use(0, 'exit')
  Object.assign(p[1], pet)
  use(1, 'pet')
  assert.equal(w.owner, 1)
  Object.assign(p[0], { x: -15, z: 16 })
  use(0, 'plot0')
  use(0, 'plot0')
  advance(w, p, 22)
  use(0, 'plot0')
  assert.equal(w.score, 1)
  assert.equal(w.plants[0], 0)
})
test('lake and bedroom edges stop movement', () => {
  const p = player(0)
  p.x = 4
  p.z = 2
  move(p, 0, -3, 0.3)
  assert.equal(p.z, 2)
  p.x = -14
  p.z = 3
  move(p, 0, -3, 0.3, true)
  assert.equal(p.z, 3)
})
