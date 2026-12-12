import type { BoatCard, Card, Draft, Group, Hull, Kind, Seat, SendCard, Tower } from '../shared/index.ts'
import { quote } from '../simulation/index.ts'

/** The cards intentionally use the values in GAME_DESIGN.md as the first balance pass. */
export const TOWERS: Record<Kind, Card> = {
  post: {
    name: 'Post',
    cost: 6,
    range: 0,
    interval: 0,
    damage: 0,
    upgrade: 0,
    damage2: 0,
    description: 'A cheap obstruction that bends the route.',
  },
  beacon: {
    name: 'Beacon',
    cost: 24,
    range: 2.5,
    interval: 8,
    damage: 12,
    upgrade: 28,
    damage2: 25,
    description: 'A steady single-target signal beam.',
  },
  chime: {
    name: 'Chime',
    cost: 36,
    range: 2.25,
    interval: 20,
    damage: 18,
    upgrade: 40,
    damage2: 38,
    description: 'Rings through a tight cluster of boats.',
  },
  eddy: {
    name: 'Eddy',
    cost: 30,
    range: 2.5,
    interval: 16,
    damage: 5,
    upgrade: 32,
    damage2: 12,
    description: 'Deals light damage and slows its target.',
  },
}

export const GROUPS: Record<Group, SendCard> = {
  shoal: {
    name: 'Shoal',
    cost: 10,
    bonus: 2,
    hull: 'skiff',
    count: 2,
    description: 'Two steady Skiffs. Adds 2 income each later round.',
  },
  sprint: {
    name: 'Sprint',
    cost: 17,
    bonus: 2,
    hull: 'glider',
    count: 2,
    description: 'Two fast, fragile Gliders. Adds 2 income each later round.',
  },
  freight: {
    name: 'Freight',
    cost: 27,
    bonus: 1,
    hull: 'barge',
    count: 1,
    description: 'One durable Barge. Adds 1 income each later round.',
  },
}

export const BOATS: Record<Hull, BoatCard> = {
  skiff: { hp: 40, speed: 100, loss: 1 },
  glider: { hp: 28, speed: 160, loss: 1 },
  barge: { hp: 150, speed: 100, loss: 3 },
}

export function hpFor(hull: Hull, round: number): number {
  const k = Math.max(0, Math.floor(round) - 1)
  const base = BOATS[hull].hp
  return Math.floor((base * (100 + 18 * k + 2 * k * k)) / 100)
}

// Two retaining walls share their firing lanes with the return path.
export function wideOpening(): Tower[] {
  const lights = [6 * 15 + 6, 6 * 15 + 11, 16 * 15 + 5]
  const walls = Array.from({ length: 13 }, (_, i) => [6 * 15 + i, 16 * 15 + 2 + i]).flat()
  return [
    ...lights.map((cell): Tower => ({ cell, kind: 'beacon', tier: 1 })),
    ...walls.filter((cell) => !lights.includes(cell)).map((cell): Tower => ({ cell, kind: 'post', tier: 1 })),
  ]
}
const cell = (x: number, y: number) => y * 7 + x
// The outlet cluster covers both approaches and is the documented opening C.
const OPENING: Tower[] = [
  { cell: cell(2, 4), kind: 'beacon', tier: 1 },
  { cell: cell(4, 8), kind: 'beacon', tier: 1 },
  { cell: cell(3, 10), kind: 'beacon', tier: 1 },
]

function clone(towers: Tower[]): Tower[] {
  return towers.map((t) => ({ ...t }))
}

/**
 * Three readable, deterministic play styles. This policy deliberately uses only
 * public seat state and a small set of known-safe placements; it never relies on
 * randomness or private opponent plans. Style 0 demonstrates the intended
 * opening from the design doc, then grows a mixed defense and invests in income.
 */
export function botDraft(seat: Seat, round: number, style: number): Draft {
  const mode = ((Math.floor(style) % 3) + 3) % 3
  const r = Math.max(1, Math.floor(round))
  const towers = clone(seat.towers)
  const occupied = new Set(towers.map((t) => t.cell))
  const bank = Math.max(0, Math.floor(seat.bank))
  const bonusRoom = Math.max(0, 42 - Math.max(0, seat.bonus))
  let budget = bank

  if (r === 1 && towers.length === 0) {
    const groups: Group[] = mode === 1 ? ['shoal', 'sprint'] : ['shoal', 'shoal']
    const opening: Draft = { towers: seat.arena === 'wide' ? wideOpening() : clone(OPENING), groups }
    return quote(seat, opening).ok ? opening : { towers: [], groups: [] }
  }

  // Expand from the tested central defense. These cells are reserved or remain
  // on the legal side of the route; adding coverage is more useful than a maze.
  const expansion =
    seat.arena === 'wide'
      ? [14 * 15 + 3, 8 * 15 + 12, 4 * 15 + 8, 18 * 15 + 3, 14 * 15 + 9, 10 * 15 + 12]
      : mode === 1
        ? [cell(1, 7), cell(5, 7), cell(2, 9), cell(4, 9), cell(1, 5), cell(5, 5)]
        : mode === 2
          ? [cell(2, 6), cell(4, 6), cell(1, 8), cell(5, 8), cell(3, 7), cell(2, 9)]
          : [cell(1, 7), cell(5, 7), cell(2, 6), cell(4, 6), cell(1, 9), cell(5, 9)]

  // Every few rounds, improving an already-covered position beats scattering
  // weak defenses. Tier costs are marginal and remain affordable by the ledger.
  const upgradeOrder = mode === 2 ? [2, 0, 1] : [1, 0, 2]
  const defensiveReserve = mode === 1 ? 0 : mode === 2 ? 12 : 4
  const targetTowerCount = mode === 1 ? 6 : 5
  if (r >= 2 && r < 16) {
    for (const idx of upgradeOrder) {
      const t = towers[idx]
      if (
        t?.kind === 'beacon' &&
        t.tier === 1 &&
        r >= 2 &&
        budget >= TOWERS.beacon.upgrade + defensiveReserve
      ) {
        t.tier = 2
        budget -= TOWERS.beacon.upgrade
        break
      }
    }
    while (towers.filter((t) => t.kind !== 'post').length < targetTowerCount) {
      const next = expansion.find((c) => !occupied.has(c))
      if (next === undefined) break
      const kinds: Kind[] =
        mode === 1
          ? ['chime', 'eddy', 'beacon']
          : mode === 2
            ? ['eddy', 'beacon', 'chime']
            : ['beacon', 'chime', 'eddy']
      const kind = kinds[(towers.length - 3 + 3) % kinds.length]!
      const cost = TOWERS[kind].cost
      // Keep enough for a future income group unless the board is under pressure.
      if (budget < cost + (seat.damage > 0 ? 0 : defensiveReserve)) break
      towers.push({ cell: next, kind, tier: 1 })
      occupied.add(next)
      budget -= cost
    }
  }

  // Give the three styles different economic personalities while respecting
  // the four-group cap and the guaranteed income cap. Round 16 has no recovery.
  const groups: Group[] = []
  if (r < 16) {
    const incomeNeed = Math.max(0, Math.ceil(bonusRoom / 2))
    if (mode === 0) {
      for (let i = 0; i < Math.min(2, incomeNeed) && budget >= 10; i++) {
        groups.push('shoal')
        budget -= 10
      }
      if (r >= 5 && budget >= 27 && groups.length < 4 && seat.damage >= 3) {
        groups.push('freight')
        budget -= 27
      }
      while (
        groups.length < 4 &&
        budget >= 17 &&
        r < 12 &&
        incomeNeed > groups.filter((g) => g !== 'freight').length
      ) {
        groups.push('sprint')
        budget -= 17
      }
    } else if (mode === 1) {
      // Aggressor favors early speed and heavier late hits over a large reserve.
      if (r < 10 && budget >= 17) {
        groups.push('sprint')
        budget -= 17
      }
      while (groups.length < 3 && budget >= (r >= 7 ? 27 : 10)) {
        const g: Group = r >= 7 ? 'freight' : 'shoal'
        groups.push(g)
        budget -= GROUPS[g].cost
      }
      if (r < 14 && incomeNeed > 0 && budget >= 10 && groups.length < 4) {
        groups.push('shoal')
        budget -= 10
      }
    } else {
      // Builder banks while hurt, then sends an efficient mix after investing.
      const reserve = seat.damage > 0 ? 0 : 12
      while (groups.length < 3 && budget >= 10 + reserve && incomeNeed > 0) {
        groups.push('shoal')
        budget -= 10
      }
      if (r >= 8 && budget >= 27 + reserve && groups.length < 4) {
        groups.push('freight')
        budget -= 27
      }
    }
  } else if (mode !== 2) {
    while (groups.length < 4 && budget >= 17) {
      groups.push('sprint')
      budget -= 17
    }
    if (groups.length === 0 && budget >= 10) groups.push('shoal')
  }
  const draft: Draft = { towers, groups }
  // Keep the policy behind the same authoritative legality and ledger rules as
  // human drafts. The simulation imports this catalog, so quote is only called
  // from botDraft after both modules have finished initializing.
  while (!quote(seat, draft).ok && draft.towers.length > seat.towers.length) draft.towers.pop()
  while (!quote(seat, draft).ok && draft.groups.length) draft.groups.pop()
  return quote(seat, draft).ok ? draft : { towers: clone(seat.towers), groups: [] }
}
