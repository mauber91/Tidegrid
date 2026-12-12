// Full wall-clock integration check. It runs against an ephemeral loopback server.
import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import { WebSocket } from 'ws'
import { createServer } from '../apps/server/index.ts'

const app = createServer()
app.listen(0, '127.0.0.1')
await once(app, 'listening')
const address = 'ws://127.0.0.1:' + app.address().port + '/ws'
const peers = []
async function connect(first) {
  const ws = new WebSocket(address)
  const peer = { ws, frames: 0, bytes: 0, send: (msg) => ws.send(JSON.stringify(msg)) }
  peers.push(peer)
  ws.on('message', (buf) => {
    const m = JSON.parse(buf)
    peer.frames++
    peer.bytes += buf.length
    if (m.type === 'error') peer.error = m.message
    else if (m.type === 'welcome') peer.welcome = m
    else peer.frame = m
  })
  await once(ws, 'open')
  peer.send(first)
  await until(() => peer.welcome && peer.frame)
  return peer
}
async function until(check, timeout = 35000) {
  const start = Date.now()
  while (!check()) {
    for (const p of peers) if (p.error) throw Error(p.error)
    if (Date.now() - start > timeout) throw Error('Timed out waiting for the room')
    await new Promise((r) => setTimeout(r, 30))
  }
}
try {
  const a = await connect({ type: 'create', size: 7, name: 'Alpha' })
  const b = await connect({ type: 'join', invite: a.welcome.invite, name: 'Beta' })
  for (const p of [a, b]) p.send({ type: 'ready' })
  await until(() => a.frame.state.phase === 'plan' && b.frame.state.phase === 'plan')
  assert.equal(a.frame.state.seats.length, 7)
  assert.equal(a.frame.state.gate, 0)
  const towers = [30, 60, 73].map((cell) => ({ cell, kind: 'beacon', tier: 1 }))
  const draft = { towers, groups: ['shoal', 'shoal'] }
  for (const p of [a, b]) p.send({ type: 'draft', round: 1, revision: 1, draft })
  await until(() => a.frame.state.phase === 'combat' && b.frame.state.phase === 'combat')
  assert.equal(a.frame.state.seats[0].bank, 8)
  a.send({ type: 'draft', round: 2, revision: 1, draft })
  await until(() => a.frame.revision === 1)
  assert.deepEqual(b.frame.draft.groups, [])
  b.ws.close()
  await once(b.ws, 'close')
  const reconnected = await connect({ type: 'resume', token: b.welcome.token })
  assert.equal(reconnected.welcome.me, 1)
  await until(() => a.frame.state.round === 2 && reconnected.frame.state.round === 2)
  assert.equal(a.frame.state.gate, 1)
  assert.deepEqual(a.frame.draft, draft)
  assert.equal(a.frame.revision, 1)
  assert.deepEqual(a.frame.state.seats, reconnected.frame.state.seats)
  assert.equal(a.frame.state.seats[0].bank, 40)
  console.log(
    'Seven seats, two clients, mid-wave resume, draft carry and ledger passed.',
    a.frames,
    'frames,',
    a.bytes,
    'payload bytes for host.',
  )
} finally {
  for (const p of peers) p.ws.terminate()
  app.close()
}
