import { clamp, Genome, mix } from './genome'
export type Mode = 'Organic' | 'Crystal' | 'Energy'
export interface Settings {
  mode: Mode
  twist: number
  complexity: number
  energy: number
  palette: number
  seed: number
}
export const initial = (): Settings => ({
  mode: 'Organic',
  twist: 0.56,
  complexity: 0.48,
  energy: 0.7,
  palette: 0,
  seed: 48,
})
export function mutate(p: Settings): Settings {
  let seed = p.seed >>> 0
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  return {
    ...p,
    twist: rand(),
    complexity: rand(),
    energy: 0.25 + 0.75 * rand(),
    palette: Math.floor(rand() * 3),
    seed,
  }
}
export function surface(g: Genome, p: Settings) {
  const crystal = p.mode === 'Crystal',
    energy = p.mode === 'Energy'
  const rows = crystal ? 42 : g.levels.length,
    sides = crystal ? 8 : 32
  const caps = rows * sides,
    vertices = new Float32Array((caps + 2) * 3),
    uv = new Float32Array((caps + 2) * 2)
  const normals = new Float32Array(vertices.length),
    indices = new Uint16Array(rows * sides * 6)
  const phase = ((p.seed % 997) / 997) * Math.PI * 2,
    lobes = 2 + Math.round(4 * p.complexity)
  let turn = phase,
    cursor = 0
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  function vertex(
    i: number,
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
  ) {
    vertices.set([x, y, z], 3 * i)
    uv.set([u, v], 2 * i)
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], vertices[3 * i + k])
      high[k] = Math.max(high[k], vertices[3 * i + k])
    }
  }
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1),
      k = Math.round(t * (g.levels.length - 1)),
      a = g.levels[k],
      h = g.tones[k] ?? 0.25
    const end = 0.04 + 0.96 * Math.pow(Math.sin(t * Math.PI), 0.62)
    turn += ((0.25 + p.twist * 2) * (energy ? 13 : 5) * (0.45 + h)) / (rows - 1)
    const cx = (energy ? 0.47 : 0.26) * Math.cos(turn + t * 2) * end
    const cz = 0.24 * Math.sin(turn + 6 * t) * end
    const y = (t - 0.5) * (2.1 + 0.35 * clamp(g.duration / 10))
    const radius = end * (0.18 + a * (0.36 + 0.52 * p.energy))
    for (let j = 0; j < sides; j++) {
      const theta = (j * 2 * Math.PI) / sides
      const rib = Math.cos(lobes * theta + 2 * t + phase)
      const ridge = Math.cos(t * Math.PI * (10 + 18 * p.complexity) + theta * 2)
      const deform =
        1 +
        (0.16 + 0.22 * p.complexity) * rib +
        (crystal ? 0.16 : 0.055) * ridge
      const x = radius * deform * Math.cos(theta) * (energy ? 1.15 : 1)
      const z = radius * deform * Math.sin(theta) * (energy ? 0.3 : 0.74)
      vertex(
        r * sides + j,
        cx + x * Math.cos(turn) - z * Math.sin(turn),
        y + 0.09 * end * Math.sin(theta * 2 + turn),
        cz + x * Math.sin(turn) + z * Math.cos(turn),
        j / sides,
        t,
      )
    }
    if (r === 0 || r === rows - 1) vertex(caps + (r ? 1 : 0), cx, y, cz, 0.5, t)
  }
  function triangle(a: number, b: number, c: number) {
    indices.set([a, b, c], cursor)
    cursor += 3
    const u = a * 3,
      v = b * 3,
      w = c * 3
    const ax = vertices[v] - vertices[u],
      ay = vertices[v + 1] - vertices[u + 1],
      az = vertices[v + 2] - vertices[u + 2]
    const bx = vertices[w] - vertices[u],
      by = vertices[w + 1] - vertices[u + 1],
      bz = vertices[w + 2] - vertices[u + 2]
    for (const i of [u, v, w]) {
      normals[i] += ay * bz - az * by
      normals[i + 1] += az * bx - ax * bz
      normals[i + 2] += ax * by - ay * bx
    }
  }
  for (let j = 0; j < sides; j++) {
    const n = (j + 1) % sides
    triangle(caps, j, n)
    triangle(caps + 1, caps - sides + n, caps - sides + j)
    for (let r = 0; r < rows - 1; r++) {
      const a = r * sides + j,
        b = r * sides + n
      triangle(a, a + sides, b)
      triangle(b, a + sides, b + sides)
    }
  }
  const mid = low.map((v, i) => mix(v, high[i], 0.5))
  let maxRadius = 0
  for (let i = 0; i < vertices.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1
    for (let k = 0; k < 3; k++) {
      vertices[i + k] -= mid[k]
      normals[i + k] /= len
    }
    maxRadius = Math.max(
      maxRadius,
      Math.hypot(vertices[i], vertices[i + 1], vertices[i + 2]),
    )
  }
  for (let i = 0; i < vertices.length; i++) vertices[i] /= maxRadius
  return { vertices, normals, indices, uv }
}
