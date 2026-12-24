import { free } from './collision.ts'
export const { sin, cos, hypot, abs, PI } = Math
export type Point = { x: number; z: number; a: number }
export const distance = (p: Point, x: number, z: number) =>
  hypot(p.x - x, p.z - z)
export const seats = ['car', 'bike']
export function player(i: number) {
  return {
    x: i ? 1 : -1,
    z: 12,
    a: PI,
    y: 0,
    walk: 0,
    emoji: -1,
    emote: 0,
    drive: null as Point | null,
  }
}
export function initial() {
  return {
    mode: ['', ''],
    cars: [
      { x: 6, z: 11.9, a: PI / 2 },
      { x: -5, z: 11, a: PI / 2 },
    ],
    lift: 0,
    up: 0,
    plants: [0, 0, 0, 0, 0, 0],
    score: 0,
    owner: -1,
    invite: -1,
    lead: -1,
    ack: 0,
  }
}
export type World = ReturnType<typeof initial>
export type Player = ReturnType<typeof player>
export const plot = (k: number) => [
  -15 + (k % 3) * 2,
  16 + Math.floor(k / 3) * 2,
]
export const isHigh = (p: Point) =>
  p.x >= -18.55 && p.x <= -9.38 && p.z >= 1.58 && p.z <= 10.45
export function nearby(
  i: number,
  w: World,
  ps: Player[],
  pet: Point,
  online: boolean,
) {
  const p = ps[i],
    m = w.mode[i],
    o = ps[1 - i]
  const near = (x: number, z: number, r: number) => distance(p, x, z) < r
  if (w.lead >= 0) return ['release', 'Let go']
  if (m === 'lift') return ['', 'Riding lift…']
  if (m)
    return [
      'exit',
      m.startsWith('bed')
        ? 'Wake up'
        : m.startsWith('swing')
          ? 'Hop off'
          : 'Get off',
    ]
  const upper = p.y > 3.4
  if (near(-10, 10.45, 2.25))
    return [
      +upper === w.up ? 'ride' : 'call',
      w.lift !== w.up
        ? 'Lift moving…'
        : +upper !== w.up
          ? 'Call lift'
          : upper
            ? 'Go downstairs'
            : 'Go upstairs',
    ]
  if (upper) {
    const k = p.x > -14 ? 1 : 0
    if (near(-16.45 + 4.9 * k, 3.6, 2.85) && !w.mode.includes('bed' + k))
      return ['bed' + k, 'Sleep']
  } else {
    for (const k of [0, 1]) {
      const v = w.cars[k]
      if (near(v.x, v.z, k ? 2.1 : 2.95)) {
        const passenger = w.mode.includes('d' + k)
        return [
          (passenger ? 'p' : 'd') + k,
          passenger ? 'Ride along' : 'Drive ' + seats[k],
        ]
      }
      if (near(7.8 + 2.4 * k, 8, 1.62) && !w.mode.includes('swing' + k))
        return ['swing' + k, 'Swing']
    }
    if (near(pet.x, pet.z, 2) && w.owner !== i)
      return ['pet', w.owner < 0 ? 'Befriend pup' : 'Call pup']
    for (let k = 0; k < 6; k++) {
      const [x, z] = plot(k)
      if (near(x, z, 1.31)) {
        const a = w.plants[k]
        return [
          'plot' + k,
          a === 0
            ? 'Plant tomatoes'
            : a < 0
              ? 'Water plant'
              : a < 1
                ? 'Growing ' + Math.round(a * 100) + '%'
                : 'Harvest tomatoes',
        ]
      }
    }
  }
  if (online && !w.mode[1 - i] && near(o.x, o.z, 2.8) && abs(o.y - p.y) < 1) {
    return w.invite === 1 - i
      ? ['accept', 'Hold hands?']
      : w.invite === i
        ? ['release', 'Cancel invite']
        : ['invite', 'Offer hand']
  }
  return []
}
export function act(i: number, s: string, w: World, ps: Player[]) {
  const m = w.mode[i],
    k = Number(s.at(-1)),
    j = 1 - i
  if (s === 'release') {
    w.invite = w.lead = -1
    return
  }
  if (s === 'exit') {
    w.mode[i] = ''
    if (m[0] === 'd' && w.mode[j] === 'p' + m[1]) w.mode[j] = ''
    return
  }
  if (!s || m) return
  if (s === 'invite') {
    w.invite = i
    return
  }
  if (s === 'accept' && w.invite === j) {
    w.lead = j
    w.invite = -1
    return
  }
  if (s === 'pet') {
    w.owner = i
    return
  }
  if (s.startsWith('plot')) {
    const a = w.plants[k]
    w.plants[k] = a === 0 ? -1 : a < 0 ? 0.02 : a >= 1 ? 0 : a
    if (a >= 1) w.score++
    return
  }
  if (s === 'call' || s === 'ride') {
    if (w.lift !== w.up) return
    if (s === 'ride') {
      w.mode[i] = 'lift'
      if (
        !w.mode[j] &&
        distance(ps[j], -10, 10.45) < 1.8 &&
        abs(ps[j].y - ps[i].y) < 1
      )
        w.mode[j] = 'lift'
    }
    w.up = 1 - w.up
    return
  }
  if (/^(bed|swing|d|p)[01]$/.test(s) && !w.mode.includes(s)) w.mode[i] = s
}
export function advance(w: World, ps: Player[], dt: number) {
  for (let k = 0; k < 6; k++)
    if (w.plants[k] > 0) w.plants[k] = Math.min(1, w.plants[k] + dt / 21)
  if (w.lift !== w.up) {
    w.lift = Math.max(0, Math.min(1, w.lift + dt * (w.up ? 1 : -1) * 0.45))
    if (w.lift === w.up)
      for (let i = 0; i < 2; i++) if (w.mode[i] === 'lift') w.mode[i] = ''
  }
  if (
    w.invite >= 0 &&
    (distance(ps[0], ps[1].x, ps[1].z) > 3 || w.mode.some(Boolean))
  )
    w.invite = -1
}
export function move(p: Point, x: number, z: number, r: number, upper = false) {
  const test = (a: number, b: number) =>
    upper ? isHigh({ x: a, z: b, a: 0 }) : free(a, b, r)
  if (test(p.x + x, p.z)) p.x += x
  if (test(p.x, p.z + z)) p.z += z
}
