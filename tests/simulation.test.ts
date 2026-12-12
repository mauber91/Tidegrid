import test from 'node:test'
import assert from 'node:assert/strict'
import { TOWERS, GROUPS, BOATS, hpFor, botDraft } from '../packages/content/index.ts'
import {
  routes,
  quote,
  seat,
  targets,
  planning,
  lock,
  advance,
  settle,
  projected,
} from '../packages/simulation/index.ts'
import { emptyDraft, gateOf, TICKS, MAX_ROUND } from '../packages/shared/index.ts'
import type { Draft, Seat, Tower } from '../packages/shared/index.ts'

const cell = (x: number, y: number) => y * 7 + x
const towers = (coords: number[][], kind: Tower['kind'] = 'beacon'): Tower[] =>
  coords.map(([x, y]) => ({ cell: cell(x!, y!), kind, tier: 1 }))
const opening = {
  A: towers([
    [2, 4],
    [2, 8],
  ]),
  B: towers([
    [2, 4],
    [4, 8],
  ]),
  C: towers([
    [2, 4],
    [4, 8],
    [3, 10],
  ]),
}
const wave: Draft = { towers: [], groups: ['shoal', 'shoal'] }

function referenceRouteLengths(blockedCells: number[]): number[] {
  const exit = 87,
    gates = [1, 5],
    blocked = new Set(blockedCells)
  const d = Array(91).fill(-1) as number[],
    q = [exit]
  d[exit] = 0
  for (let i = 0; i < q.length; i++) {
    const id = q[i]!,
      x = id % 7,
      y = Math.floor(id / 7)
    for (const [nx, ny] of [
      [x, y + 1],
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
    ]) {
      if (nx < 0 || nx > 6 || ny < 0 || ny > 12) continue
      const next = ny * 7 + nx
      if (!blocked.has(next) && d[next] < 0) {
        d[next] = d[id]! + 1
        q.push(next)
      }
    }
  }
  return gates.map((g) => d[g]!)
}

test('content catalog and round scaling match the design ledger', () => {
  assert.deepEqual(Object.keys(TOWERS).sort(), ['beacon', 'chime', 'eddy', 'post'])
  assert.equal(TOWERS.post.cost, 6)
  assert.equal(TOWERS.beacon.cost, 24)
  assert.equal(TOWERS.beacon.range, 2.5)
  assert.equal(TOWERS.beacon.interval, 8)
  assert.equal(TOWERS.beacon.damage, 12)
  assert.equal(TOWERS.beacon.upgrade, 28)
  assert.equal(TOWERS.beacon.damage2, 25)
  assert.equal(TOWERS.chime.cost, 36)
  assert.equal(TOWERS.eddy.cost, 30)
  assert.deepEqual(
    Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, [v.cost, v.bonus, v.count, v.hull]])),
    {
      shoal: [10, 2, 2, 'skiff'],
      sprint: [17, 2, 2, 'glider'],
      freight: [27, 1, 1, 'barge'],
    },
  )
  assert.deepEqual([hpFor('skiff', 1), hpFor('skiff', 8), hpFor('skiff', 16)], [40, 129, 328])
  assert.deepEqual([BOATS.skiff.speed, BOATS.glider.speed, BOATS.barge.loss], [100, 160, 3])
})

test('opening routes are deterministic, reserved rows are rejected, and both gates remain legal', () => {
  const empty = routes([])
  assert.deepEqual(
    empty.map((p) => p.length - 1),
    [14, 14],
  )
  assert.deepEqual(empty[0], [1, 8, 15, 22, 29, 36, 43, 50, 57, 64, 71, 78, 85, 86, 87])
  assert.deepEqual(empty[1], [5, 12, 19, 26, 33, 40, 47, 54, 61, 68, 75, 82, 89, 88, 87])
  for (const t of Object.values(opening)) {
    const baseline = routes(t)
    assert.deepEqual(routes([...t].reverse()), baseline)
    assert.equal(baseline.length, 2)
    for (const path of baseline) {
      assert.equal(path.at(-1), 87)
      assert(path.every((c) => !t.some((x) => x.cell === c)))
      assert(path.length - 1 <= 30)
    }
  }
  assert.throws(() => routes([{ cell: 1, kind: 'beacon', tier: 1 }]), /BAD_CELL/)
  assert.throws(() => routes([{ cell: 87, kind: 'post', tier: 1 }]), /BAD_CELL/)
  assert.throws(
    () =>
      routes([
        { cell: cell(2, 4), kind: 'beacon', tier: 1 },
        { cell: cell(2, 4), kind: 'post', tier: 1 },
      ]),
    /OCCUPIED/,
  )
  assert.throws(
    () =>
      routes(
        towers([
          [0, 4],
          [1, 4],
          [2, 4],
          [3, 4],
          [4, 4],
          [5, 4],
          [6, 4],
        ]),
      ),
    /BLOCKED/,
  )
  const wall = (y: number, x0: number) => Array.from({ length: 6 }, (_, i) => [x0 + i, y])
  assert.throws(
    () => routes(towers([...wall(2, 0), ...wall(4, 1), ...wall(6, 0), ...wall(8, 1)])),
    /TOO_LONG/,
  )
  const exercise = towers([
    ...Array.from({ length: 6 }, (_, i) => [i + 1, 3]),
    ...Array.from({ length: 6 }, (_, i) => [i + 1, 9]),
    ...Array.from({ length: 6 }, (_, i) => [i, 6]),
  ])
  assert.deepEqual(referenceRouteLengths(exercise.map((t) => t.cell)), [28, 32])
  assert.throws(() => routes(exercise), /TOO_LONG/)
})

test('draft quote reconstructs the opening ledger and charges only the final draft', () => {
  const s = seat('Ledger')
  const draft: Draft = { towers: opening.C, groups: ['shoal', 'shoal'] }
  const q = quote(s, draft)
  assert.equal(q.ok, true)
  if (!q.ok) return
  assert.equal(q.remaining, 8)
  assert.equal(q.bonus, 4)
  assert.deepEqual(
    q.paths.map((p) => p.length - 1),
    [14, 14],
  )
  assert.equal(
    quote(s, { towers: opening.C, groups: ['shoal', 'shoal', 'shoal', 'shoal', 'shoal'] }).ok,
    false,
  )
  assert.equal(
    quote(s, { towers: [...opening.C, ...towers([[1, 1]])], groups: ['shoal', 'shoal'] }).ok,
    false,
  )
  assert.equal(quote(s, { towers: [{ cell: 1, kind: 'beacon', tier: 1 }], groups: [] }).ok, false)
  assert.equal(quote(s, { towers: [{ cell: 30, kind: 'beacon', tier: 3 as 1 }], groups: [] }).ok, false)
  assert.equal(quote(s, { towers: opening.C, groups: ['nonsense' as Draft['groups'][number]] }).ok, false)
  assert.equal(s.bank, 100, 'quoting is pure and reserves no real credits')
})

test('selling, upgrades, and income are based on locked investments', () => {
  const s = seat('Build')
  s.towers = [
    { cell: cell(2, 4), kind: 'beacon', tier: 1 },
    { cell: cell(4, 8), kind: 'beacon', tier: 2 },
  ]
  s.bank = 0
  const noChange = quote(s, { towers: s.towers.map((t) => ({ ...t })), groups: [] })
  assert.equal(noChange.ok, true)
  if (noChange.ok) assert.equal(noChange.remaining, 0)
  const soldOne = quote(s, { towers: [s.towers[0]!], groups: [] })
  assert.equal(soldOne.ok, true)
  if (soldOne.ok) assert.equal(soldOne.remaining, 31, 'sale refunds floor(60% of original + upgrade cost)')
  assert.equal(quote(s, { towers: [{ ...s.towers[0]!, tier: 2 }], groups: [] }).ok, true)
  assert.equal(
    quote(s, { towers: [{ ...s.towers[1]!, tier: 1 }], groups: [] }).ok,
    false,
    'existing towers cannot be downgraded',
  )
  assert.equal(
    quote(s, {
      towers: [
        { ...s.towers[1]!, tier: 2 },
        { ...s.towers[1]!, cell: cell(1, 2) },
      ],
      groups: [],
    }).ok,
    false,
    'duplicating a kept tower is invalid',
  )
  const roundOne = seat('Payout')
  roundOne.bank = 8
  roundOne.bonus = 4
  assert.equal(projected(roundOne).bank, 40)
  assert.equal(projected(roundOne).bonus, 4)
  const cap = seat('Cap')
  cap.bank = 100
  cap.bonus = 41
  const clipped = quote(cap, { towers: [], groups: ['shoal'] })
  assert.equal(clipped.ok, true)
  if (clipped.ok) assert.equal(clipped.bonus, 42)
})

test('opening combat fixtures clear the six-boat wave with verified outcomes', () => {
  const expected = { A: [5, 0], B: [1, 1], C: [6, 6] } as const
  for (const [name, layout] of Object.entries(opening)) {
    const outcomes: number[] = []
    for (const gate of [0, 1] as const) {
      const a = seat('Defender'),
        b = seat('Attacker')
      a.towers = layout.map((t) => ({ ...t }))
      const state = planning([a, b], 1)
      state.gate = gate
      const battle = lock(state, [emptyDraft(a), wave])
      assert.equal(battle.view.tick, 0)
      for (let i = 0; i < TICKS; i++) advance(battle)
      assert.equal(battle.view.tick, 440)
      const lane = battle.view.lanes[0]!
      outcomes.push(lane.kills)
      assert.equal(lane.kills + lane.leaks, 6, `${name} gate ${gate} resolves all six boats`)
      assert.equal(lane.boats.length, 0)
      if (name === 'A' && gate === 0) assert.deepEqual(lane.boats, [])
      assert.equal(battle.view.seats[0]!.hp, 12 - lane.loss)
      // A reversed build order produces the same firing sequence because tower order is row-major.
      const reversedState = planning([a, b], 1)
      reversedState.gate = gate
      const reversedBattle = lock(reversedState, [{ towers: [...layout].reverse(), groups: [] }, wave])
      for (let i = 0; i < TICKS; i++) advance(reversedBattle)
      assert.deepEqual(reversedBattle.view.lanes[0], lane)
      const next = settle(battle)
      assert.equal(next.round, state.round + 1)
      assert.equal(next.phase, 'plan')
      assert.equal(state.phase, 'plan', 'locking never mutates the input snapshot')
    }
    assert.deepEqual(outcomes, expected[name as keyof typeof expected])
  }
})

function playBotMatch(): { rounds: number; winners: number[]; seats: Seat[] } {
  let state = planning([seat('Bot A', true), seat('Bot B', true)])
  let rounds = 0
  while (state.phase !== 'finished' && rounds < MAX_ROUND) {
    rounds++
    const drafts = state.seats.map((s, i) => botDraft(s, state.round, i))
    for (let i = 0; i < drafts.length; i++) {
      const q = quote(state.seats[i]!, drafts[i]!)
      assert.equal(q.ok, true, `bot ${i} generates a legal complete draft in round ${state.round}`)
    }
    const battle = lock(state, drafts)
    for (let i = 0; i < TICKS; i++) advance(battle)
    assert.equal(battle.void, undefined, `bot wave resolves by tick 439 in round ${state.round}`)
    state = settle(battle)
  }
  assert.equal(state.phase, 'finished')
  return { rounds, winners: state.winners, seats: state.seats }
}

test('bot matches finish legally and replay deterministically', () => {
  const first = playBotMatch()
  const replay = playBotMatch()
  assert.deepEqual(replay, first)
  assert(first.rounds >= 1 && first.rounds <= MAX_ROUND)
  assert(first.winners.every((i) => i === 0 || i === 1))
  assert(first.seats.every((s) => s.bank >= 0 && s.bonus <= 42))
})

test('planning, gates, targeting, and terminal payout boundaries stay stable', () => {
  const players = [seat('A'), seat('B'), seat('C')]
  assert.deepEqual(targets(players), [1, 2, 0])
  players[1]!.hp = 0
  assert.deepEqual(targets(players), [2, -1, 0])
  players[0]!.hp = 0
  players[2]!.hp = 0
  assert.deepEqual(targets(players), [-1, -1, -1])
  assert.equal(gateOf(1), 0)
  assert.equal(gateOf(2), 1)
  const state = planning([seat('A'), seat('B')], MAX_ROUND)
  assert.equal(state.tick, 0)
  assert.deepEqual(state.lanes, [])
  const battle = lock(state, [emptyDraft(state.seats[0]!), emptyDraft(state.seats[1]!)])
  for (let i = 0; i < TICKS; i++) advance(battle)
  const final = settle(battle)
  assert.equal(final.phase, 'finished')
  assert.equal(final.round, MAX_ROUND)
})
