import './style.css'
import * as T from 'three'
import {
  cam,
  people,
  dog,
  tail,
  cars,
  plots,
  lift,
  swings,
  draw,
  renderer,
  free,
  software,
} from './world'
import { Link, newCode, format } from './net'
import {
  initial,
  player,
  act,
  nearby,
  advance,
  move,
  distance,
  PI,
  sin,
  cos,
  abs,
  hypot,
  type Player,
  type Point,
} from './game'
const el = (id: string) => document.getElementById(id)!
const icons: Record<string, string> = {
  plus: 'M12 4v16M4 12h16',
  friends:
    'M15 21v-2a5 5 0 00-5-5H7a5 5 0 00-5 5v2M12 7a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0M16 4a3.5 3.5 0 010 7M18 15q4 1 4 6',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  close: 'M5 5l14 14M5 19L19 5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  mute: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6M16 15l6-6',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q6 7 0 14',
  jump: 'M5 12l7-7 7 7M12 6v11M5 21h14',
  smile:
    'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 14q4 6 8 0M9 9h.01M15 9h.01',
}
function icon(e: HTMLElement, k: string) {
  e.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="' + icons[k] + '"/></svg>' + e.innerHTML
}
document
  .querySelectorAll<HTMLElement>('[data-i]')
  .forEach((e) => icon(e, e.dataset.i!))
let audio: AudioContext | undefined,
  sound = false
function note(f = 520, d = 0.22) {
  if (!sound || !audio) return
  const o = audio.createOscillator(),
    g = audio.createGain(),
    n = audio.currentTime
  o.frequency.value = f
  g.gain.setValueAtTime(0.034, n)
  g.gain.exponentialRampToValueAtTime(0.0001, n + d)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(n + d)
}
el('sound').onclick = () => {
  audio ??= new AudioContext()
  audio.resume()
  sound = !sound
  el('sound').innerHTML = ''
  icon(el('sound'), sound ? 'sound' : 'mute')
  note()
}
el('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    say('Fullscreen unavailable in this browser')
  }
}
const dialog = el('panel') as HTMLDialogElement,
  input = el('code') as HTMLInputElement,
  confirm = el('confirm') as HTMLButtonElement
let w = initial(),
  ps = [player(0), player(1)],
  pet = { x: 3, z: 8, a: 0 },
  me = 0,
  remote = 1,
  started = false,
  link: Link | undefined,
  mode = '',
  loading = false
let yaw = 0,
  pitch = 0.32,
  stickX = 0,
  stickZ = 0,
  vy = 0,
  alt = 0,
  base = 0,
  speed = 0,
  lastMode = '',
  cmd = '',
  seq = 0,
  other: Player | undefined,
  arrived = 0,
  peerId = '',
  time = 0,
  wasOnline = false
let msg = 0
const keys = new Set<string>(),
  reactions = ['❤️', '😂', '👋', '🥰', '🌻', '✨']
function say(s: string) {
  el('message').textContent = s
  msg = time + 3.8
}
function panel(m: string) {
  mode = m
  const enter = m === 'join',
    menu = m === 'menu',
    copy = m === 'copy'
  el('heading').textContent = enter
    ? 'Join room'
    : menu
      ? 'Village menu'
      : copy
        ? 'Room code'
        : 'Create room'
  el('detail').textContent = enter
    ? 'Enter the code from your partner.'
    : menu
      ? 'Drag to look around. Walk up to the lift, pup, swings or garden to interact.'
      : copy
        ? 'Share this code privately with one partner. Keep this tab open.'
        : 'Your two-player room will get a secret code. Share it with your partner to play together.'
  input.hidden = !(enter || copy)
  input.readOnly = copy
  input.value = copy ? format(link!.code) : ''
  confirm.textContent = enter
    ? 'Join room'
    : menu
      ? 'Back to game'
      : copy
        ? 'Copy code'
        : 'Create room'
  el('extra').hidden = !menu
  el('extra').textContent = 'Leave world'
  dialog.showModal()
  if (enter) input.focus()
}
el('join').onclick = () => panel('join')
el('create').onclick = () => panel('create')
el('close').onclick = () => dialog.close()
el('menu').onclick = () => panel('menu')
el('room').onclick = () => panel(link ? 'copy' : 'menu')
el('extra').onclick = () => {
  link?.close()
  location.reload()
}
el('solo').onclick = () => start()
function start() {
  started = true
  el('lobby').hidden = true
  el('hud').hidden = false
  dialog.close()
  el('room').textContent = link ? format(link.code) : 'Solo'
  if (link?.host) panel('copy')
  else say('Walk to the yellow lift by the big house')
}
el('form').onsubmit = async (e) => {
  e.preventDefault()
  if (loading) return
  if (mode === 'menu') {
    dialog.close()
    return
  }
  if (mode === 'copy') {
    try {
      await navigator.clipboard.writeText(input.value)
      confirm.textContent = 'Copied!'
    } catch {
      input.select()
      document.execCommand('copy')
      confirm.textContent = 'Code selected'
    }
    return
  }
  const host = mode === 'create'
  const conn = new Link(
    host,
    host ? newCode() : input.value.toUpperCase().replace(/[\s-]/g, ''),
    receive,
  )
  loading = true
  confirm.disabled = true
  confirm.textContent = 'Connecting…'
  el('close').hidden = true
  try {
    await conn.start()
    me = host ? 0 : 1
    remote = 1 - me
    link = conn
    start()
  } catch (error) {
    conn.close()
    const s = String(error)
    el('detail').textContent = /permission|PERMISSION/i.test(s)
      ? 'Room unavailable. Check the code and Firebase rules.'
      : s.includes('Error: ')
        ? s.split('Error: ').pop()!.slice(0, 100)
        : 'Connection failed. Try again.'
    confirm.textContent = 'Try again'
  } finally {
    loading = false
    confirm.disabled = false
    el('close').hidden = false
  }
}
dialog.oncancel = (e) => {
  if (loading) e.preventDefault()
}
function valid(p: any) {
  return p && [p.x, p.z, p.a].every((v) => Number.isFinite(v) && abs(v) < 1000)
}
function receive(x: any) {
  if (
    !valid(x.p) ||
    ![x.p.y, x.p.walk, x.p.emote, x.p.emoji].every(Number.isFinite)
  )
    return
  if (peerId !== x.id) {
    peerId = x.id
    w.ack = 0
    other = undefined
  }
  const p = x.p
  if (!other) Object.assign(ps[remote], { x: p.x, z: p.z, y: p.y, a: p.a })
  other = p
  arrived = time
  const q = ps[remote]
  q.emoji = p.emoji
  q.emote = p.emote
  if (me === 0) {
    const m = w.mode[1]
    if (m[0] === 'd' && valid(p.drive))
      Object.assign(w.cars[+m[1]], { x: p.drive.x, z: p.drive.z, a: p.drive.a })
    if (Number.isSafeInteger(x.seq) && x.seq > w.ack) {
      const expect = nearby(1, w, ps, pet, true)[0]
      if (expect && expect === x.cmd) act(1, x.cmd, w, ps)
      w.ack = x.seq
    }
  } else if (
    x.w &&
    Array.isArray(x.w.cars) &&
    x.w.cars.length === 2 &&
    x.w.cars.every(valid) &&
    Array.isArray(x.w.mode) &&
    x.w.mode.length === 2 &&
    x.w.mode.every(
      (a: any) =>
        typeof a === 'string' && /^((bed|swing|p|d)[01]|lift)?$/.test(a),
    ) &&
    Array.isArray(x.w.plants) &&
    x.w.plants.length === 6 &&
    x.w.plants.every(Number.isFinite) &&
    [x.w.lift, x.w.up, x.w.lead, x.w.invite, x.w.owner].every(Number.isFinite)
  ) {
    const m = w.mode[1]
    if (m[0] === 'd' && m === x.w.mode[1]) x.w.cars[+m[1]] = w.cars[+m[1]]
    if (![-1, 0, 1].includes(x.w.lead) || ![-1, 0, 1].includes(x.w.owner))
      return
    w = x.w
    if (valid(x.pet)) Object.assign(pet, x.pet)
  }
}
const canvas = renderer.domElement
let look = -1,
  lx = 0,
  ly = 0,
  finger = -1
canvas.onpointerdown = (e) => {
  if (!started || look !== -1) return
  look = e.pointerId
  lx = e.clientX
  ly = e.clientY
  canvas.setPointerCapture(look)
}
canvas.onpointermove = (e) => {
  if (e.pointerId !== look) return
  yaw -= (e.clientX - lx) * 0.006
  pitch = Math.max(0.05, Math.min(1.03, pitch + (e.clientY - ly) * 0.005))
  lx = e.clientX
  ly = e.clientY
}
canvas.onlostpointercapture = () => (look = -1)
const stick = el('stick')
stick.onpointerdown = (e) => {
  finger = e.pointerId
  stick.setPointerCapture(finger)
  stickMove(e)
}
function stickMove(e: PointerEvent) {
  if (e.pointerId !== finger) return
  const b = stick.getBoundingClientRect(),
    x = e.clientX - b.left - b.width / 2,
    y = e.clientY - b.top - b.height / 2,
    r = b.width * 0.32,
    n = Math.max(r, hypot(x, y))
  stickX = x / n
  stickZ = y / n
  stick.firstElementChild!.setAttribute(
    'style',
    'transform:translate(' + stickX * r + 'px,' + stickZ * r + 'px)',
  )
}
stick.onpointermove = stickMove
stick.onlostpointercapture = () => {
  finger = -1
  stickX = stickZ = 0
  stick.firstElementChild!.removeAttribute('style')
}
function jump() {
  if (!w.mode[me] && alt === 0 && w.lead < 0) {
    vy = 6
    note(600)
  }
}
function use() {
  const a = nearby(me, w, ps, pet, !!link?.online)[0]
  if (!a) return
  if (me === 0) act(me, a, w, ps)
  else {
    cmd = a
    seq++
  }
  note(710)
  if (a === 'pet') say('Your pup will follow you')
  if (a === 'invite') say('Hand offered · waiting for partner')
}
el('use').onclick = use
el('jump').onpointerdown = jump
el('smile').onclick = () => (el('reactions').hidden = !el('reactions').hidden)
reactions.forEach((s, i) => {
  const b = document.createElement('button')
  b.textContent = s
  b.onclick = () => {
    ps[me].emoji = i
    ps[me].emote = 3
    el('reactions').hidden = true
    note(910)
  }
  el('reactions').append(b)
})
addEventListener('keydown', (e) => {
  if (dialog.open || !started) return
  keys.add(e.code)
  if (e.repeat) return
  if (e.code === 'Space') {
    e.preventDefault()
    jump()
  }
  if (e.code === 'KeyE') use()
  if (e.code === 'KeyR') el('smile').click()
  if (e.code === 'Escape') panel('menu')
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const angle = (a: number, b: number, k: number) =>
  a + Math.atan2(sin(b - a), cos(b - a)) * k
function walk(dt: number) {
  const p = ps[me],
    m = w.mode[me],
    q = ps[remote]
  if (other) {
    const k = 1 - Math.exp(-dt * (link?.direct ? 18 : 11))
    q.x = mix(q.x, other.x, k)
    q.z = mix(q.z, other.z, k)
    q.y = mix(q.y, other.y, k)
    q.a = angle(q.a, other.a, k)
    q.walk = other.walk
  }
  if (lastMode !== m) {
    alt = vy = speed = 0
    if (lastMode === 'lift' && !m) {
      base = w.up * 4
      p.x = -10
      p.z = base ? 8.44 : 12.75
      yaw = base ? 0 : PI
    } else if (lastMode && !m) {
      const k = +lastMode.at(-1)!
      if (lastMode.startsWith('bed')) {
        p.z = 6.1
        base = 4
      } else if (lastMode.startsWith('swing')) {
        p.x = 7.8 + 2.4 * k
        p.z = 9.8
      } else {
        const car = w.cars[k]
        for (let d = 0; d < 16; d++) {
          const a = car.a + PI / 2 + (PI * d) / 8,
            x = car.x + 2.4 * sin(a),
            z = car.z + 2.4 * cos(a)
          if (free(x, z)) {
            p.x = x
            p.z = z
            break
          }
        }
      }
    }
    lastMode = m
  }
  const key = (k: string, l: string) => Number(keys.has(k) || keys.has(l))
  let h = stickX + key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'),
    v = stickZ + key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp')
  if (dialog.open) h = v = 0
  if (base > 2) yaw = 0
  const n = Math.max(1, hypot(h, v))
  h /= n
  v /= n
  p.walk = 0
  p.drive = null
  if (m[0] === 'd') {
    const j = +m[1],
      c = w.cars[j]
    speed = mix(speed, -v * (j ? 9 : 12), 1 - Math.exp(-dt * 4))
    c.a -= h * dt * 2.3 * (speed < -0.2 ? -1 : 1)
    move(c, sin(c.a) * speed * dt, cos(c.a) * speed * dt, j ? 0.76 : 1.42)
    if (look < 0) yaw = angle(yaw, c.a + PI, 1 - Math.exp(-dt * 4))
    c.a = Math.atan2(sin(c.a), cos(c.a))
    p.drive = { ...c }
  } else if (!m && w.lead !== remote) {
    let dx = h * cos(yaw) + v * sin(yaw),
      dz = v * cos(yaw) - h * sin(yaw)
    if (hypot(dx, dz) > 0.07) {
      p.a = angle(p.a, Math.atan2(dx, dz), 1 - Math.exp(-dt * 18))
      p.walk = hypot(dx, dz)
      const s = dt * (base ? 3.6 : w.lead === me ? 4.1 : 5.5)
      move(p, dx * s, dz * s, w.lead === me ? 1.42 : 0.34, !!base)
    }
    vy -= 16 * dt
    alt = Math.max(0, alt + vy * dt)
    if (!alt) vy = 0
    p.y = base + alt
  }
  if (w.lead === remote) {
    base = q.y > 3 ? 4 : 0
  }
  if (me === 0) {
    advance(w, ps, dt)
    if (w.owner >= 0 && w.owner < 2) {
      const o = ps[w.owner],
        d = distance(pet, o.x, o.z)
      if (d > 1.8 && o.y < 3) {
        pet.a = Math.atan2(o.x - pet.x, o.z - pet.z)
        const x = pet.x,
          z = pet.z,
          s = Math.min(9, d * 1.65) * dt
        move(pet, sin(pet.a) * s, cos(pet.a) * s, 0.18)
        if (d > 15 || hypot(x - pet.x, z - pet.z) < 0.001) {
          pet.x = o.x
          pet.z = o.z
        }
      }
    }
  }
}
function poses(t: number) {
  lift.position.y = w.lift * 4
  for (let k = 0; k < 2; k++) {
    const c = w.cars[k]
    cars[k].position.set(c.x, 0, c.z)
    cars[k].rotation.y = c.a
    swings[k].rotation.x = w.mode.includes('swing' + k)
      ? 0.58 * sin(t * 1.84)
      : 0.05 * sin(t)
  }
  plots.forEach((g, k) => {
    const a = w.plants[k]
    g.visible = !!a
    g.scale.setScalar(a < 0 ? 0.24 : 0.29 + 0.71 * a)
  })
  if (w.lead === 0 || w.lead === 1) {
    const l = ps[w.lead],
      f = ps[1 - w.lead],
      dir = w.lead === 0 ? -1 : 1
    Object.assign(f, {
      x: l.x + dir * cos(l.a) * 1.22,
      z: l.z - dir * sin(l.a) * 1.22,
      a: l.a,
      y: l.y,
      walk: l.walk,
    })
  }
  for (let i = 0; i < 2; i++) {
    const p = ps[i],
      m = w.mode[i],
      k = +m.at(-1)!
    if (m === 'lift')
      Object.assign(p, {
        x: -10 + (i ? 0.52 : -0.52),
        z: 10.4,
        y: w.lift * 4 + 0.17,
        a: 0,
      })
    if (m.startsWith('swing')) {
      const a = swings[k].rotation.x
      Object.assign(p, {
        x: 7.8 + 2.4 * k,
        z: 8 - 3.04 * sin(a),
        y: 3.22 - 3.04 * cos(a),
        a: 0,
      })
    }
    if (m.startsWith('bed'))
      Object.assign(p, { x: -16.45 + 4.9 * k, z: 4.86, y: 5.16, a: 0 })
    if (m[0] === 'd' || m[0] === 'p') {
      const c = w.cars[k],
        d = m[0] === 'd' ? 1 : -1,
        dx = k ? 0 : d * 0.47,
        dz = k ? d * 0.46 - 0.19 : -0.27
      Object.assign(p, {
        x: c.x + cos(c.a) * dx + sin(c.a) * dz,
        z: c.z - sin(c.a) * dx + cos(c.a) * dz,
        y: k ? 0.44 : 0.59,
        a: c.a,
      })
    }
  }
}
function animate(i: number, p: Player, m: string, t: number, hand: boolean) {
  const { root, body, arms, legs, torso } = people[i]
  const step = sin(t * 11) * p.walk,
    seat = m.startsWith('swing') || m[0] === 'd' || m[0] === 'p'
  root.position.set(p.x, p.y, p.z)
  root.rotation.y = p.a
  body.rotation.x = m.startsWith('bed') ? -PI / 2 : 0
  torso.position.y = 0.018 * sin(3 * t + i) + abs(step) * 0.085
  for (let j = 0; j < 2; j++) {
    const dir = j === 0 ? -1 : 1
    legs[j].rotation.x = seat ? -1.24 : dir * step * 0.68
    arms[j].rotation.x = seat
      ? -1.3
      : p.emote > 0 && j === 1
        ? -2.65 + 0.32 * sin(t * 13)
        : -dir * step * 0.7
    arms[j].rotation.z = hand && j === i ? dir * 0.54 : dir * 0.13
  }
}
function label(id: string, p: Point, y: number, txt: string) {
  const v = new T.Vector3(p.x, y, p.z).project(cam),
    e = el(id)
  e.hidden = v.z > 1 || v.z < 0 || !txt
  e.textContent = txt
  e.style.left = (v.x + 1) * 50 + '%'
  e.style.top = (1 - v.y) * 50 + '%'
}
function game(t: number, dt: number) {
  const p = ps[me],
    q = ps[remote],
    online = !!link?.online
  if (wasOnline !== online) {
    if (!online) {
      w.mode[remote] = ''
      w.lead = w.invite = -1
      other = undefined
      if (w.mode[me].startsWith('p')) w.mode[me] = ''
      if (w.owner === remote) w.owner = -1
    } else {
      say('Your partner is here')
      note(840)
      if (mode === 'copy') dialog.close()
    }
    wasOnline = online
  }
  walk(dt)
  poses(t)
  const m = w.mode[me]
  p.emote = Math.max(0, p.emote - dt)
  q.emote = Math.max(0, q.emote - dt)
  link?.send(
    { p, seq, cmd, ...(me === 0 ? { w, pet } : {}) },
    performance.now(),
  )
  for (let i = 0; i < 2; i++) {
    people[i].root.visible = i === me || online
    animate(i, ps[i], w.mode[i], t, w.lead >= 0)
  }
  dog.position.set(pet.x, 0, pet.z)
  dog.rotation.y = pet.a
  const indoor = base > 2 || m.startsWith('bed'),
    veh = m[0] === 'd' || m[0] === 'p'
  const focus = new T.Vector3(p.x, p.y + 1.32, p.z)
  const len = veh ? 8.5 : cam.aspect < 0.85 ? 7 : 5.9
  if (indoor || m === 'lift') {
    cam.position.set(p.x, Math.min(6.85, p.y + 2.45), p.z + 5.8)
    cam.lookAt(
      p.x,
      p.y + (m.startsWith('bed') ? 0.2 : 1.13),
      p.z - (m.startsWith('bed') ? 1 : 0),
    )
  } else {
    const dir = new T.Vector3(
      sin(yaw) * cos(pitch),
      sin(pitch),
      cos(yaw) * cos(pitch),
    )
    let d = len
    for (let j = 1.4; j < len; j += 0.24) {
      const x = p.x + dir.x * j,
        z = p.z + dir.z * j
      if (
        !free(x, z, 0) &&
        (x / 11) ** 2 + ((z + 6) / 8) ** 2 > 1 &&
        abs(x) < 31 &&
        abs(z) < 29 &&
        focus.y + dir.y * j < 6
      ) {
        d = Math.max(1.6, j - 0.4)
        break
      }
    }
    cam.position.copy(focus).addScaledVector(dir, d)
    cam.lookAt(focus)
  }
  cam.updateMatrixWorld()
  for (let i = 0; i < 2; i++)
    label(
      'bubble' + i,
      ps[i],
      ps[i].y + 2.64,
      (i === me || online) && ps[i].emote > 0 ? reactions[ps[i].emoji] : '',
    )
  if (online) {
    const dist = distance(p, q.x, q.z),
      a = Math.atan2(q.x - p.x, q.z - p.z) - yaw
    const b = el('buddy')
    b.hidden = dist < 4
    b.textContent = 'Partner · ' + Math.round(dist) + ' m'
    b.style.left =
      Math.min(
        innerWidth - 68,
        Math.max(68, innerWidth * (0.5 + 0.4 * sin(a))),
      ) + 'px'
    b.style.top = (0.42 + 0.26 * cos(a)) * 100 + '%'
  } else el('buddy').hidden = true
  const [, hint] = nearby(me, w, ps, pet, online)
  el('use').hidden = !hint
  el('use').textContent = hint || ''
  el('status').textContent =
    (link
      ? link.status +
        (link.direct && link.ping ? ' · ' + link.ping + ' ms' : '')
      : '') + (w.score ? '  ·  Tomatoes ' + w.score : '')
  if (msg < t)
    el('message').textContent =
      w.invite === remote
        ? 'Partner offered a hand · tap Hold hands to accept'
        : ''
}
function intro(t: number) {
  const portrait = cam.aspect < 0.85
  const z = portrait ? 24 : 22.5
  cam.position.set(
    software ? 0 : sin(t * 0.21) * 0.8,
    portrait ? 3.18 : 2.95,
    portrait ? Math.max(z, 15.9 + 4.85 / cam.aspect) : z,
  )
  cam.lookAt(0, portrait ? 1.95 : 1.75, 15.7)
  for (let i = 0; i < 2; i++) {
    const p = player(i)
    p.x = i ? 0.63 : -0.63
    p.a = PI
    p.z = 15.86
    animate(i, p, '', t, true)
  }
  dog.position.set(portrait ? 1.66 : 1.86, 0.02, 16.09)
  dog.rotation.y = 3.61 + 0.24 * sin(t)
  cars[0].position.set(6, 0, 11.9)
  cars[1].position.set(-5, 0, 11)
  for (const g of plots) g.scale.setScalar(0.82)
}
// Keep network state alive when the host briefly switches to copy a code.
setInterval(() => {
  if (started && document.hidden && link?.online)
    link.send(
      { p: ps[me], seq, cmd, ...(me === 0 ? { w, pet } : {}) },
      performance.now(),
    )
}, 850)
let last = performance.now()
function frame(now: number) {
  if (software && now - last < 65) {
    requestAnimationFrame(frame)
    return
  }
  const dt = Math.min(0.13, (now - last) * 0.001)
  last = now
  time += dt
  if (started) game(time, dt)
  else intro(time)
  tail.rotation.y = 0.85 * sin(time * 8)
  draw(time)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
