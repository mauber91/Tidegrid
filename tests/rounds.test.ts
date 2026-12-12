import test from 'node:test'
import assert from 'node:assert/strict'
import { seat, planning, lock, advance, settle, targets, quote } from '../packages/simulation/index.ts'
import { botDraft } from '../packages/content/index.ts'
import { TICKS, emptyDraft, type Draft } from '../packages/shared/index.ts'

test('one sender per defender across all 120 multiplayer survivor sets', () => {
  let checked = 0
  for (let mask = 1; mask < 128; mask++) {
    const seats = Array.from({ length: 7 }, (_, i) => ({ ...seat(String(i)), hp: (mask >> i) & 1 ? 12 : 0 }))
    const alive = seats.flatMap((s, i) => (s.hp ? [i] : []))
    if (alive.length < 2) continue
    const to = targets(seats)
    const battle = lock(
      planning(seats),
      seats.map((s) => ({ towers: [], groups: s.hp ? ['freight'] : [] })),
    )
    for (const [i, s] of seats.entries()) {
      if (!s.hp) {
        assert.equal(to[i], -1)
        assert.equal(battle.lanes[i].pending.length, 0)
        continue
      }
      const target = alive[(alive.indexOf(i) + 1) % alive.length]
      assert.equal(to[i], target)
      const manifest = battle.lanes[target].pending
      assert.equal(manifest.length, 3)
      assert.equal(manifest[2].boat.source, i)
    }
    checked++
  }
  assert.equal(checked, 120)
})

test('last exits are resolved together and paid damage excludes overkill', () => {
  const seats = [seat('West'), seat('East')]
  seats.forEach((s) => (s.hp = 3))
  const drafts: Draft[] = seats.map(() => ({ towers: [], groups: ['freight', 'shoal', 'shoal', 'shoal'] }))
  const b = lock(planning(seats), drafts)
  assert.deepEqual(
    b.lanes[0].pending.map((p) => p.tick),
    [0, 10, 20, 40, 50, 50, 60, 60, 60],
  )
  for (let i = 0; i < TICKS; i++) advance(b)
  const result = settle(b)
  assert.deepEqual(result.winners, [0, 1])
  assert.deepEqual(
    result.seats.map((s) => s.damage),
    [1, 1],
  )
})

test('exact fixture C, live draft immutability and bounded transient effects', () => {
  const a = seat('A'),
    b = seat('B')
  const layout: Draft = {
    towers: [30, 60, 73].map((cell) => ({ cell, kind: 'beacon', tier: 1 })),
    groups: [],
  }
  const game = lock(planning([a, b]), [layout, { towers: [], groups: ['shoal', 'shoal'] }])
  layout.towers[0].cell = 8
  const ticks: number[] = []
  for (let i = 0; i < TICKS; i++) {
    const kills = game.view.lanes[0].kills
    advance(game)
    if (game.view.lanes[0].kills > kills) ticks.push(i)
    assert.ok(game.view.lanes[0].shots.every((s) => i - s.tick < 4))
  }
  assert.deepEqual(ticks, [42, 95, 113, 137, 169, 185])
  assert.equal(game.view.seats[0].towers[0].cell, 30)
})

test('untrusted drafts fail closed and bot groups finish for every supported seat count', () => {
  const s = seat('Test')
  for (const bad of [
    null,
    12,
    {},
    { ...emptyDraft(s), bank: 1000 },
    { towers: [{ cell: 21, kind: 'post', tier: 2 }], groups: [] },
    { towers: [], groups: ['__proto__'] },
  ]) {
    assert.equal(quote(s, bad as Draft).ok, false)
  }
  for (let size = 2; size <= 7; size++) {
    let state = planning(Array.from({ length: size }, (_, i) => seat(String(i), true)))
    for (let round = 1; round <= 16 && state.phase === 'plan'; round++) {
      const b = lock(
        state,
        state.seats.map((s, i) => (s.hp ? botDraft(s, round, i) : emptyDraft(s))),
      )
      for (let i = 0; i < TICKS; i++) advance(b)
      assert.equal(b.void, undefined)
      state = settle(b)
    }
    assert.equal(state.phase, 'finished')
    assert.ok(state.winners.length)
  }
})
