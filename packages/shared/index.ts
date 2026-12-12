export type Kind = 'post' | 'beacon' | 'chime' | 'eddy'
export type Group = 'shoal' | 'sprint' | 'freight'
export type Hull = 'skiff' | 'glider' | 'barge'
export type Gate = 0 | 1
export interface Tower {
  cell: number
  kind: Kind
  tier: 1 | 2
}
// A draft is the complete desired board. Same kind/cell means keep the original.
export interface Draft {
  towers: Tower[]
  groups: Group[]
}
export type Arena = 'wide' | 'compact' | 'lab'
export const boardSize = (arena?: Arena) =>
  arena === 'wide'
    ? { cols: 15, rows: 25, gates: [3, 11], exit: 367, straight: 28 }
    : { cols: 7, rows: 13, gates: [1, 5], exit: 87, straight: 14 }
export interface Seat {
  arena?: Arena
  name: string
  hp: number
  bank: number
  bonus: number
  towers: Tower[]
  damage: number
  bot: boolean
}
export interface Boat {
  id: number
  hull: Hull
  z: number
  hp: number
  maxHp: number
  slowUntil: number
  source: number | null
}
export interface Shot {
  cell: number
  z: number
  tick: number
  kind: Kind
}
export interface Lane {
  path: number[]
  boats: Boat[]
  shots: Shot[]
  kills: number
  leaks: number
  loss: number
}
export interface Snapshot {
  waveTicks?: number
  phase: 'lobby' | 'plan' | 'combat' | 'finished'
  round: number
  tick: number
  gate: Gate
  seats: Seat[]
  lanes: Lane[]
  winners: number[]
  targets: number[]
}
export type Routes = [number[], number[]]
export type Quote =
  { ok: true; remaining: number; bonus: number; paths: Routes } | { ok: false; error: string }
export const emptyDraft = (s: Seat): Draft => ({ towers: s.towers.map((t) => ({ ...t })), groups: [] })
export const gateOf = (r: number): Gate => (r % 2 ? 0 : 1)
export const TICKS = 440,
  PLAN = 160,
  MAX_ROUND = 16
// Props for packages/renderer/Board.tsx named export Board. Fill parent with 7:13 canvas.
export interface BoardProps {
  arena?: Arena
  onStroke?: (cells: number[]) => void
  onPreview?: (steps: number | null) => void
  towers: Tower[]
  paths: Routes
  gate: Gate
  lane?: Lane
  tick: number
  selected?: number
  tool?: Kind
  onCell?: (cell: number) => void
  mini?: boolean
  showPaths?: boolean
  paused?: boolean
}
export interface Card {
  name: string
  cost: number
  range: number
  interval: number
  damage: number
  upgrade: number
  damage2: number
  description: string
}
export interface SendCard {
  name: string
  cost: number
  bonus: number
  hull: Hull
  count: number
  description: string
}
export interface BoatCard {
  hp: number
  speed: number
  loss: number
}
export type Mode = 'practice' | 'online' | 'lab'
export interface GameProps {
  state: Snapshot
  me: number
  draft: Draft
  quote: Quote
  mode: Mode
  paused: boolean
  speed: number
  status: string
  room: string
  invite: string
  host: boolean
  ready: boolean[]
  connected: boolean[]
  future: boolean
  edit: (next: Draft) => void
  undo: () => void
  canUndo: boolean
  setFuture: (show: boolean) => void
  togglePause: () => void
  setSpeed: (value: number) => void
  start: () => void
  leave: () => void
  create: (name: string, size: number) => void
  join: (name: string, invite: string) => void
  practice: (players: number, start?: 'maze' | 'empty' | 'C', size?: 'wide' | 'compact') => void
  rematch: () => void
  lab: (layout: 'A' | 'B' | 'C' | 'empty', gate: Gate) => void
  step: () => void
  // Initial view is an interactive, untimed practice planner. linkInvite opens join UI.
  linkInvite: string
  replay: () => void
  error: string
}
