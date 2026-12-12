// Tidegrid · reference fixtures for the opening wave. Run with node tidegrid-check.mjs
// No networking or graphics. Import the functions into tests, or port the assertions to Vitest.
import assert from 'node:assert/strict'
const W = 7,
  H = 13,
  exit = 87,
  gates = [1, 5]
const cell = (x, y) => y * W + x
const xy = (id) => [id % W, Math.floor(id / W)]
function neighbors(id) {
  const [x, y] = xy(id)
  return [
    [x, y + 1],
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
  ]
    .filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < H)
    .map(([a, b]) => cell(a, b))
}
export function routes(coords) {
  const blocked = new Set()
  for (const [x, y] of coords) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= W || y < 1 || y >= H - 1)
      throw Error('BAD_CELL')
    const id = cell(x, y)
    if (blocked.has(id)) throw Error('OCCUPIED')
    blocked.add(id)
  }
  const dist = new Int16Array(W * H).fill(-1),
    queue = [exit]
  dist[exit] = 0
  for (let i = 0; i < queue.length; i++) {
    const u = queue[i]
    for (const v of neighbors(u))
      if (!blocked.has(v) && dist[v] < 0) {
        dist[v] = dist[u] + 1
        queue.push(v)
      }
  }
  return gates.map((g) => {
    if (dist[g] < 0) throw Error('BLOCKED')
    if (dist[g] > 30) throw Error('TOO_LONG')
    const path = [g]
    for (let u = g; u !== exit;) {
      u = neighbors(u).find((v) => dist[v] === dist[u] - 1)
      path.push(u)
    }
    return path
  })
}
// Only tier-one Beacons and unscaled Skiffs. Ticks below are relative to combat start.
export function trial(coords, gateIndex, spawns = [0, 10, 20, 30, 40, 50]) {
  const path = routes(coords)[gateIndex],
    length = path.length - 1
  const towers = coords.map(([x, y]) => ({ x, y, next: 0 })).sort((a, b) => a.y - b.y || a.x - b.x)
  let hits = 0
  const living = new Map(),
    kills = [],
    leaks = []
  for (let t = 0; t < 440; t++) {
    spawns.forEach((at, id) => {
      if (at === t) living.set(id, { id, z: 0, hp: 40 })
    })
    for (const tower of towers) {
      if (tower.next > t) continue
      let best
      for (const a of living.values()) {
        const i = Math.floor(a.z / 1000),
          f = a.z % 1000
        const [x, y] = xy(path[i]),
          [nx, ny] = xy(path[i + 1])
        const dx = (x - tower.x) * 1000 + (nx - x) * f,
          dy = (y - tower.y) * 1000 + (ny - y) * f
        if (dx * dx + dy * dy > 2500 * 2500) continue
        if (!best || a.z > best.z || (a.z === best.z && a.id < best.id)) best = a
      }
      if (!best) continue
      hits++
      tower.next = t + 8
      best.hp -= 12
      if (best.hp <= 0) {
        kills.push([best.id, t])
        living.delete(best.id)
      }
    }
    for (const a of living.values()) {
      a.z += 100
      if (a.z >= length * 1000) {
        leaks.push([a.id, t, a.hp])
        living.delete(a.id)
      }
    }
  }
  assert.equal(living.size, 0)
  return { length, hits, kills, leaks }
}
const A = [
    [2, 4],
    [2, 8],
  ],
  B = [
    [2, 4],
    [4, 8],
  ],
  C = [...B, [3, 10]]
assert.deepEqual(
  routes([]).map((p) => p.length - 1),
  [14, 14],
)
assert.throws(() => routes([[1, 0]]), /BAD_CELL/)
assert.throws(
  () =>
    routes([
      [1, 3],
      [1, 3],
    ]),
  /OCCUPIED/,
)
assert.throws(() => routes(Array.from({ length: 7 }, (_, x) => [x, 4])), /BLOCKED/)
const wall = (y, offset) => Array.from({ length: 6 }, (_, x) => [x + offset, y])
assert.throws(() => routes([...wall(2, 0), ...wall(4, 1), ...wall(6, 0), ...wall(8, 1)]), /TOO_LONG/)
assert.deepEqual(trial(A, 0).leaks, [[5, 189, 4]])
assert.deepEqual(
  trial(C, 0).kills.map((k) => k[1]),
  [42, 95, 113, 137, 169, 185],
)
for (const [name, layout, expected] of [
  ['A', A, [5, 0]],
  ['B', B, [1, 1]],
  ['C', C, [6, 6]],
]) {
  for (const gate of [0, 1]) {
    const r = trial(layout, gate)
    assert.equal(r.kills.length, expected[gate])
    assert.equal(r.kills.length + r.leaks.length, 6)
    assert.deepEqual(trial([...layout].reverse(), gate), r)
    console.log(name, gate ? 'east' : 'west', JSON.stringify(r))
  }
}
assert.equal(60 + Math.ceil(30000 / 80), 435)
console.log('All reference checks passed.')

// Exhaustive search over all two-Beacon openings under this one unscaled wave.
if (process.argv.includes('--sweep')) {
  const counts = Array(7).fill(0),
    examples = []
  for (let i = 7; i < 84; i++)
    for (let j = i + 1; j < 84; j++) {
      const pair = [xy(i), xy(j)]
      const guaranteed = Math.min(trial(pair, 0).kills.length, trial(pair, 1).kills.length)
      counts[guaranteed]++
      if (guaranteed === 6 && examples.length < 3) examples.push(pair)
    }
  assert.deepEqual(counts, [1056, 1444, 359, 33, 23, 8, 3])
  assert.deepEqual(examples, [
    [
      [3, 8],
      [3, 10],
    ],
    [
      [3, 9],
      [3, 10],
    ],
    [
      [3, 10],
      [3, 11],
    ],
  ])
  console.log('Both-gate minimum kills, indexed 0 to 6:', counts)
  console.log('First perfect placements:', JSON.stringify(examples))
}
