import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from '../apps/server/index.ts'
import { WebSocket } from 'ws'
import type { Draft, Snapshot } from '../packages/shared/index.ts'

type Message = Record<string, any>
type Peer = { ws: WebSocket; messages: Message[] }

function connect(url: string, initial: Message): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url),
      messages: Message[] = []
    ws.on('message', (data) => {
      let message: Message
      try {
        message = JSON.parse(data.toString()) as Message
      } catch {
        return
      }
      messages.push(message)
    })
    ws.once('error', reject)
    ws.once('open', () => {
      ws.send(JSON.stringify(initial))
      resolve({ ws, messages })
    })
  })
}

function latest(peer: Peer, type: string): Message | undefined {
  return [...peer.messages].reverse().find((m) => m.type === type)
}

async function waitFor(
  peer: Peer,
  predicate: (m: Message) => boolean,
  timeoutMs = 2500,
  after = 0,
): Promise<Message> {
  const prior = peer.messages.slice(after).find(predicate)
  if (prior) return prior
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      peer.ws.off('message', onMessage)
      reject(new Error('Timed out waiting for server message'))
    }, timeoutMs)
    const onMessage = (data: Buffer) => {
      try {
        const m = JSON.parse(data.toString()) as Message
        if (predicate(m)) {
          clearTimeout(timer)
          peer.ws.off('message', onMessage)
          resolve(m)
        }
      } catch {
        /* ignore malformed frames */
      }
    }
    peer.ws.on('message', onMessage)
  })
}

const send = (peer: Peer, value: Message) => peer.ws.send(JSON.stringify(value))

test('real WebSocket room protects pending drafts and resumes the same session', async (t) => {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address === 'object')
  const url = `ws://127.0.0.1:${address.port}/ws`
  const peers: Peer[] = []
  t.after(async () => {
    for (const p of peers) if (p.ws.readyState < WebSocket.CLOSING) p.ws.close()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  const a = await connect(url, { type: 'create', name: 'North', size: 2 })
  peers.push(a)
  const welcomeA = await waitFor(a, (m) => m.type === 'welcome')
  assert.match(welcomeA.token, /^[A-Za-z0-9_-]{40,50}$/)
  const invite = welcomeA.invite as string
  const b = await connect(url, { type: 'join', name: 'South', invite })
  peers.push(b)
  const welcomeB = await waitFor(b, (m) => m.type === 'welcome')
  assert.equal(welcomeB.room, welcomeA.room)
  assert.equal(welcomeB.me, 1)

  send(a, { type: 'ready' })
  await waitFor(a, (m) => m.type === 'state' && m.ready?.[0] === true)
  send(b, { type: 'ready' })
  const started = await waitFor(a, (m) => m.type === 'state' && m.state?.phase === 'plan')
  assert.equal((started.state as Snapshot).round, 1)

  const privateDraft: Draft = { towers: [{ cell: 30, kind: 'beacon', tier: 1 }], groups: [] }
  const priorBMessages = b.messages.length
  send(a, { type: 'draft', round: 1, revision: 1, draft: privateDraft })
  const stateA = await waitFor(a, (m) => m.type === 'state' && m.revision === 1)
  const stateB = await waitFor(b, (m) => m.type === 'state' && m.revision === 0, 2500, priorBMessages)
  assert.deepEqual(stateA.draft, privateDraft)
  assert.deepEqual(
    stateB.draft,
    { towers: [], groups: [] },
    'one seat never receives another seat’s pending edit',
  )
  assert.deepEqual(stateB.state.seats[0].towers, [], 'unlocked tower placements stay private')

  const token = welcomeA.token as string
  const beforeDisconnect = b.messages.length
  a.ws.close()
  await once(a.ws, 'close')
  await waitFor(b, (m) => m.type === 'state' && m.connected?.[0] === false, 2500, beforeDisconnect)
  const recovered = await connect(url, { type: 'resume', token })
  peers.push(recovered)
  const resumeWelcome = await waitFor(recovered, (m) => m.type === 'welcome')
  assert.equal(resumeWelcome.me, 0)
  const recoveredState = await waitFor(recovered, (m) => m.type === 'state')
  assert.deepEqual(recoveredState.draft, privateDraft, 'resume retains the accepted pending draft')
  assert.equal(recoveredState.revision, 1)
  await waitFor(b, (m) => m.type === 'state' && m.connected?.[0] === true, 2500, beforeDisconnect)

  assert.deepEqual(
    recoveredState.state.seats.map((s: any) => s.towers),
    [[], []],
    'pending drafts stay outside the public snapshot',
  )
  send(recovered, {
    type: 'draft',
    round: 1,
    revision: 2,
    draft: {
      towers: [
        { cell: 30, kind: 'beacon', tier: 1 },
        { cell: 30, kind: 'post', tier: 1 },
      ],
      groups: [],
    },
  })
  await waitFor(recovered, (m) => m.type === 'error' && m.message === 'OCCUPIED')
  assert.equal(latest(recovered, 'state')?.revision, 1, 'rejected edits do not replace an accepted revision')
})
