import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'
import type { Draft, Snapshot } from '../../packages/shared/index.ts'
import { emptyDraft, MAX_ROUND, TICKS } from '../../packages/shared/index.ts'
import { botDraft } from '../../packages/content/index.ts'
import {
  advance,
  lock,
  planning,
  projected,
  quote,
  seat as makeSeat,
  settle,
  targets,
} from '../../packages/simulation/index.ts'

const MAX_MESSAGE = 8192
const MAX_DRAFTS_PER_SEC = 10
const PLAN_MS = 8000
const TICK_MS = 50
const PLAN_STEP_MS = 100
const DISCONNECT_GRACE_MS = 45_000
const ROOM_TTL_MS = 15 * 60_000
const NAME_MAX = 24
const __dirname = fileURLToPath(new URL('.', import.meta.url))

type ClientMessage = { type: string; [key: string]: unknown }
type Player = {
  token: string
  name: string
  socket?: WebSocket
  ready: boolean
  draft: Draft
  revision: number
  generation: number
  edits: number[]
  connected: boolean
  disconnectTimer?: ReturnType<typeof setTimeout>
}
type Room = {
  id: string
  capacity: number
  players: Player[]
  hostToken: string
  state: Snapshot
  battle?: ReturnType<typeof lock>
  timer?: ReturnType<typeof setTimeout>
  interval?: ReturnType<typeof setInterval>
  expires?: ReturnType<typeof setTimeout>
  rematches: Set<string>
  disposed: boolean
}
const rooms = new Map<string, Room>()
const sessions = new Map<string, { room: string; player: Player }>()
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}
const token = () => randomBytes(32).toString('base64url')
const roomCode = () => randomBytes(4).toString('hex').toUpperCase()
const validName = (v: unknown): string =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f<>]/g, '')
        .trim()
        .slice(0, NAME_MAX) || 'Player'
    : 'Player'
const validToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{40,50}$/.test(v)
const safeJson = (value: unknown) => JSON.stringify(value)
const rawBuffer = (value: Buffer | ArrayBuffer | Buffer[]) =>
  Array.isArray(value) ? Buffer.concat(value) : Buffer.isBuffer(value) ? value : Buffer.from(value)

function originAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    const u = new URL(origin)
    const host = req.headers.host
    return u.host === host && (u.protocol === 'https:' || u.protocol === 'http:')
  } catch {
    return false
  }
}
function send(ws: WebSocket | undefined, data: unknown) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return
  if (ws.bufferedAmount > 256 * 1024) {
    ws.close(1013, 'slow consumer')
    return
  }
  ws.send(safeJson(data))
}
function fail(ws: WebSocket, message: string) {
  send(ws, { type: 'error', message })
}
function cancelTimer(room: Room) {
  if (room.timer) clearTimeout(room.timer)
  room.timer = undefined
}
function expireLater(room: Room) {
  if (room.expires) clearTimeout(room.expires)
  room.expires = setTimeout(() => disposeRoom(room), ROOM_TTL_MS)
  room.expires.unref?.()
}
function disposeRoom(room: Room) {
  if (room.disposed) return
  room.disposed = true
  cancelTimer(room)
  if (room.interval) clearInterval(room.interval)
  if (room.expires) clearTimeout(room.expires)
  rooms.delete(room.id)
  for (const p of room.players) {
    sessions.delete(p.token)
    if (p.disconnectTimer) clearTimeout(p.disconnectTimer)
  }
  for (const p of room.players)
    if (p.socket?.readyState === WebSocket.OPEN) {
      send(p.socket, { type: 'error', message: 'Room closed' })
      p.socket.close(1000, 'room closed')
    }
}
function publicSnapshot(room: Room): Snapshot {
  const s = structuredClone(room.state)
  if (s.phase === 'lobby') {
    s.lanes = []
    s.tick = 0
  }
  return s
}
function sendState(room: Room) {
  const state = publicSnapshot(room)
  for (let i = 0; i < room.players.length; i++) {
    const p = room.players[i]!
    send(p.socket, {
      type: 'state',
      state,
      draft: structuredClone(p.draft),
      revision: p.revision,
      ready: room.players.map((x) => x.ready),
      connected: room.players.map((x) => x.connected),
      host: p.token === room.hostToken,
    })
  }
}
function notifyWelcome(room: Room, p: Player) {
  send(p.socket, {
    type: 'welcome',
    token: p.token,
    room: room.id,
    invite: room.id,
    me: room.players.indexOf(p),
  })
}
function startMatch(room: Room) {
  if (room.disposed || room.state.phase !== 'lobby') return
  const humans = room.players.filter((p) => !room.state.seats[room.players.indexOf(p)]?.bot)
  if (humans.length < 2 || humans.some((p) => !p.ready || !p.connected)) return
  if (room.expires) clearTimeout(room.expires)
  while (room.players.length < room.capacity) {
    const ix = room.players.length,
      seat = makeSeat(`Bot ${ix + 1}`, true),
      p: Player = {
        token: token(),
        name: seat.name,
        ready: true,
        draft: emptyDraft(seat),
        revision: 0,
        generation: 0,
        edits: [],
        connected: true,
      }
    room.players.push(p)
    sessions.set(p.token, { room: room.id, player: p })
    room.state.seats.push(seat)
  }
  room.state.phase = 'plan'
  room.state.round = 1
  room.state.tick = 0
  room.state.lanes = []
  room.state.gate = 0
  room.state.targets = targets(room.state.seats)
  room.players.forEach((p, i) => {
    if (room.state.seats[i]?.bot) p.draft = botDraft(room.state.seats[i]!, 1, i % 3)
  })
  sendState(room)
  scheduleLock(room)
}
function scheduleLock(room: Room) {
  cancelTimer(room)
  if (room.interval) clearInterval(room.interval)
  room.state.tick = 0
  room.interval = setInterval(() => {
    if (room.state.phase !== 'plan') return
    room.state.tick = Math.min(160, room.state.tick + 2)
    sendState(room)
  }, PLAN_STEP_MS)
  room.interval.unref?.()
  room.timer = setTimeout(() => lockRound(room), PLAN_MS)
  room.timer.unref?.()
}
function lockRound(room: Room) {
  if (room.disposed || room.state.phase !== 'plan') return
  room.state.tick = 160
  if (room.interval) clearInterval(room.interval)
  room.interval = undefined
  const drafts = room.players.map((p, i) =>
    room.state.seats[i]!.hp <= 0
      ? emptyDraft(room.state.seats[i]!)
      : room.state.seats[i]?.bot
        ? botDraft(room.state.seats[i]!, room.state.round, i % 3)
        : p.draft,
  )
  // Recheck every complete draft at the authority boundary; invalid entries revert to accepted board.
  const accepted = drafts.map((d, i) =>
    quote(room.state.seats[i]!, d).ok ? d : emptyDraft(room.state.seats[i]!),
  )
  room.battle = lock(room.state, accepted)
  room.state = room.battle.view
  room.state.phase = 'combat'
  for (let i = 0; i < room.players.length; i++) {
    const p = room.players[i]!,
      s = room.state.seats[i]!
    p.draft = s.bot ? botDraft(projected(s), room.state.round + 1, i % 3) : emptyDraft(projected(s))
    p.revision = 0
    p.edits = []
  }
  sendState(room)
  room.interval = setInterval(() => stepRoom(room), TICK_MS)
  room.interval.unref?.()
}
function stepRoom(room: Room) {
  if (room.disposed || !room.battle) return
  if (room.battle.view.tick < TICKS) advance(room.battle)
  room.state = room.battle.view
  if (room.state.tick % 2 === 0) sendState(room)
  if (room.state.tick >= TICKS) {
    if (room.interval) clearInterval(room.interval)
    room.interval = undefined
    room.state = settle(room.battle)
    room.battle = undefined
    if (room.state.phase === 'finished') {
      sendState(room)
      expireLater(room)
      return
    }
    room.players.forEach((p, i) => {
      p.ready = false
      const seat = room.state.seats[i]
      if (seat?.bot) p.draft = botDraft(seat, room.state.round, i % 3)
    })
    sendState(room)
    scheduleLock(room)
  }
}
function validDraft(value: unknown): value is Draft {
  if (!value || typeof value !== 'object') return false
  const d = value as Draft
  if (!Array.isArray(d.towers) || d.towers.length > 77 || !Array.isArray(d.groups) || d.groups.length > 4)
    return false
  if (d.groups.some((x) => !['shoal', 'sprint', 'freight'].includes(x))) return false
  return d.towers.every(
    (t) =>
      t &&
      Number.isInteger(t.cell) &&
      t.cell >= 0 &&
      t.cell < 91 &&
      ['post', 'beacon', 'chime', 'eddy'].includes(t.kind) &&
      [1, 2].includes(t.tier),
  )
}
function onMessage(ws: WebSocket, p: Player, room: Room, data: ClientMessage) {
  if (data.type === 'sync') {
    notifyWelcome(room, p)
    sendState(room)
    return
  }
  if (data.type === 'leave') {
    if (room.state.phase === 'lobby') removeLobbyPlayer(room, p, ws)
    else {
      const i = room.players.indexOf(p)
      if (i >= 0 && room.state.seats[i]) room.state.seats[i]!.hp = 0
      p.ready = false
      sendState(room)
      ws.close(1000, 'left')
    }
    return
  }
  if (data.type === 'ready') {
    if (room.state.phase !== 'lobby') {
      fail(ws, 'Ready is only available in the lobby')
      return
    }
    if ((room.state.seats[room.players.indexOf(p)]?.hp ?? 0) <= 0) {
      fail(ws, 'Eliminated seats cannot ready')
      return
    }
    p.ready = !p.ready
    sendState(room)
    startMatch(room)
    return
  }
  if (data.type === 'draft') {
    if (room.state.phase === 'combat' && room.state.round >= MAX_ROUND) {
      fail(ws, 'Final wave in progress')
      return
    }
    const playerSeat = room.state.seats[room.players.indexOf(p)]
    if (!playerSeat || playerSeat.hp <= 0) {
      fail(ws, 'Eliminated seats cannot submit drafts')
      return
    }
    const now = Date.now()
    p.edits = p.edits.filter((t) => now - t < 1000)
    if (p.edits.length >= MAX_DRAFTS_PER_SEC) {
      fail(ws, 'Draft update rate exceeded')
      return
    }
    if (!validDraft(data.draft)) {
      fail(ws, 'Invalid draft')
      return
    }
    const wanted = room.state.phase === 'combat' ? room.state.round + 1 : room.state.round
    if (
      (room.state.phase !== 'plan' && room.state.phase !== 'combat') ||
      data.round !== wanted ||
      !Number.isSafeInteger(data.revision) ||
      Number(data.revision) !== p.revision + 1
    ) {
      fail(ws, 'Stale or unavailable draft')
      return
    }
    const i = room.players.indexOf(p),
      base = room.state.phase === 'combat' ? projected(room.state.seats[i]!) : room.state.seats[i]!
    const q = quote(base, data.draft)
    if (!q.ok) {
      fail(ws, q.error)
      return
    }
    p.draft = structuredClone(data.draft)
    p.revision = Number(data.revision)
    p.edits.push(now)
    sendState(room)
    return
  }
  if (data.type === 'rematch') {
    if (room.state.phase !== 'finished') {
      fail(ws, 'Rematch is only available after a match')
      return
    }
    room.rematches.add(p.token)
    const humans = room.players.filter((_, i) => !room.state.seats[i]?.bot)
    if (humans.length && humans.every((x) => room.rematches.has(x.token))) resetRematch(room)
    else sendState(room)
    return
  }
  fail(ws, 'Unknown message type')
}
function resetRematch(room: Room) {
  cancelTimer(room)
  if (room.interval) clearInterval(room.interval)
  room.interval = undefined
  const humans = room.players.filter((_, i) => !room.state.seats[i]?.bot)
  room.players.forEach((p, i) => {
    if (room.state.seats[i]?.bot) sessions.delete(p.token)
  })
  room.players = humans
  room.state = planning(
    humans.map((p) => makeSeat(p.name)),
    1,
  )
  room.state.phase = 'lobby'
  room.rematches.clear()
  room.hostToken = humans[0]!.token
  humans.forEach((p) => {
    if (p.disconnectTimer) clearTimeout(p.disconnectTimer)
    p.disconnectTimer = undefined
    p.ready = false
    p.revision = 0
    p.edits = []
    p.draft = emptyDraft(room.state.seats[humans.indexOf(p)]!)
    notifyWelcome(room, p)
  })
  sendState(room)
}
function removeLobbyPlayer(room: Room, p: Player, ws?: WebSocket) {
  const i = room.players.indexOf(p)
  if (i < 0) return
  if (p.disconnectTimer) clearTimeout(p.disconnectTimer)
  p.disconnectTimer = undefined
  room.players.splice(i, 1)
  room.state.seats.splice(i, 1)
  sessions.delete(p.token)
  p.connected = false
  p.socket = undefined
  if (room.hostToken === p.token)
    room.hostToken =
      room.players.find((x, j) => !room.state.seats[j]?.bot && x.connected)?.token ??
      room.players.find((_, j) => !room.state.seats[j]?.bot)?.token ??
      ''
  if (!room.players.some((_, j) => !room.state.seats[j]?.bot)) {
    disposeRoom(room)
    ws?.close()
    return
  }
  room.players.forEach((x) => notifyWelcome(room, x))
  sendState(room)
  if (room.players.length >= 2 && room.players.every((x) => x.ready)) startMatch(room)
  if (ws?.readyState === WebSocket.OPEN) ws.close(1000, 'left')
}
function onDisconnectTimeout(room: Room, p: Player, generation: number) {
  if (room.disposed || p.generation !== generation || p.connected) return
  p.disconnectTimer = undefined
  const i = room.players.indexOf(p)
  if (i < 0) return
  if (room.state.phase === 'lobby') {
    removeLobbyPlayer(room, p)
    return
  }
  if (room.state.phase !== 'finished' && room.state.seats[i]) room.state.seats[i]!.hp = 0
  p.ready = false
  sendState(room)
  const humans = room.players.filter((_, j) => !room.state.seats[j]?.bot)
  if (humans.length === 0 || humans.every((x) => !x.connected)) disposeRoom(room)
}
function createRoom(name: string, size: number): { room: Room; player: Player } {
  let id = roomCode()
  while (rooms.has(id)) id = roomCode()
  const p: Player = {
    token: token(),
    name,
    ready: false,
    draft: { towers: [], groups: [] },
    revision: 0,
    generation: 0,
    edits: [],
    connected: false,
  }
  const s = makeSeat(name)
  const state = planning([s])
  state.phase = 'lobby'
  const room: Room = {
    id,
    capacity: size,
    players: [p],
    hostToken: p.token,
    state,
    rematches: new Set(),
    disposed: false,
  }
  p.draft = emptyDraft(s)
  rooms.set(id, room)
  sessions.set(p.token, { room: id, player: p })
  expireLater(room)
  return { room, player: p }
}
function attach(ws: WebSocket, p: Player, room: Room) {
  p.generation++
  const generation = p.generation
  if (p.socket && p.socket !== ws) p.socket.close(4001, 'session resumed elsewhere')
  p.socket = ws
  p.connected = true
  if (p.disconnectTimer) clearTimeout(p.disconnectTimer)
  p.disconnectTimer = undefined
  ws.on('error', () => {
    /* close handler owns disconnect recovery */
  })
  if (room.state.phase === 'lobby' || room.state.phase === 'finished') expireLater(room)
  else if (room.expires) {
    clearTimeout(room.expires)
    room.expires = undefined
  }
  ws.on('message', (buf, isBinary) => {
    if (generation !== p.generation || isBinary) return
    if (rawBuffer(buf).byteLength > MAX_MESSAGE) {
      ws.close(1009, 'message too large')
      return
    }
    try {
      const msg = JSON.parse(rawBuffer(buf).toString('utf8')) as ClientMessage
      if (!msg || typeof msg.type !== 'string') throw new Error()
      onMessage(ws, p, room, msg)
    } catch {
      fail(ws, 'Malformed message')
    }
  })
  ws.on('close', () => {
    if (generation !== p.generation || !room.players.includes(p)) return
    p.connected = false
    p.socket = undefined
    p.disconnectTimer = setTimeout(() => onDisconnectTimeout(room, p, generation), DISCONNECT_GRACE_MS)
    p.disconnectTimer.unref?.()
    if (room.players.every((x) => !x.connected)) expireLater(room)
    if (room.hostToken === p.token && room.state.phase === 'lobby') {
      const next =
        room.players.find((x, i) => !room.state.seats[i]?.bot && x.connected) ??
        room.players.find((_, i) => !room.state.seats[i]?.bot)
      if (next) room.hostToken = next.token
    }
    sendState(room)
  })
  notifyWelcome(room, p)
  sendState(room)
}

async function serve(req: IncomingMessage, res: ServerResponse) {
  const base = resolve(__dirname, '../..', 'dist')
  let pathname = '/'
  try {
    pathname = decodeURIComponent(
      new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`).pathname,
    )
  } catch {
    res.writeHead(400).end('Bad request')
    return
  }
  const relative = normalize(pathname).replace(/^([/\\]|\.\.(?:[/\\]|$))+/, '')
  let file = resolve(base, relative || 'index.html')
  if (!file.startsWith(base + sep) && file !== base) {
    res.writeHead(403).end('Forbidden')
    return
  }
  try {
    const s = await stat(file)
    if (s.isDirectory()) file = join(file, 'index.html')
    const body = await readFile(file)
    res
      .writeHead(200, {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
        'cache-control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
      })
      .end(body)
  } catch {
    try {
      const body = await readFile(join(base, 'index.html'))
      res.writeHead(200, { 'content-type': MIME['.html']!, 'cache-control': 'no-cache' }).end(body)
    } catch {
      res
        .writeHead(503, { 'content-type': 'text/plain; charset=utf-8' })
        .end('Tidegrid build not found. Run npm run build first.')
    }
  }
}
export function createServer() {
  const server = createHttpServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok')
      return
    }
    void serve(req, res)
  })
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, perMessageDeflate: false })
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws' || !originAllowed(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
  })
  const lagging = new WeakSet<WebSocket>()
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (lagging.has(ws)) {
        ws.terminate()
        continue
      }
      if (ws.readyState === WebSocket.OPEN) {
        lagging.add(ws)
        ws.ping()
      }
    }
  }, 10_000)
  heartbeat.unref()
  server.on('close', () => clearInterval(heartbeat))
  wss.on('connection', (ws) => {
    ws.on('pong', () => lagging.delete(ws))
    let bound = false
    ws.on('error', () => {
      /* protocol and transport errors end through close */
    })
    ws.on('message', (buf, isBinary) => {
      if (bound) return
      if (isBinary || rawBuffer(buf).byteLength > MAX_MESSAGE) {
        ws.close(1009, 'invalid message')
        return
      }
      try {
        const msg = JSON.parse(rawBuffer(buf).toString('utf8')) as ClientMessage
        if (msg.type === 'create') {
          const size = Number(msg.size)
          if (!Number.isInteger(size) || size < 2 || size > 7) {
            fail(ws, 'Room size must be 2–7')
            return
          }
          const { room, player } = createRoom(validName(msg.name), size)
          player.socket = ws
          attach(ws, player, room)
          bound = true
          return
        }
        if (msg.type === 'join') {
          const id = typeof msg.invite === 'string' ? msg.invite.trim().toUpperCase() : ''
          const room = rooms.get(id)
          if (!room || room.state.phase !== 'lobby') {
            fail(ws, 'Room not found or already started')
            return
          }
          if (room.players.length >= room.capacity) {
            fail(ws, 'Room is full')
            return
          }
          if (room.players.some((p) => p.name.toLowerCase() === validName(msg.name).toLowerCase())) {
            fail(ws, 'Name already taken')
            return
          }
          const name = validName(msg.name),
            s = makeSeat(name),
            p: Player = {
              token: token(),
              name,
              ready: false,
              draft: emptyDraft(s),
              revision: 0,
              generation: 0,
              edits: [],
              connected: false,
            }
          room.players.push(p)
          room.state.seats.push(s)
          sessions.set(p.token, { room: id, player: p })
          p.socket = ws
          attach(ws, p, room)
          bound = true
          return
        }
        if (msg.type === 'resume' && validToken(msg.token)) {
          const record = sessions.get(msg.token),
            room = record && rooms.get(record.room),
            p = record?.player
          if (!room || !p || room.disposed) {
            fail(ws, 'Session expired')
            return
          }
          attach(ws, p, room)
          bound = true
          return
        }
        fail(ws, 'Create, join or resume a room first')
      } catch {
        fail(ws, 'Malformed message')
      }
    })
  })
  server.on('close', () => {
    for (const room of rooms.values()) disposeRoom(room)
    wss.close()
  })
  return server
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createServer()
  const port = Number(process.env.PORT ?? 3000)
  server.listen(port, '0.0.0.0', () => console.log(`Tidegrid server listening on ${port}`))
}
