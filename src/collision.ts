export const solids: number[][] = []
export function block(x: number, z: number, w: number, d: number) {
  solids.push([x, z, w / 2, d / 2])
}
export function free(x: number, z: number, r = 0.32) {
  return (
    Math.abs(x) < 32 - r &&
    Math.abs(z) < 30 - r &&
    ((x / (10.6 + r)) ** 2 + ((z + 6) / (7.2 + r)) ** 2 > 1 ||
      (Math.abs(x) < 1.6 - r && z > -3.2 + r)) &&
    !solids.some(
      ([a, b, w, d]) => Math.abs(a - x) < w + r && Math.abs(b - z) < d + r,
    )
  )
}
