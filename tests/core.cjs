const assert = require('node:assert/strict')
const path = require('node:path')
const { demo, analyze, fuse } = require(
  path.resolve(process.argv[2], 'genome.js'),
)
const { surface, initial, mutate } = require(
  path.resolve(process.argv[2], 'surface.js'),
)
const a = demo(0),
  b = demo(1)
for (const [frames, duration] of [
  [[], 1],
  [[{ time: 0, amplitude: 0, pitch: 0 }], 2],
  [[{ time: 0, amplitude: 1, pitch: 60 }], 0.1],
])
  assert.throws(() => analyze(frames, duration))
for (const gain of [0.01, 1]) {
  const g = analyze(
    [
      { time: 0, amplitude: 0, pitch: null },
      { time: 10, amplitude: gain, pitch: 1e4 },
    ],
    10,
  )
  assert.equal(g.levels.length, 128)
  assert.ok(g.levels.at(-1) > g.levels[0])
  assert.ok(g.levels.every((x) => x >= 0 && x <= 1))
  assert.equal(g.tones[0], null)
  assert.equal(g.tones.at(-1), 1)
}
assert.deepEqual(fuse(a, b, 0), a)
assert.deepEqual(fuse(a, b, 1), b)
const hybrid = fuse(a, b, 0.5)
assert.equal(hybrid.duration, (a.duration + b.duration) / 2)
assert.equal(hybrid.tones[12], a.tones[12])
assert.equal(hybrid.levels[12], (a.levels[12] + b.levels[12]) / 2)
for (const mode of ['Organic', 'Crystal', 'Energy']) {
  const p = { ...initial(), mode },
    m = surface(a, p)
  assert.deepEqual(m, surface(JSON.parse(JSON.stringify(a)), p))
  assert.notDeepEqual(m.vertices, surface(b, p).vertices)
  assert.notDeepEqual(m.vertices, surface(a, mutate(p)).vertices)
  const edges = new Map()
  for (let i = 0; i < m.indices.length; i += 3) {
    const tri = Array.from(m.indices.slice(i, i + 3))
    for (let j = 0; j < 3; j++) {
      const x = tri[j],
        y = tri[(j + 1) % 3]
      assert.ok(x < m.vertices.length / 3)
      const key = Math.min(x, y) + ',' + Math.max(x, y)
      edges.set(key, (edges.get(key) || 0) + (x < y ? 1 : -1))
    }
  }
  assert.ok([...edges.values()].every((x) => x === 0))
  for (let i = 0; i < m.vertices.length; i += 3) {
    assert.ok(Math.hypot(...m.vertices.slice(i, i + 3)) < 1.00001)
    assert.ok(Math.abs(1 - Math.hypot(...m.normals.slice(i, i + 3))) < 0.00001)
  }
}
console.log(
  'Passed analysis, interpolation, fusion endpoints, null pitch, deterministic meshes, winding, bounds and normals.',
)
