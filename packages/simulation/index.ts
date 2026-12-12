import { BOATS, GROUPS, TOWERS, hpFor } from '../content/index.ts'
import {
  boardSize,
  type Arena,
  gateOf,
  MAX_ROUND,
  TICKS,
  type Boat,
  type Draft,
  type Hull,
  type Lane,
  type Quote,
  type Routes,
  type Seat,
  type Snapshot,
  type Tower,
} from '../shared/index.ts'

// Offline arenas can extend the wave clock. Room matches keep their fixed deadline.
export const extraSkiffs = (arena: Arena | undefined, steps: number, round: number) =>
  round < 2 || !arena || arena === 'lab'
    ? 0
    : Math.min(3, Math.max(0, Math.floor((steps - boardSize(arena).straight) / 16)))
const own = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const cloneTowers = (t: Tower[]) => t.map((x) => ({ ...x }))
const fail = (error: string): Quote => ({ ok: false, error })

function neighbors(id: number, W: number, H: number): number[] {
  const x = id % W,
    y = Math.floor(id / W)
  return [
    [x, y + 1],
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
  ]
    .filter(([a, b]) => a! >= 0 && a! < W && b! >= 0 && b! < H)
    .map(([a, b]) => b! * W + a!)
}

export function routes(towers: Tower[], arena?: Arena): Routes {
  const { cols: W, rows: H, exit: EXIT, gates: GATES } = boardSize(arena)
  if (!Array.isArray(towers)) throw Error('BAD_TOWERS')
  const blocked = new Set<number>()
  for (const t of towers) {
    if (
      !own(t) ||
      !Number.isInteger(t.cell) ||
      t.cell < 0 ||
      t.cell >= W * H ||
      Math.floor(t.cell / W) === 0 ||
      Math.floor(t.cell / W) === H - 1
    )
      throw Error('BAD_CELL')
    if (blocked.has(t.cell)) throw Error('OCCUPIED')
    blocked.add(t.cell)
  }
  const dist = new Int16Array(W * H).fill(-1),
    q = [EXIT]
  dist[EXIT] = 0
  for (let i = 0; i < q.length; i++)
    for (const n of neighbors(q[i]!, W, H))
      if (!blocked.has(n) && dist[n] < 0) {
        dist[n] = dist[q[i]!]! + 1
        q.push(n)
      }
  return GATES.map((g) => {
    if (dist[g]! < 0) throw Error('BLOCKED')
    if (!arena && dist[g]! > 30) throw Error('TOO_LONG')
    const path = [g]
    for (let u = g; u !== EXIT;) {
      const n = neighbors(u, W, H).find((v) => dist[v] === dist[u]! - 1)
      if (n === undefined) throw Error('BLOCKED')
      path.push(n)
      u = n
    }
    return path
  }) as Routes
}

function validTower(t: unknown): t is Tower {
  return (
    own(t) &&
    Object.keys(t).length === 3 &&
    Object.keys(t).every((k) => ['cell', 'kind', 'tier'].includes(k)) &&
    Number.isInteger(t.cell) &&
    (t.kind === 'post' || t.kind === 'beacon' || t.kind === 'chime' || t.kind === 'eddy') &&
    (t.tier === 1 || t.tier === 2)
  )
}

export function quote(seat: Seat, input: Draft): Quote {
  try {
    if (
      !own(input) ||
      Object.keys(input).length !== 2 ||
      !Object.keys(input).every((k) => k === 'towers' || k === 'groups')
    )
      return fail('BAD_DRAFT')
    const d = input as unknown as Draft
    const { cols: W, rows: H } = boardSize(seat.arena)
    if (
      !Array.isArray(d.towers) ||
      d.towers.length > W * (H - 2) ||
      !Array.isArray(d.groups) ||
      d.groups.length > 4
    )
      return fail('LIMIT')
    if (
      !Array.isArray(seat.towers) ||
      !Number.isFinite(seat.bank) ||
      !Number.isFinite(seat.bonus) ||
      seat.bank < 0 ||
      seat.bonus < 0
    )
      return fail('BAD_SEAT')
    if (!d.towers.every(validTower) || d.towers.some((t) => t.kind === 'post' && t.tier === 2))
      return fail('BAD_TOWER')
    if (!d.groups.every((g) => g === 'shoal' || g === 'sprint' || g === 'freight')) return fail('BAD_GROUP')
    const cells = new Set<number>()
    for (const t of d.towers) {
      if (t.cell < 0 || t.cell >= W * H || Math.floor(t.cell / W) === 0 || Math.floor(t.cell / W) === H - 1)
        return fail('BAD_CELL')
      if (cells.has(t.cell)) return fail('OCCUPIED')
      cells.add(t.cell)
    }
    const paths = routes(d.towers, seat.arena)
    const oldByKey = new Map(seat.towers.map((t) => [`${t.cell}:${t.kind}`, t]))
    const nextByKey = new Map(d.towers.map((t) => [`${t.cell}:${t.kind}`, t]))
    let credit = seat.bank
    // Refund removed previously locked towers at 60% of total invested cost.
    for (const old of seat.towers)
      if (!nextByKey.has(`${old.cell}:${old.kind}`)) {
        const c = TOWERS[old.kind]
        credit += Math.floor((c.cost + (old.tier === 2 ? c.upgrade : 0)) * 0.6)
      }
    for (const t of d.towers) {
      const old = oldByKey.get(`${t.cell}:${t.kind}`),
        card = TOWERS[t.kind]
      if (old && t.tier < old.tier) return fail('DOWNGRADE')
      if (old && t.tier === 2 && old.tier === 1) credit -= card.upgrade
      else if (!old) credit -= card.cost + (t.tier === 2 ? card.upgrade : 0)
    }
    let bonus = seat.bonus
    for (const g of d.groups) {
      const c = GROUPS[g]
      credit -= c.cost
      bonus = Math.min(42, bonus + c.bonus)
    }
    if (credit < 0) return fail('INSUFFICIENT_FUNDS')
    return { ok: true, remaining: credit, bonus, paths }
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'INVALID')
  }
}

export function seat(name: string, bot = false): Seat {
  return { name: String(name).slice(0, 32), hp: 12, bank: 100, bonus: 0, towers: [], damage: 0, bot }
}

export function targets(seats: Seat[]): number[] {
  const alive = seats.map((s, i) => (s.hp > 0 ? i : -1)).filter((i) => i >= 0)
  return seats.map((s, i) =>
    s.hp <= 0 || alive.length < 2 ? -1 : alive[(alive.indexOf(i) + 1) % alive.length]!,
  )
}

export function planning(seats: Seat[], round = 1): Snapshot {
  return {
    phase: 'plan',
    round,
    tick: 0,
    gate: gateOf(round),
    seats: seats.map((s) => ({ ...s, towers: cloneTowers(s.towers) })),
    lanes: [],
    winners: [],
    targets: targets(seats),
  }
}

type RuntimeBoat = Boat & {
  speed: number
  lossValue: number
  paid: boolean
  attacker: number
  manifest: number
}
type RuntimeLane = {
  path: number[]
  boats: RuntimeBoat[]
  shots: Lane['shots']
  kills: number
  leaks: number
  loss: number
  ready: Map<number, number>
  pending: { tick: number; boat: RuntimeBoat }[]
  sourceDamage: Map<number, number>
}
export interface Battle {
  view: Snapshot
  lanes: RuntimeLane[]
  locked: boolean
  void?: string
}

function makeBoat(
  id: number,
  hull: Hull,
  round: number,
  source: number | null,
  attacker: number,
  manifest: number,
  paid: boolean,
): RuntimeBoat {
  const c = BOATS[hull],
    hp = hpFor(hull, round)
  return {
    id,
    hull,
    z: 0,
    hp,
    maxHp: hp,
    slowUntil: 0,
    source,
    speed: c.speed,
    lossValue: c.loss,
    paid,
    attacker,
    manifest,
  }
}

export function lock(state: Snapshot, drafts: Draft[]): Battle {
  if (state.phase !== 'plan' && state.phase !== 'lobby') throw Error('NOT_PLANNING')
  if (!Array.isArray(drafts) || drafts.length !== state.seats.length) throw Error('DRAFT_COUNT')
  const seats = state.seats.map((s, i) => {
    const d = drafts[i],
      q = quote(s, d)
    if (!q.ok) throw Error(`INVALID_DRAFT:${i}:${q.error}`)
    return { ...s, towers: cloneTowers(d.towers), bank: q.remaining, bonus: q.bonus }
  })
  const alive = seats.map((s, i) => (s.hp > 0 ? i : -1)).filter((i) => i >= 0)
  const targetsNow = seats.map((s, i) =>
    s.hp <= 0 || alive.length < 2 ? -1 : alive[(alive.indexOf(i) + 1) % alive.length]!,
  )
  const lanes: RuntimeLane[] = seats.map((s, defender) => {
    const path = routes(s.towers, s.arena)[state.gate]!
    const pending: { tick: number; boat: RuntimeBoat }[] = []
    let index = 0
    for (const hull of Array<Hull>(2 + extraSkiffs(s.arena, path.length - 1, state.round)).fill('skiff'))
      pending.push({
        tick: index++ * 10,
        boat: makeBoat(
          state.round * 100000 + defender * 100 + index,
          hull,
          state.round,
          null,
          -1,
          index - 1,
          false,
        ),
      })
    const attacker = targetsNow.indexOf(defender)
    if (seats[defender]!.hp <= 0)
      return {
        path,
        boats: [],
        shots: [],
        kills: 0,
        leaks: 0,
        loss: 0,
        ready: new Map(),
        pending: [],
        sourceDamage: new Map(),
      }
    if (attacker >= 0) {
      let manifest = index
      for (let gi = 0; gi < drafts[attacker]!.groups.length; gi++) {
        const g = drafts[attacker]!.groups[gi]!,
          at = [20, 40, 50, 60][gi]!
        const card = GROUPS[g]
        for (let n = 0; n < card.count; n++) {
          const tick = Math.min(60, at + n * 10)
          pending.push({
            tick,
            boat: makeBoat(
              state.round * 100000 + defender * 100 + manifest + 1,
              card.hull,
              state.round,
              attacker,
              attacker,
              manifest,
              true,
            ),
          })
          manifest++
        }
      }
    }
    pending.sort((a, b) => a.tick - b.tick || a.boat.manifest - b.boat.manifest)
    return {
      path,
      boats: [],
      shots: [],
      kills: 0,
      leaks: 0,
      loss: 0,
      ready: new Map(),
      pending,
      sourceDamage: new Map(),
    }
  })
  const view: Snapshot = {
    phase: 'combat',
    round: state.round,
    tick: 0,
    gate: state.gate,
    seats,
    lanes: lanes.map((l) => ({ path: [...l.path], boats: [], shots: [], kills: 0, leaks: 0, loss: 0 })),
    winners: [],
    targets: targetsNow,
  }
  if (seats.some((s) => s.arena)) {
    // Last spawn plus the whole route at the slowest possible speed, with a short tail for impacts.
    view.waveTicks = Math.max(
      TICKS,
      ...lanes.flatMap((l) =>
        l.pending.map(
          ({ tick, boat }) =>
            tick + Math.ceil(((l.path.length - 1) * 1000) / Math.floor(boat.speed * 0.8)) + 8,
        ),
      ),
    )
  }
  return { view, lanes, locked: true }
}

function pos(path: number[], z: number, W: number): [number, number] {
  const i = Math.min(Math.floor(z / 1000), path.length - 2),
    f = z - i * 1000,
    a = path[i]!,
    b = path[i + 1]!
  return [
    (a % W) * 1000 + ((b % W) - (a % W)) * f,
    Math.floor(a / W) * 1000 + (Math.floor(b / W) - Math.floor(a / W)) * f,
  ]
}
const sq = (n: number) => n * n

export function advance(b: Battle): void {
  if (b.view.phase !== 'combat' || b.view.tick >= (b.view.waveTicks ?? TICKS)) return
  const tick = b.view.tick
  for (let li = 0; li < b.lanes.length; li++) {
    const lane = b.lanes[li]!,
      defender = b.view.seats[li]!
    const W = boardSize(defender.arena).cols
    while (lane.pending.length && lane.pending[0]!.tick === tick) lane.boats.push(lane.pending.shift()!.boat)
    for (const tower of [...defender.towers].sort((a, c) => a.cell - c.cell)) {
      if (tower.kind === 'post') continue
      const card = TOWERS[tower.kind],
        ready = lane.ready.get(tower.cell) ?? 0
      if (tick < ready) continue
      const [tx, ty] = [(tower.cell % W) * 1000, Math.floor(tower.cell / W) * 1000],
        range = Math.round(card.range * 1000)
      const candidates = lane.boats
        .filter((a) => {
          const [x, y] = pos(lane.path, a.z, W)
          return sq(x - tx) + sq(y - ty) <= sq(range)
        })
        .sort((a, c) => c.z - a.z || a.id - c.id)
      const target = candidates[0]
      if (!target) continue
      lane.ready.set(tower.cell, tick + card.interval)
      lane.shots.push({ cell: tower.cell, z: target.z, tick, kind: tower.kind })
      if (tower.kind === 'chime') {
        const splash = 1100
        for (const a of lane.boats) {
          const [x, y] = pos(lane.path, a.z, W),
            [bx, by] = pos(lane.path, target.z, W)
          if (sq(x - bx) + sq(y - by) <= sq(splash)) a.hp -= tower.tier === 2 ? card.damage2 : card.damage
        }
      } else {
        target.hp -= tower.tier === 2 ? card.damage2 : card.damage
        if (tower.kind === 'eddy')
          target.slowUntil = Math.max(target.slowUntil, tick + (tower.tier === 2 ? 32 : 20))
      }
      const dead = lane.boats.filter((a) => a.hp <= 0)
      lane.kills += dead.length
      if (dead.length) {
        const ids = new Set(dead.map((a) => a.id))
        lane.boats = lane.boats.filter((a) => !ids.has(a.id))
      }
    }
    for (const boat of [...lane.boats].sort((a, c) => a.id - c.id)) {
      boat.z += tick < boat.slowUntil ? Math.floor((boat.speed * 80) / 100) : boat.speed
      if (boat.z >= (lane.path.length - 1) * 1000) {
        lane.leaks++
        lane.loss += boat.lossValue
        const actual = Math.min(boat.lossValue, defender.hp)
        defender.hp = Math.max(0, defender.hp - boat.lossValue)
        if (boat.paid && boat.attacker >= 0) {
          const already = lane.sourceDamage.get(boat.attacker) ?? 0
          lane.sourceDamage.set(boat.attacker, already + actual)
          b.view.seats[boat.attacker]!.damage += actual
        }
        lane.boats = lane.boats.filter((x) => x.id !== boat.id)
      }
    }
    if (tick === (b.view.waveTicks ?? TICKS) - 1 && (lane.boats.length || lane.pending.length))
      b.void = 'WAVE_INCOMPLETE'
  }
  b.view.tick = tick + 1
  if (b.view.waveTicks && b.lanes.every((l) => !l.pending.length && !l.boats.length))
    b.view.waveTicks = Math.min(b.view.waveTicks, Math.max(TICKS, tick + 12))
  b.view.lanes = b.lanes.map((l) => ({
    path: [...l.path],
    boats: l.boats.map(({ speed, lossValue, paid, attacker, manifest, ...boat }) => ({ ...boat })),
    shots: l.shots.filter((shot) => tick - shot.tick < 4),
    kills: l.kills,
    leaks: l.leaks,
    loss: l.loss,
  }))
  // Keep cosmetic events bounded on the wire. The internal lane retains a full trace.
}

export function settle(b: Battle): Snapshot {
  if (b.view.phase !== 'combat' || b.view.tick < (b.view.waveTicks ?? TICKS))
    throw Error('BATTLE_NOT_FINISHED')
  const state = b.view
  const alive = state.seats.map((s, i) => (s.hp > 0 ? i : -1)).filter((i) => i >= 0)
  if (b.void) {
    state.phase = 'finished'
    state.winners = []
    return state
  }
  if (alive.length <= 1) {
    state.phase = 'finished'
    state.winners = alive.length ? alive : state.seats.map((_, i) => i).filter((i) => b.lanes[i]!.loss > 0)
    return state
  }
  if (state.round >= MAX_ROUND) {
    const best = alive
      .map((i) => [state.seats[i]!.hp, state.seats[i]!.damage, i] as const)
      .sort((a, c) => c[0] - a[0] || c[1] - a[1])
    state.winners = best.filter((x) => x[0] === best[0]![0] && x[1] === best[0]![1]).map((x) => x[2])
    state.phase = 'finished'
    return state
  }
  for (const i of alive) state.seats[i]!.bank += 28 + state.seats[i]!.bonus
  return planning(state.seats, state.round + 1)
}

export function projected(s: Seat): Seat {
  return { ...s, bank: s.bank + 28 + s.bonus, towers: cloneTowers(s.towers) }
}
