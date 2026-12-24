import * as T from 'three'
// Small CPU depth-buffer renderer for browsers without WebGL2.
// The same perspective camera and geometry feed both renderers.
export class Software {
  domElement = document.createElement('canvas')
  ctx = this.domElement.getContext('2d', { alpha: false })!
  width = 0
  height = 0
  image!: ImageData
  rgb!: Uint32Array
  depth!: Float32Array
  staticRGB!: Uint32Array
  staticZ!: Float32Array
  stamp = ''
  fixed: number[] = []
  dynamic: number[] = []
  setPixelRatio(_: number) {}
  setSize(w: number, h: number) {
    const s = Math.min(1, Math.sqrt(530000 / (w * h)))
    this.width = this.domElement.width = Math.round(w * s)
    this.height = this.domElement.height = Math.round(h * s)
    this.domElement.style.width = w + 'px'
    this.domElement.style.height = h + 'px'
    this.image = this.ctx.createImageData(this.width, this.height)
    this.rgb = new Uint32Array(this.image.data.buffer)
    this.depth = new Float32Array(this.rgb.length)
    this.staticRGB = this.rgb.slice()
    this.staticZ = this.depth.slice()
    this.stamp = ''
  }
  collect(o: T.Mesh, mat: T.Matrix4, tint: T.Color, out: number[]) {
    const geo = o.geometry,
      pos = geo.attributes.position,
      col = geo.attributes.color,
      idx = geo.index
    const pts = [],
      temp = new T.Color(),
      a = new T.Vector3(),
      b = new T.Vector3(),
      norm = new T.Vector3()
    for (let i = 0; i < pos.count; i++)
      pts.push(new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mat))
    const n = idx ? idx.count : pos.count
    for (let j = 0; j < n; j += 3) {
      const i = idx ? idx.getX(j) : j,
        p = pts[i],
        q = pts[idx ? idx.getX(j + 1) : j + 1],
        r = pts[idx ? idx.getX(j + 2) : j + 2]
      norm.crossVectors(a.subVectors(q, p), b.subVectors(r, p)).normalize()
      if (col) temp.fromBufferAttribute(col, i)
      else temp.copy(tint)
      const light = (o.material as T.MeshStandardMaterial)
        .isMeshStandardMaterial
        ? 0.71 +
          0.57 * Math.max(0, 0.48 * norm.x + 0.78 * norm.y + 0.39 * norm.z)
        : 1
      temp.multiplyScalar(light).convertLinearToSRGB()
      out.push(
        p.x,
        p.y,
        p.z,
        q.x,
        q.y,
        q.z,
        r.x,
        r.y,
        r.z,
        Math.min(255, temp.r * 255),
        Math.min(255, temp.g * 255),
        Math.min(255, temp.b * 255),
      )
    }
  }
  render(scene: T.Scene, c: T.PerspectiveCamera) {
    scene.updateMatrixWorld()
    c.updateMatrixWorld()
    const view = c.matrixWorldInverse.elements,
      key = view.join(',')
    const m = new T.Matrix4(),
      color = new T.Color(),
      init = !this.fixed.length
    this.dynamic.length = 0
    scene.traverseVisible((o) => {
      if (!(o instanceof T.Mesh) || o.material.isShaderMaterial) return
      if (o instanceof T.InstancedMesh) {
        if (init)
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, m)
            o.getColorAt(i, color)
            this.collect(o, m, color, this.fixed)
          }
      } else if (o.userData.fixed) {
        if (init) this.collect(o, o.matrixWorld, o.material.color, this.fixed)
      } else this.collect(o, o.matrixWorld, o.material.color, this.dynamic)
    })
    const W = this.width,
      H = this.height,
      F = (H * c.projectionMatrix.elements[5]) / 2
    if (key !== this.stamp) {
      this.stamp = key
      this.depth.fill(0)
      for (let j = 0; j < H; j++) {
        const h = Math.max(
          0,
          Math.min(1, ((H * 0.5 - j) / F + c.matrixWorld.elements[6]) * 1.9),
        )
        this.rgb.fill(
          0xff000000 |
            ((247 + h * 8) << 16) |
            ((239 - 65 * h) << 8) |
            (204 - 148 * h),
          W * j,
          W * (j + 1),
        )
      }
      this.paint(this.fixed, view, F)
      this.staticRGB.set(this.rgb)
      this.staticZ.set(this.depth)
    } else {
      this.rgb.set(this.staticRGB)
      this.depth.set(this.staticZ)
    }
    this.paint(this.dynamic, view, F)
    this.ctx.putImageData(this.image, 0, 0)
  }
  paint(data: number[], v: number[], F: number) {
    const W = this.width,
      H = this.height,
      x = new Float64Array(5),
      y = x.slice(),
      z = x.slice(),
      u = x.slice(),
      b = x.slice(),
      d = x.slice()
    for (let j = 0; j < data.length; j += 12) {
      for (let i = 0; i < 3; i++) {
        const k = j + i * 3,
          X = data[k],
          Y = data[k + 1],
          Z = data[k + 2]
        u[i] = X * v[0] + Y * v[4] + Z * v[8] + v[12]
        b[i] = X * v[1] + Y * v[5] + Z * v[9] + v[13]
        d[i] = -(X * v[2] + Y * v[6] + Z * v[10] + v[14])
      }
      if (d[0] < 0.1 && d[1] < 0.1 && d[2] < 0.1) continue
      let n = 0
      for (let i = 0; i < 3; i++) {
        const k = (i + 1) % 3
        if (d[i] >= 0.1) {
          x[n] = W / 2 + (F * u[i]) / d[i]
          y[n] = H / 2 - (F * b[i]) / d[i]
          z[n++] = 1 / d[i]
        }
        if (d[i] < 0.1 !== d[k] < 0.1) {
          const a = (0.1 - d[i]) / (d[k] - d[i])
          x[n] = W / 2 + F * (u[i] + a * (u[k] - u[i])) * 10
          y[n] = H / 2 - F * (b[i] + a * (b[k] - b[i])) * 10
          z[n++] = 10
        }
      }
      const fog = Math.min(
        0.79,
        (Math.max(0, Math.min(d[0], d[1], d[2])) * 0.012) ** 2,
      )
      const rgb =
        0xff000000 |
        ((data[j + 11] * (1 - fog) + 238 * fog) << 16) |
        ((data[j + 10] * (1 - fog) + 226 * fog) << 8) |
        (data[j + 9] * (1 - fog) + 170 * fog)
      for (let i = 1; i < n - 1; i++) {
        const ax = x[0],
          ay = y[0],
          bx = x[i],
          by = y[i],
          cx = x[i + 1],
          cy = y[i + 1]
        const lo = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
          hi = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx)))
        const top = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
          end = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)))
        if (lo > hi || top > end) continue
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if (Math.abs(area) < 0.001) continue
        const dx = (cy - ay) / area,
          dy = (ax - cx) / area,
          ex = (ay - by) / area,
          ey = (bx - ax) / area
        for (let r = top; r <= end; r++) {
          let s = (lo - ax) * dx + (r - ay) * dy,
            t = (lo - ax) * ex + (r - ay) * ey
          for (
            let a = lo, index = r * W + lo;
            a <= hi;
            a++, index++, s += dx, t += ex
          ) {
            if (s < -0.00001 || t < -0.00001 || s + t > 1.00001) continue
            const depth = z[0] + s * (z[i] - z[0]) + t * (z[i + 1] - z[0])
            if (depth > this.depth[index]) {
              this.depth[index] = depth
              this.rgb[index] = rgb
            }
          }
        }
      }
    }
  }
}
