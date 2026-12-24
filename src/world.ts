import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
export const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(56, 1, 0.07, 170)
import { Software } from './software'
const canvas = document.createElement('canvas')
const context = canvas.getContext('webgl2', {
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
})
export const software = !context
export const renderer = context
  ? new T.WebGLRenderer({ canvas, context })
  : new Software()
document.body.prepend(renderer.domElement)
const { sin, cos, PI } = Math
export function resize() {
  renderer.setSize(innerWidth, innerHeight)
  renderer.setPixelRatio(
    Math.min(
      devicePixelRatio,
      1.6,
      Math.sqrt(2400000 / (innerWidth * innerHeight)),
    ),
  )
  cam.aspect = innerWidth / innerHeight
  cam.updateProjectionMatrix()
}
resize()
addEventListener('resize', resize)
const sky = new T.Mesh(
  new T.SphereGeometry(140, 30, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    vertexShader:
      'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying vec3 v;void main(){float h=normalize(v).y;gl_FragColor=vec4(mix(vec3(1.,.975,.77),mix(vec3(.51,.887,.99),vec3(.12,.60,.966),smoothstep(.04,.6,h)),smoothstep(-.07,.14,h)),1.);}',
  }),
)
scene.add(sky)
scene.fog = new T.FogExp2(0xb3ebee, 0.014)
const sun = new T.DirectionalLight(0xfff1ce, 2.05)
sun.position.set(20, 36, 17)
scene.add(sun, new T.HemisphereLight(0xfffaff, 0xf6cca1, 1.88))
const cube = new T.BoxGeometry(),
  ball = new T.DodecahedronGeometry(0.5, 0),
  orb = new T.SphereGeometry(0.5, software ? 8 : 12, software ? 6 : 9),
  cone = new T.ConeGeometry(0.5, 1, 9),
  pipe = new T.CylinderGeometry(0.5, 0.5, 1, 12)
const mat = new T.MeshStandardMaterial({ roughness: 1, flatShading: true }),
  colors = new Map<number, T.Material>()
const group = (p: T.Object3D, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, y, z)
  return g
}
const fixed = group(scene)
function mesh(
  p: T.Object3D,
  geo: T.BufferGeometry,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  if (!colors.has(c))
    colors.set(c, new T.MeshStandardMaterial({ color: c, flatShading: true }))
  const m = new T.Mesh(geo, colors.get(c))
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  p.add(m)
  return m
}
const box = (
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) => mesh(p, cube, c, x, y, z, w, h, d)
const dot = (
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
) => mesh(p, ball, c, x, y, z, w, h, d)
const soft = (
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
) => mesh(p, orb, c, x, y, z, w, h, d)
function rod(p: T.Object3D, c: number, a: number[], b: number[], w: number) {
  const v = new T.Vector3(...a),
    u = new T.Vector3(...b),
    m = v.clone().lerp(u, 0.5)
  const o = mesh(p, pipe, c, m.x, m.y, m.z, w, u.distanceTo(v), w)
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), u.sub(v).normalize())
  return o
}
function bake(p: T.Group) {
  const gs: T.BufferGeometry[] = []
  p.updateWorldMatrix(true, true)
  const inv = p.matrixWorld.clone().invert()
  p.traverse((m) => {
    if (m instanceof T.Mesh) {
      const g = m.geometry.index
        ? m.geometry.toNonIndexed()
        : m.geometry.clone()
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld))
      const count = g.attributes.position.count,
        attr = new T.BufferAttribute(new Float32Array(count * 3), 3)
      for (let i = 0; i < count; i++)
        m.material.color.toArray(attr.array, i * 3)
      g.setAttribute('color', attr)
      gs.push(g)
    }
  })
  p.clear()
  p.add(
    new T.Mesh(
      mergeGeometries(gs),
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
    ),
  )
  return p
}
const wood = 0x935036,
  cream = 0xfff0bc,
  ink = 0x352738,
  red = 0xeb4e32,
  teal = 0x258784,
  gold = 0xffb221
let seed = 140
function rnd() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}
const pick = (a: number[]) => a[Math.floor(rnd() * a.length)]
import { free, block } from './collision'
export { free } from './collision'
box(fixed, 0x95cf52, 0, -0.27, 0, 180, 0.5, 180)
function patch(c: number, x: number, z: number, w: number, d: number, y = 0) {
  mesh(fixed, pipe, c, x, y, z, w, 0.02, d)
}
function shade(x: number, z: number, w: number, d: number) {
  patch(0x70ab46, x, z, w, d, 0.035)
}
patch(0xf5d998, 0, -6, 23, 16, 0.01)
const water = new T.Mesh(
  new T.CylinderGeometry(1, 1, 0.018, 64),
  new T.MeshBasicMaterial({ color: 0x42cddf }),
)
water.position.set(0, 0.03, -6)
water.scale.set(10.8, 1, 7.4)
water.userData.fixed = true
scene.add(water)
for (let i = 0; i < 68; i++) {
  const a = rnd() * 6.28,
    s = rnd() * 0.96
  box(
    fixed,
    0xb5f4ef,
    10 * s * sin(a),
    0.05,
    7 * s * cos(a) - 6,
    0.15 + rnd() * 1.1,
    0.01,
    0.045,
  )
}
for (let i = 0; i < 15; i++)
  box(
    fixed,
    i % 2 ? 0xc58148 : 0xd28c4f,
    0,
    0.11,
    2.5 - i * 0.4,
    3.2,
    0.15,
    0.384,
  )
for (let x of [-1.5, 1.5])
  for (let z of [2, 0, -2.9])
    mesh(fixed, pipe, wood, x, 0.24, z, 0.21, 0.8, 0.21)
function path(points: number[][], w: number) {
  const curve = new T.CatmullRomCurve3(
    points.map(([x, z]) => new T.Vector3(x, 0, z)),
  )
  const arr = []
  for (let i = 0; i <= 110; i++) {
    const p = curve.getPoint(i / 110),
      t = curve.getTangent(i / 110)
    for (let s of [-w, w]) arr.push(p.x + s * t.z, 0.016, p.z - s * t.x)
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(arr, 3))
  const ids = []
  for (let i = 0; i < 220; i += 2)
    ids.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  geom.setIndex(ids)
  const road = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({ color: 0xf2cd87, side: T.DoubleSide }),
  )
  road.userData.fixed = true
  scene.add(road)
}
path(
  [
    [-34, 12],
    [-16, 12],
    [-6, 11],
    [0, 10],
    [9, 12],
    [18, 9],
    [22, 0],
    [20, -12],
    [10, -18],
    [-5, -19],
    [-17, -14],
    [-21, -3],
    [-21, 12],
  ],
  1.74,
)
path(
  [
    [0, 2],
    [0, 7],
    [0, 11],
    [1, 17],
    [-2, 25],
    [-2, 34],
  ],
  1.14,
)
function tree(x: number, z: number, s: number, pine = false, pink = false) {
  const g = group(fixed, x, 0, z)
  g.scale.setScalar(s)
  if (Math.abs(x) < 33 && Math.abs(z) < 31) {
    block(x, z, 0.58 * s, 0.58 * s)
    shade(x - 0.35, z, 2.5 * s, 2.1 * s)
  }
  mesh(g, pipe, wood, 0, 1.4, 0, 0.49, 2.8, 0.49)
  if (pine)
    for (let j = 0; j < 3; j++)
      mesh(
        g,
        cone,
        [0x14755a, 0x249260, 0x4ea34e][j],
        0,
        1.9 + j,
        0,
        3.2 - j * 0.55,
        2.85,
        3.2 - j * 0.55,
      )
  else {
    const palette = pink
      ? [0xf47786, 0xff9b9e, 0xffbac0]
      : rnd() < 0.5
        ? [0x439947, 0x72bb3c, 0xa7d636]
        : [0x288757, 0x40ab52, 0x84c544]
    for (let j = 0; j < 5; j++)
      dot(
        g,
        palette[j < 2 ? 0 : j < 4 ? 1 : 2],
        j === 4 ? 0 : sin(j * 2) * 0.92,
        2.7 + j * 0.38,
        j === 4 ? 0 : cos(j * 2) * 0.8,
        2.6,
        2.7,
        2.6,
      )
  }
}
for (let i = 0; i < 72; i++) {
  const a = i * 2.4,
    r = 52 + rnd() * 24,
    h = 12 + rnd() * 23
  mesh(
    fixed,
    cone,
    pick([0x579cb2, 0x74aaa2, 0x5596ae]),
    sin(a) * r,
    h / 2 - 2,
    cos(a) * r,
    33,
    h,
    38,
  )
  if (h > 23)
    mesh(
      fixed,
      cone,
      0xfffafa,
      sin(a) * r,
      h * 0.875 - 1.9,
      cos(a) * r,
      8.3,
      h * 0.25,
      9.5,
    )
}
for (let i = 0; i < 164; i++) {
  const a = i * 2.4,
    r = 36 + rnd() * 12
  tree(sin(a) * r, cos(a) * r, 1 + rnd() * 1.5, true)
}
for (const [x, z] of [
  [-6, 15],
  [7, 16],
  [13, 6],
  [5, 3],
  [-7, 3],
  [-20, 17],
  [21, 17],
  [-24, -14],
  [25, -16],
  [-14, -7],
  [12, -12],
  [18, -8],
  [-16, -11],
  [-7, -15],
  [5, -16],
  [0, -27],
  [20, 24],
  [-22, 25],
  [-29, 6],
  [9, 23],
  [-8, 26],
  [-17, 22],
  [29, 4],
  [25, -5],
  [-24, -6],
  [12, -25],
])
  tree(x, z, 0.92 + rnd() * 0.55, false, rnd() < 0.27)
for (let i = 0; i < 32; i++) {
  const x = rnd() * 65 - 32,
    z = rnd() * 60 - 30
  if ((Math.abs(x) > 26 || Math.abs(z) > 25) && free(x, z, 1))
    tree(x, z, 1 + rnd() * 0.56, true)
}
function flowers(x: number, z: number, n: number) {
  for (let j = 0; j < n; j++) {
    const X = x + rnd() * 2 - 1,
      Z = z + rnd() * 1.5 - 0.75,
      h = 0.16 + rnd() * 0.25
    box(fixed, 0x488f37, X, h * 0.5, Z, 0.04, h, 0.04)
    dot(
      fixed,
      pick([0xffdd36, 0xff6154, 0xfffcf2, 0xffa9c6]),
      X,
      h,
      Z,
      0.21,
      0.17,
      0.21,
    )
  }
}
for (let i = 0; i < 95; i++) {
  let x = rnd() * 60 - 30,
    z = rnd() * 58 - 29
  if (free(x, z, 1) && Math.abs(x) > 2 && Math.abs(z - 11) > 2.4)
    flowers(x, z, 6)
}
for (let x of [-3.2, 3.2, -2, 2]) flowers(x, 16.6, 17)
function fence(x: number, z: number, n: number, rot = 0) {
  const g = group(fixed, x, 0, z)
  g.rotation.y = rot
  for (let i = 0; i <= n; i++) {
    box(g, cream, i * 1.45, 0.55, 0, 0.19, 1.1, 0.19)
    mesh(g, cone, cream, i * 1.45, 1.16, 0, 0.27, 0.2, 0.27)
  }
  for (let h of [0.32, 0.79])
    box(g, 0xeabd7c, n * 0.725, h, 0, n * 1.45, 0.16, 0.13)
  block(
    x + cos(rot) * n * 0.725,
    z - sin(rot) * n * 0.725,
    Math.abs(cos(rot)) * n * 1.45 + 0.18,
    Math.abs(sin(rot)) * n * 1.45 + 0.18,
  )
}
fence(-17, 14, 5)
fence(-17, 20, 5)
fence(-17, 20, 4, PI / 2)
fence(6, 5, 4)
fence(2.8, 14.7, 3, -0.23)
fence(-7, 15.3, 3, 0.19)
function windowPane(g: T.Group, x: number, y: number, z: number) {
  box(g, wood, x, y, z, 1.7, 1.83, 0.15)
  box(g, 0x49abc4, x, y, z + 0.09, 1.47, 1.54, 0.05)
  box(g, cream, x, y, z + 0.14, 1.5, 0.1, 0.09)
  box(g, cream, x, y, z + 0.14, 0.1, 1.55, 0.09)
  for (let s of [-1, 1]) box(g, teal, x + s * 1.05, y, z, 0.39, 1.85, 0.16)
  box(g, wood, x, y - 0.98, z + 0.12, 2, 0.22, 0.47)
  for (let i = -2; i <= 2; i++)
    dot(g, i % 2 ? red : gold, x + i * 0.32, y - 0.77, z + 0.19, 0.34)
}
function cottage(x: number, z: number, color: number, rot = 0, s = 1) {
  const g = group(fixed, x, 0, z)
  g.rotation.y = rot
  g.scale.setScalar(s)
  box(g, 0xffe0a9, 0, 1.92, 0, 6, 3.84, 5)
  block(x, z, 6 * s, 5 * s)
  for (let i of [-1, 1]) {
    box(g, color, i * 1.69, 4.7, 0, 4.32, 0.34, 6.2).rotation.z = -i * 0.56
    box(g, wood, i * 2.91, 1.9, 2.52, 0.2, 3.8, 0.2)
    windowPane(g, 1.7 * i, 2, 2.54)
  }
  for (let i = 0; i < 11; i++)
    box(g, cream, 0, 3.88 + i * 0.18, 0, 6 - i * 0.55, 0.2, 5)
  box(g, wood, 0, 1.29, 2.54, 1.25, 2.58, 0.16)
  dot(g, gold, 0.4, 1.25, 2.68, 0.14)
  box(g, 0xb55b41, 2.1, 5, -1, 0.85, 2.8, 0.85)
  box(g, cream, 2.1, 6.42, -1, 1, 0.3, 1)
}
cottage(-6, -23, red, 0.17, 1.2)
cottage(3, -24, teal, -0.12, 0.94)
cottage(14, -22, 0xfdb137, -0.2, 1.22)
cottage(-16, -23, 0xcf5564, 0.22)
cottage(-26, 1, red, 1)
cottage(26, 8, teal, -1)
cottage(-13, 26, teal, PI)
cottage(15, 26, red, PI)
const mill = group(fixed, 15, 0, -3)
block(15, -3, 5, 5)
mesh(mill, new T.CylinderGeometry(1.65, 2.65, 8, 12), cream, 0, 4, 0, 1, 1, 1)
mesh(mill, cone, red, 0, 9.32, 0, 5.2, 3.4, 5.2)
box(mill, wood, 0, 1.4, 2.36, 1.5, 2.8, 0.46)
export const rotor = group(scene, 15, 6.5, -0.45)
for (let i = 0; i < 4; i++) {
  const a = group(rotor)
  a.rotation.z = (i * PI) / 2
  box(a, wood, 0, 2.35, 0, 0.18, 4.7, 0.22)
  box(a, cream, 0.52, 2.92, 0, 0.92, 3.6, 0.12)
  for (let j = 0; j < 5; j++)
    box(a, 0xb87342, 0.52, 1.25 + j * 0.82, 0.09, 1, 0.06, 0.09)
}
dot(rotor, wood, 0, 0, 0.15, 0.9)
bake(rotor)
const house = group(fixed, -14, 0, 5)
block(-14, 5, 10, 8)
box(house, 0xf9bb71, 0, 1.92, 0, 10, 3.84, 8)
box(house, wood, 0, 3.87, 0.85, 10.5, 0.28, 10)
box(house, 0xffd195, 0, 5.6, -3.9, 10, 3.2, 0.2)
for (let i of [-1, 1]) {
  box(house, cream, i * 4.9, 5.6, 0, 0.2, 3.2, 8)
  box(house, red, i * 2.7, 8.55, 0, 6.35, 0.45, 9).rotation.z = -i * 0.48
  windowPane(house, i * 2.9, 1.92, 4.04)
  windowPane(house, i * 2.6, 5.9, -3.74)
  box(house, 0x985631, i * 4.8, 5.6, 4, 0.26, 3.2, 0.26)
  const b = group(house, i * 2.45, 4, -1.4)
  box(b, wood, 0, 0.23, 0, 2, 0.46, 3.45)
  box(b, 0xffffef, 0, 0.53, 0, 1.94, 0.28, 3.4)
  box(b, i === 1 ? 0xff7b78 : 0x4eb7cc, 0, 0.69, 0.5, 1.92, 0.25, 2.3)
  soft(b, 0xfffee4, 0, 0.8, -1.1, 1.45, 0.45, 0.85)
}
box(house, teal, 0, 1.52, 4.04, 1.86, 3, 0.18)
dot(house, gold, 0.58, 1.52, 4.23, 0.17)
box(house, 0xee9367, 0, 4.04, 1.4, 2.7, 0.055, 3.1)
for (let i = 0; i < 14; i++)
  box(house, 0xffcc8a, 0, 7.22 + i * 0.2, 0, 10 - i * 0.74, 0.22, 8)
for (let i = 0; i <= 10; i++)
  box(house, cream, -5 + 0.76 * i, 4.5, 5.75, 0.1, 1, 0.1)
box(house, cream, -1.2, 5, 5.75, 7.72, 0.14, 0.18)
for (let x of [-11.4, -8.65]) {
  box(fixed, wood, x, 3.56, 10.35, 0.18, 7.1, 0.22)
  box(fixed, gold, x, 1.35, 10.56, 0.34, 0.36, 0.22)
}
export const lift = group(scene, -10, 0, 10.38)
box(lift, 0x296e6c, 0, 0.1, 0, 2.7, 0.18, 2.44)
for (let x of [-1.26, 1.26]) {
  box(lift, teal, x, 0.67, 0, 0.16, 1.3, 2.42)
  box(lift, gold, x, 1.34, 0, 0.2, 0.1, 2.44)
}
bake(lift)
for (let x of [6.3, 11.7])
  for (let z of [6.7, 9.3]) rod(fixed, wood, [x, 0, z], [x, 3.85, 8], 0.27)
box(fixed, wood, 9, 3.84, 8, 6, 0.28, 0.28)
export const swings = [7.8, 10.2].map((x) => {
  const g = group(scene, x, 3.8, 8)
  for (let i of [-0.68, 0.68]) box(g, 0xd78c3c, i, -1.52, 0, 0.055, 3.05, 0.055)
  box(g, teal, 0, -3.06, 0, 1.56, 0.18, 0.69)
  return bake(g)
})
export const plots: T.Group[] = []
for (let i = 0; i < 6; i++) {
  const x = -15 + (i % 3) * 2,
    z = 16 + Math.floor(i / 3) * 2
  box(fixed, 0x925136, x, 0.093, z, 1.85, 0.17, 1.8)
  for (let k of [-0.62, 0, 0.62])
    box(fixed, 0xb66a3d, x + k, 0.19, z, 0.44, 0.1, 1.75)
  const g = group(scene, x, 0.2, z)
  for (let j of [-0.44, 0.44])
    for (let k of [-0.44, 0.44]) {
      dot(g, 0x539932, j, 0.42, k, 0.62, 0.76, 0.67)
      dot(g, red, j + 0.1, 0.7, k, 0.46)
      dot(g, 0x458848, j + 0.1, 0.95, k, 0.34, 0.12, 0.32)
    }
  plots.push(bake(g))
}
const clouds = group(scene)
for (let i = 0; i < 19; i++) {
  const x = 58 * sin(i * 2.4),
    z = 58 * cos(i * 2.4),
    y = 10 + rnd() * 16
  for (let j = -2; j <= 2; j++)
    soft(
      clouds,
      0xffffff,
      x + j * 3,
      y + 2.6 - Math.abs(j) * 1.25,
      z,
      8,
      5 + rnd() * 3,
      6,
    )
}
bake(clouds)
clouds.children[0].userData.fixed = true
const batches = new Map<T.BufferGeometry, T.Mesh[]>()
fixed.updateMatrixWorld()
fixed.traverse((m) => {
  if (m instanceof T.Mesh) {
    if (!batches.has(m.geometry)) batches.set(m.geometry, [])
    batches.get(m.geometry)!.push(m)
  }
})
for (let [geo, items] of batches) {
  const instance = new T.InstancedMesh(geo, mat, items.length)
  items.forEach((m, i) => {
    instance.setMatrixAt(i, m.matrixWorld)
    instance.setColorAt(i, (m.material as T.MeshStandardMaterial).color)
  })
  scene.add(instance)
}
scene.remove(fixed)
export function draw(t: number) {
  rotor.rotation.z = t * 0.38
  clouds.rotation.y = t * 0.004
  sky.position.copy(cam.position)
  renderer.render(scene, cam)
}
function shadow(p: T.Group, w: number, d: number) {
  const m = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({
      color: software ? 0x698f39 : 0x384021,
      opacity: 0.25,
      transparent: true,
      depthWrite: false,
    }),
  )
  m.rotation.x = -PI / 2
  m.scale.set(w, d, 1)
  m.position.y = 0.065
  p.add(m)
  return m
}
function avatar(girl: boolean) {
  const root = group(scene),
    body = group(root),
    torso = group(body),
    legs = [],
    arms = []
  const skin = 0xf5ab75,
    hair = girl ? 0x542733 : 0x342436,
    coat = girl ? 0xf75c67 : 0x238ea5,
    hat = girl ? 0xffce6b : 0xec5938
  shadow(root, 0.57, 0.37)
  soft(torso, coat, 0, 1, 0, 0.86, 0.89, 0.58)
  soft(torso, skin, 0, 1.69, 0, 1.03, 1.04, 0.95)
  soft(torso, hair, 0, 1.89, -0.083, 1.13, 0.97, 1.06)
  soft(torso, hair, -0.2, 1.99, 0.28, 0.69, 0.32, 0.39).rotation.z = 0.35
  for (let i of [-1, 1]) {
    soft(torso, skin, i * 0.505, 1.62, 0, 0.18, 0.24, 0.15)
    soft(torso, ink, i * 0.205, 1.69, 0.444, 0.079, 0.15, 0.059)
    soft(torso, 0xf17f6c, i * 0.308, 1.56, 0.364, 0.149, 0.077, 0.088)
    if (girl) {
      soft(torso, hair, i * 0.41, 1.55, -0.2, 0.41, 1.18, 0.65)
      soft(torso, hat, i * 0.48, 1.35, 0.05, 0.18)
    }
    const arm = group(body, i * 0.397, 1.24, 0)
    soft(arm, coat, 0, -0.19, 0, 0.26, 0.61, 0.3)
    soft(arm, skin, 0, -0.47, 0.01, 0.245, 0.29, 0.27)
    arms.push(bake(arm))
    const leg = group(body, i * 0.19, 0.69, 0)
    soft(leg, 0x30415d, 0, -0.26, 0, 0.32, 0.66, 0.36)
    soft(leg, cream, 0, -0.53, 0.09, 0.37, 0.28, 0.55)
    box(leg, wood, 0, -0.63, 0.08, 0.34, 0.085, 0.46)
    legs.push(bake(leg))
  }
  rod(torso, wood, [-0.08, 1.51, 0.444], [0, 1.47, 0.44], 0.024)
  rod(torso, wood, [0.08, 1.51, 0.444], [0, 1.47, 0.44], 0.024)
  if (girl) {
    mesh(torso, pipe, hat, 0, 2.08, 0, 1.49, 0.081, 1.49)
    mesh(torso, pipe, hat, 0, 2.24, 0, 1.02, 0.32, 1.02)
    mesh(torso, pipe, red, 0, 2.16, 0, 1.03, 0.125, 1.03)
    soft(torso, red, 0.45, 2.17, -0.24, 0.38, 0.26, 0.23)
    mesh(
      torso,
      new T.CylinderGeometry(0.34, 0.5, 0.37, 12),
      coat,
      0,
      0.8,
      0,
      1,
      1,
      1,
    )
  } else {
    soft(torso, hat, 0, 2.15, 0, 1.18, 0.7, 1.12)
    soft(torso, hat, 0, 2.075, 0.48, 1.14, 0.117, 0.8)
    dot(torso, cream, 0, 2.45, 0, 0.14)
    soft(torso, cream, 0, 2.18, 0.542, 0.22, 0.21, 0.043)
  }
  soft(torso, girl ? teal : 0xf69729, 0, 1.01, -0.32, 0.7, 0.8, 0.39)
  box(torso, girl ? 0x53b8b2 : 0xffb541, 0, 0.94, -0.502, 0.46, 0.32, 0.1)
  box(torso, wood, 0, 1.09, -0.556, 0.12, 0.16, 0.04)
  bake(torso)
  return { root, body, arms, legs, torso }
}
export const people = [avatar(false), avatar(true)]
export const dog = group(scene),
  tail = group(dog, 0, 0.57, -0.44)
const fur = group(dog),
  tan = 0xdd8536
soft(fur, tan, 0, 0.47, 0, 0.65, 0.6, 1.04)
soft(fur, cream, 0, 0.37, 0.15, 0.54, 0.5, 0.78)
soft(fur, tan, 0, 0.92, 0.41, 0.84, 0.8, 0.79)
soft(fur, cream, 0, 0.825, 0.7, 0.57, 0.37, 0.38)
soft(fur, ink, 0, 0.88, 0.869, 0.16, 0.125, 0.13)
for (let i of [-1, 1]) {
  mesh(fur, cone, tan, i * 0.278, 1.31, 0.35, 0.34, 0.49, 0.35).rotation.z =
    -i * 0.22
  soft(fur, ink, i * 0.2, 1, 0.746, 0.084, 0.11, 0.08)
  for (let z of [-0.32, 0.32])
    soft(fur, cream, i * 0.2, 0.22, z, 0.19, 0.41, 0.22)
}
mesh(fur, pipe, red, 0, 0.651, 0.31, 0.63, 0.107, 0.62)
bake(fur)
soft(tail, cream, 0, 0.18, -0.18, 0.22, 0.61, 0.25).rotation.x = -0.72
shadow(dog, 0.4, 0.53)
export const cars = [false, true].map((bike) => {
  const root = group(scene),
    g = group(root)
  for (let z of [-1, 1])
    for (let i of bike ? [0] : [-1, 1]) {
      const x = i * 0.97
      mesh(
        g,
        pipe,
        ink,
        x,
        0.48,
        z * (bike ? 0.91 : 1.14),
        0.89,
        bike ? 0.26 : 0.42,
        0.89,
      ).rotation.z = PI / 2
      mesh(
        g,
        pipe,
        cream,
        x,
        0.48,
        z * (bike ? 0.91 : 1.14),
        0.52,
        bike ? 0.28 : 0.45,
        0.52,
      ).rotation.z = PI / 2
    }
  if (bike) {
    box(g, teal, 0, 0.72, 0, 0.49, 0.56, 1.47)
    box(g, ink, 0, 1.02, -0.12, 0.52, 0.19, 1.39)
    rod(g, ink, [0, 0.5, 0.91], [0, 1.44, 0.59], 0.15)
    box(g, ink, 0, 1.4, 0.6, 1.1, 0.1, 0.11)
    soft(g, cream, 0, 1.16, 0.92, 0.37)
  } else {
    box(g, red, 0, 0.78, 0, 2.13, 0.69, 3.87)
    box(g, cream, 0, 0.52, 0, 2.14, 0.21, 4.04)
    box(g, red, 0, 1.16, 1.34, 2.09, 0.34, 1.18)
    box(g, red, 0, 1.16, -1.44, 2.09, 0.38, 0.99)
    for (let i of [-1, 1]) {
      box(g, red, i, 1.18, 0, 0.15, 0.36, 2.5)
      box(g, 0xf1b36b, i * 0.46, 1.36, -0.64, 0.8, 0.9, 0.24)
      soft(g, 0xfffcaa, i * 0.73, 0.97, 1.94, 0.44, 0.44, 0.12)
      box(g, 0xffb32d, i * 0.8, 1, -1.94, 0.32, 0.21, 0.09)
    }
    box(g, ink, 0, 0.87, 1.95, 0.78, 0.21, 0.08)
    box(g, cream, 0, 1.85, 0.78, 2.11, 0.06, 0.08)
    for (let i of [-1, 1]) box(g, cream, i, 1.53, 0.78, 0.074, 0.66, 0.08)
  }
  bake(g)
  shadow(root, bike ? 0.5 : 1.38, bike ? 1.3 : 2.38)
  return root
})
