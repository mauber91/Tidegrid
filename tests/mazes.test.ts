import test from 'node:test'
import assert from 'node:assert/strict'
import { wideOpening, botDraft } from '../packages/content/index.ts'
import {
  routes,
  seat,
  lock,
  advance,
  settle,
  planning,
  quote,
  extraSkiffs,
} from '../packages/simulation/index.ts'
import type { Tower } from '../packages/shared/index.ts'

const captain = () => ({ ...seat('Captain'), arena: 'wide' as const, bank: 240 })
const wall = (row: number, start: number, n: number): Tower[] =>
  Array.from({ length: n }, (_, i) => ({ cell: row * 15 + start + i, kind: 'post', tier: 1 }))

test('wide zigzag leaves 30 credits and keeps two longer routes open', () => {
  const towers = wideOpening()
  const result = quote(captain(), { towers, groups: [] })
  assert.ok(result.ok)
  assert.equal(result.remaining, 30)
  assert.deepEqual(
    result.paths.map((path) => path.length - 1),
    [52, 44],
  )
  for (const path of result.paths) {
    assert.equal(path.at(-1), 367)
    assert.ok(path.every((c) => !towers.some((t) => t.cell === c)))
  }
  assert.throws(() => routes(wall(6, 0, 15), 'wide'), /BLOCKED/)
  assert.throws(() => routes(wall(24, 1, 1), 'wide'), /BAD_CELL/)
  assert.equal(extraSkiffs('wide', 52, 1), 0)
  assert.equal(extraSkiffs('wide', 43, 2), 0)
  assert.equal(extraSkiffs('wide', 44, 2), 1)
  assert.equal(extraSkiffs('wide', 140, 2), 3)
})

test('a long winding route resolves even when the last boat is still afloat at tick 440', () => {
  const towers = [...wall(5, 0, 13), ...wall(10, 2, 13), ...wall(17, 0, 14)]
  const battle = lock(planning([captain(), captain()], 2), [
    { towers, groups: [] },
    { towers: [], groups: ['freight'] },
  ])
  const lane = battle.lanes[0]
  assert.equal(lane.pending.length, 3 + extraSkiffs('wide', lane.path.length - 1, 2))
  const count = lane.pending.length
  for (let i = 0; i < 440; i++) advance(battle)
  assert.ok(lane.boats.length > 0)
  while (battle.view.tick < battle.view.waveTicks!) advance(battle)
  assert.equal(lane.leaks, count)
  assert.equal(battle.void, undefined)
  assert.equal(settle(battle).round, 3)
})

test('seven wide-board bots finish a match without stalled or invalid drafts', () => {
  let state = planning(Array.from({ length: 7 }, () => ({ ...captain(), bot: true })))
  for (let i = 0; i < 16 && state.phase !== 'finished'; i++) {
    const battle = lock(
      state,
      state.seats.map((s, index) =>
        s.hp ? botDraft(s, state.round, index) : { towers: s.towers, groups: [] },
      ),
    )
    while (battle.view.tick < battle.view.waveTicks!) advance(battle)
    assert.equal(battle.void, undefined)
    state = settle(battle)
  }
  assert.equal(state.phase, 'finished')
})
