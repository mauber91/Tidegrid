import type { GameProps, Snapshot, Mode, Draft, Gate } from '../../packages/shared/index.ts'
import { emptyDraft, PLAN, TICKS, MAX_ROUND } from '../../packages/shared/index.ts'
import {
  seat,
  planning,
  projected,
  quote,
  lock,
  advance,
  settle,
  type Battle,
} from '../../packages/simulation/index.ts'
import { botDraft, wideOpening } from '../../packages/content/index.ts'
import { AudioBus } from './audio.ts'

const layouts = {
  maze: [28, 29, 30, 31, 32, 33, 59, 60, 61, 62],
  A: [30, 58],
  B: [30, 60],
  C: [30, 60, 73],
  empty: [],
}
type Layout = keyof typeof layouts
type Size = 'wide' | 'compact'
const opening = (preset: Layout, size: Size = 'compact'): Draft => {
  if (size === 'wide') {
    return {
      groups: [],
      towers:
        preset === 'maze'
          ? wideOpening()
          : preset === 'empty'
            ? []
            : [6 * 15 + 4, 14 * 15 + 10, 21 * 15 + 7].map((cell) => ({ cell, kind: 'beacon', tier: 1 })),
    }
  }
  return {
    towers: layouts[preset].map((cell) => ({
      cell,
      kind: preset === 'maze' && cell !== 30 && cell !== 60 ? 'post' : 'beacon',
      tier: 1,
    })),
    groups: [],
  }
}
const newGame = (players: number, arena: Size | 'lab' = 'wide') =>
  planning(
    [
      seat('You'),
      ...['Marlin', 'Finch', 'Nori', 'Cobalt', 'Pearl', 'Reef']
        .slice(0, players - 1)
        .map((name) => seat(name, true)),
    ].map((s) => ({ ...s, arena, bank: arena === 'wide' ? 240 : s.bank })),
  )
const errors: Record<string, string> = {
  BAD_CELL: 'Keep the harbor and gate rows clear.',
  OCCUPIED: 'There is already a tower here.',
  BLOCKED: 'Keep an open path from both gates.',
  TOO_LONG: 'Both paths must fit within 30 steps.',
  INSUFFICIENT_FUNDS: 'You need more credits.',
  LIMIT: 'Up to four groups per wave.',
  DOWNGRADE: 'You can sell this tower, but cannot downgrade it.',
}
const sessionKey = 'tidegrid.room.v1'
function storage(token?: string) {
  if (standalone) return ''
  try {
    if (token === undefined) return sessionStorage.getItem(sessionKey) || ''
    if (token) sessionStorage.setItem(sessionKey, token)
    else sessionStorage.removeItem(sessionKey)
  } catch {
    /* Local play works even with storage disabled. */
  }
  return ''
}
type Frame = {
  type: 'state'
  state: Snapshot
  draft: Draft
  revision: number
  ready: boolean[]
  connected: boolean[]
  host: boolean
}
type Welcome = { type: 'welcome'; token: string; room: string; invite: string; me: number }
type Message = Welcome | Frame | { type: 'error'; message: string }
type Start =
  | { type: 'create'; name: string; size: number }
  | { type: 'join'; name: string; invite: string }
  | { type: 'resume'; token: string }
export const standalone =
  document.documentElement.hasAttribute('data-standalone') || location.protocol === 'file:'
const currentInvite = () => (standalone ? '' : new URL(location.href).searchParams.get('join') || '')
const cleanUrl = () => {
  if (currentInvite()) history.replaceState(null, '', location.pathname)
}

export class Controller {
  private audio = new AudioBus()
  private subscribers = new Set<() => void>()
  private mode: Mode = 'practice'
  private me = 0
  private state = newGame(2)
  private draft = opening('maze', 'wide')
  private stack: Draft[] = []
  private speed = 1
  private paused = true
  private future = false
  private preset: Layout = 'maze'
  private battle?: Battle
  private recording?: { state: Snapshot; drafts: Draft[] }
  private room = ''
  private invite = ''
  private linkInvite = currentInvite()
  private host = false
  private ready: boolean[] = []
  private connected: boolean[] = []
  private status = ''
  private error = ''
  private errorTimer?: number
  private socket?: WebSocket
  private reconnectTimer?: number
  private attempts = 0
  private token = ''
  private revision = 0
  private waiting = false
  private prev = 0
  private debt = 0
  private view!: GameProps
  constructor() {
    this.emit()
    document.addEventListener('visibilitychange', () => {
      this.prev = 0
      if (!document.hidden && this.mode === 'online') this.send({ type: 'sync' })
    })
    requestAnimationFrame(this.cycle)
    const token = storage()
    if (token && !this.linkInvite) {
      this.token = token
      this.connect({ type: 'resume', token })
    }
  }
  private cycle = (now: number) => {
    requestAnimationFrame(this.cycle)
    const elapsed = this.prev ? Math.min(300, now - this.prev) : 0
    this.prev = now
    if (document.hidden || this.paused || this.mode === 'online' || this.state.phase === 'finished') return
    this.debt += elapsed * this.speed
    if (this.debt < 50) return
    while (this.debt >= 50 && !this.paused) {
      this.debt -= 50
      this.tick()
    }
    this.emit()
  }
  private tick() {
    if (this.state.phase === 'plan') {
      if (++this.state.tick >= PLAN) this.launch()
      return
    }
    if (!this.battle || this.state.phase !== 'combat') return
    advance(this.battle)
    if (this.battle.view.tick < (this.battle.view.waveTicks ?? TICKS)) return
    const last = this.battle.view
    const result = settle(this.battle)
    if (this.mode === 'lab') {
      this.state = { ...last, phase: 'finished', winners: last.lanes[0].leaks === 0 ? [0] : [1] }
    } else this.state = result
    this.battle = undefined
    this.future = false
    if (this.state.phase === 'finished') {
      this.paused = true
      this.draft = emptyDraft(this.state.seats[this.me])
      this.stack = []
    } else if (this.state.seats[0].hp <= 0) {
      this.draft = emptyDraft(this.state.seats[0])
      this.stack = []
    }
  }
  private launch() {
    const drafts = this.state.seats.map((s, i) =>
      s.hp <= 0
        ? emptyDraft(s)
        : i === 0
          ? this.draft
          : this.mode === 'lab'
            ? { ...opening('C'), groups: ['shoal', 'shoal'] as Draft['groups'] }
            : botDraft(s, this.state.round, i - 1),
    )
    this.recording = structuredClone({ state: this.state, drafts })
    this.play(this.recording)
  }
  private play(record: { state: Snapshot; drafts: Draft[] }) {
    this.battle = lock(structuredClone(record.state), structuredClone(record.drafts))
    this.state = this.battle.view
    this.draft = emptyDraft(this.state.seats[0])
    this.stack = []
    this.future = false
    this.paused = false
    this.debt = 0
  }
  private reset(mode: 'practice' | 'lab', size: number, preset: Layout, gate: Gate, board: Size = 'compact') {
    this.disconnect()
    this.preset = preset
    this.me = 0
    this.mode = mode
    this.battle = undefined
    this.recording = undefined
    this.state = newGame(size, mode === 'lab' ? 'lab' : board)
    this.state.gate = gate
    this.paused = true
    this.speed = 1
    this.future = false
    this.debt = 0
    this.draft = opening(preset, board)
    this.stack = []
    this.status = ''
    this.error = ''
    this.room = ''
    this.invite = ''
    this.linkInvite = ''
    this.ready = []
    this.connected = []
    this.host = false
    cleanUrl()
    this.emit()
  }
  private base() {
    const s = this.state.seats[this.me]
    return this.state.phase === 'combat' ? projected(s) : s
  }
  private warn = (message: string) => {
    this.error = errors[message] || message
    window.clearTimeout(this.errorTimer)
    this.errorTimer = window.setTimeout(() => {
      this.error = ''
      this.emit()
    }, 3500)
    this.audio.ping(170)
    this.emit()
  }
  private edit = (d: Draft, undo = false) => {
    if (this.state.phase === 'finished' || this.state.phase === 'lobby' || this.state.seats[this.me].hp <= 0)
      return
    if (
      this.state.phase === 'combat' &&
      (!this.future || this.state.round === MAX_ROUND || this.mode === 'lab')
    )
      return
    const result = quote(this.base(), d)
    if (!result.ok) return this.warn(result.error)
    if (this.mode === 'online') {
      if (this.waiting || this.socket?.readyState !== WebSocket.OPEN)
        return this.warn('Waiting for the room to reconnect.')
      const round = this.state.round + Number(this.state.phase === 'combat')
      this.send({ type: 'draft', round, revision: ++this.revision, draft: d })
    }
    if (!undo) {
      this.stack.push(this.draft)
      if (this.stack.length > 100) this.stack.shift()
    }
    this.draft = structuredClone(d)
    this.error = ''
    this.audio.ping(undo ? 330 : 570)
    this.emit()
  }
  private start = () => {
    if (this.mode === 'online') {
      if (this.state.phase === 'lobby') this.send({ type: 'ready' })
      return
    }
    if (this.state.phase === 'plan') this.launch()
    else if (this.state.phase === 'combat') this.paused = false
    else if (this.mode === 'lab' && this.recording) this.play(this.recording)
    this.emit()
  }
  private replay = () => {
    if (this.mode === 'online') return
    if (!this.recording) return this.start()
    this.play(this.recording)
    this.emit()
  }
  private step = () => {
    if (this.mode === 'online') return
    if (this.state.phase === 'plan') this.launch()
    if (this.state.phase === 'finished' && this.recording) this.play(this.recording)
    this.paused = true
    this.tick()
    this.emit()
  }
  private rematch = () => {
    if (this.mode === 'online') {
      this.send({ type: 'rematch' })
      return
    }
    this.reset(
      this.mode,
      this.state.seats.length,
      this.preset,
      this.mode === 'lab' ? this.state.gate : 0,
      this.state.seats[0].arena === 'wide' ? 'wide' : 'compact',
    )
  }
  private pause = () => {
    if (this.mode === 'online' || this.state.phase === 'finished') return
    if (this.state.phase === 'plan' && this.paused && this.state.tick === 0) return this.start()
    this.paused = !this.paused
    this.emit()
  }
  private send(data: unknown) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(data))
  }
  private disconnect() {
    window.clearTimeout(this.reconnectTimer)
    if (this.socket) {
      this.send({ type: 'leave' })
      this.socket.close()
      this.socket = undefined
    }
    this.waiting = false
    this.token = ''
    storage('')
    this.attempts = 0
    this.revision = 0
  }
  private connect = (intent: Start) => {
    if (standalone)
      return this.warn(
        'Private rooms need the hosted game. Start the included server and open its web address.',
      )
    if (intent.type !== 'resume') this.disconnect()
    this.waiting = true
    this.status = 'Connecting…'
    this.error = ''
    this.emit()
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
    this.socket = ws
    const deadline = window.setTimeout(() => {
      if (ws === this.socket && this.waiting) ws.close()
    }, 9000)
    ws.onopen = () => {
      if (ws === this.socket) this.send(intent)
    }
    ws.onmessage = (e) => {
      if (ws !== this.socket) return
      const m = JSON.parse(e.data) as Message
      if (m.type === 'welcome') {
        this.token = m.token
        storage(this.token)
        this.room = m.room
        this.invite = location.origin + location.pathname + '?join=' + encodeURIComponent(m.invite)
        this.me = m.me
        this.linkInvite = ''
        cleanUrl()
        this.revision = 0
        return
      }
      if (m.type === 'error') {
        if (this.waiting) {
          window.clearTimeout(deadline)
          if (this.mode === 'online') this.reset('practice', 2, 'C', 0)
          else {
            this.disconnect()
            this.status = ''
            this.me = 0
          }
        } else {
          this.revision = 0
          this.send({ type: 'sync' })
        }
        this.warn(m.message)
        return
      }
      window.clearTimeout(deadline)
      this.receive(m)
    }
    ws.onclose = (event) => {
      window.clearTimeout(deadline)
      if (ws !== this.socket) return
      this.socket = undefined
      if (event.code === 4001) {
        this.reset('practice', 2, 'C', 0)
        return this.warn('This room is active in another tab.')
      }
      if (!this.token) {
        this.waiting = false
        this.status = ''
        this.warn('Cannot reach the room server. Check your connection.')
        return
      }
      if (this.attempts >= 9) {
        this.reset('practice', 2, 'C', 0)
        return this.warn('Room unavailable. Returned to practice.')
      }
      this.status = 'Reconnecting…'
      this.waiting = true
      this.emit()
      const delay = Math.min(5000, 450 * 2 ** this.attempts++) + Math.random() * 150
      this.reconnectTimer = window.setTimeout(
        () => this.connect({ type: 'resume', token: this.token }),
        delay,
      )
    }
  }
  private receive(m: Frame) {
    const next = m.state
    const key = (s: Snapshot) => s.round + Number(s.phase === 'combat')
    const replace =
      this.waiting || key(next) !== key(this.state) || next.phase === 'lobby' || next.phase === 'finished'
    if (this.waiting || next.phase !== this.state.phase) this.future = false
    if (replace) {
      this.stack = []
      this.revision = 0
    }
    if (replace || m.revision >= this.revision) {
      this.draft = m.draft
      this.revision = m.revision
    }
    this.state = next
    this.mode = 'online'
    this.paused = false
    this.speed = 1
    this.waiting = false
    this.attempts = 0
    this.host = m.host
    this.ready = m.ready
    this.connected = m.connected
    this.battle = undefined
    this.recording = undefined
    this.status = 'Connected'
    this.emit()
  }
  subscribe = (fn: () => void) => {
    this.subscribers.add(fn)
    return () => {
      this.subscribers.delete(fn)
    }
  }
  getView = () => this.view
  private emit() {
    if (!this.state.seats[this.me]) return
    this.audio.observe(this.state, this.me)
    const {
      mode,
      me,
      draft,
      speed,
      paused,
      status,
      invite,
      host,
      room,
      ready,
      connected,
      future,
      linkInvite,
      error,
    } = this
    const state = mode === 'online' ? this.state : structuredClone(this.state)
    this.view = {
      state,
      mode,
      me,
      draft,
      quote: quote(this.base(), draft),
      speed,
      paused,
      status,
      invite,
      host,
      room,
      ready,
      connected,
      future,
      linkInvite,
      error,
      edit: this.edit,
      undo: this.undo,
      canUndo: this.stack.length > 0,
      setFuture: this.setFuture,
      togglePause: this.pause,
      setSpeed: this.setSpeed,
      start: this.start,
      leave: this.leave,
      create: this.create,
      join: this.join,
      practice: this.practice,
      rematch: this.rematch,
      lab: this.lab,
      step: this.step,
      replay: this.replay,
    }
    for (const fn of this.subscribers) fn()
  }
  private create = (name: string, size: number) => this.connect({ type: 'create', name, size })
  private join = (name: string, invite: string) => {
    try {
      invite = new URL(invite).searchParams.get('join') || invite
    } catch {
      /* code */
    }
    this.connect({ type: 'join', name, invite: invite.trim() })
  }
  private practice = (size: number, start: Layout = 'maze', board: Size = 'wide') =>
    this.reset('practice', Math.max(2, Math.min(7, size)), start, 0, board)
  private lab = (layout: Layout, gate: Gate) => this.reset('lab', 2, layout, gate)
  private leave = () => this.practice(2)
  private setFuture = (v: boolean) => {
    this.future = v
    this.emit()
  }
  private setSpeed = (v: number) => {
    if (this.mode !== 'online' && v > 0 && v <= 16) {
      this.speed = v
      this.emit()
    }
  }
  private undo = () => {
    const d = this.stack.pop()
    if (d) this.edit(d, true)
  }
}
