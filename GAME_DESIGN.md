# Tidegrid

**A browser strategy game for two to seven players**  
Game design and engineering plan · Revision 0.1

Two players defend separate tidal canals. Each builds a maze of signal towers and spends the same currency to send boats through the other canal. The entrance changes sides every round. A clever bend that saves the west gate can leave the east gate wide open.

> **The first playable milestone** is a single browser tab where you can place three towers, run the same six boats from either entrance, and explain every leak. Finish this before building the lobby.

## What to ship, in order

| Release | What the player can do | Decision it answers |
|---|---|---|
| Local lab | Edit a canal and replay a fixed wave | Does a layout change the outcome predictably? |
| Practice | Play a full match against a scripted rival | Does saving, building or sending feel consequential? |
| Private duel | Share a link and finish a real-time 1v1 | Can two browsers agree through lag and reloads? |
| Group beta | Fill 2–7 seats with friends or bots | Does attacking a neighbor stay fair after eliminations? |

## How to use this plan

| Pages | For the person working on |
|---|---|
| 02–07 | Rules, route finding, economy, combat and verified test cases |
| 08–10 | Interface, browser rendering and simulation boundaries |
| 11–14 | Networking, session recovery, group play and operations |
| 15–17 | Bot behavior, balance experiments, performance and QA |
| 18–20 | Delivery estimates, first implementation tasks and references |

Assume one experienced React and TypeScript engineer, desktop-first controls, landscape tablet support and one hosting region. The numbers below are starting values to test. The verified opening cases cover a small subset of the proposed game.

# A complete match

A player starts with **12 integrity, 100 credits and zero bonus income**. Both players see the same active gate. West opens on odd rounds and east on even rounds. Teach the first match through a paused practice scenario.

## The thirty-second round

| Time | What happens | What players can change |
|---|---|---|
| 0–8 s | Planning. Show both routes, active gate, projected balance and countdown. | Build, sell, upgrade and queue outgoing groups. Undo any current draft edit. |
| At 8 s | Lock the last accepted draft for every seat together. Reveal the two layouts and outgoing manifests. | No retroactive commands. Show a clear lock animation. |
| 8–30 s | Resolve boats for 440 ticks. Show damage and exits live. After a lane clears, show its recap. | Prepare the next draft while watching the current wave. |
| At 30 s | Resolve all lanes together. Check eliminations, then pay survivors if another round starts. | Carry the accepted next draft into the next planning window. |

A round lasts 600 ticks at 20 Hz. Round 1 begins after both players confirm readiness. Give new players unlimited time in the tutorial. During combat, provide a toggle between the live canal and the editable next-round preview. The latter assumes survival and uses the next guaranteed payout.

## Winning and ties

Each boat that exits costs its listed integrity damage. No life is transferred. Track raw loss for the recap and clamp displayed integrity to zero. Finish the full wave even after lethal damage so resolution never depends on seat order.

- If exactly one seat survives, that player wins. If all remaining seats fall in the same wave, those seats draw.
- After round 16, rank surviving seats by integrity, then total integrity damage dealt by their paid boats. A remaining tie is shared. Exclude neutral boats and overkill beyond the victim’s remaining integrity. Resolve simultaneous exits by stable boat ID.
- An active match lasts at most eight minutes of simulation time. Never pay after the deciding wave. A rematch resets the bank, replay ID, draft revision and seat order.

## Keep the first build focused

Ship one board, one ruleset, instant tower hits and private invites. Defer public matchmaking, ranked progression, player accounts, free-form chat, cosmetics, user-generated maps, flying boats, physics collisions and mobile portrait play.

# Canals and route validation

Each player owns a **7 × 13** grid. Use zero-based coordinates from the upper left. Entrances are (1,0) and (5,0). The common exit is (3,12). Rows 0 and 12 are walkable and reserved. The other 77 cells accept one structure each. Boats share cells freely.

## Compute one distance field for both gates

All moves cost one. Flood the open cells from the exit with breadth-first search. For each gate, follow neighbors with a distance exactly one lower. Break ties in the order **down, left, right, up**. The same board always produces the same path regardless of placement order.

```text
validate(nextBoard)
  check dimensions, reserved rows, structure IDs and occupancy
  dist = breadthFirstSearch(exit, openCells)
  for gate in [west, east]
    if dist[gate] == -1   reject BLOCKED
    if dist[gate] > 30    reject TOO_LONG
    paths[gate] = walkDownDistances(gate, dist, fixedOrder)
  return paths
```

Keep a 91-element signed distance array with −1 for unreachable cells. Use a queue with a read index. There are at most 91 visits and four neighbor checks per visit. Recompute on a structure change or new hover cell. Do no path searches during movement.

## What the player sees

The open board takes 14 steps from either side. Preview the proposed active path as a solid line and the other as a dashed line with gate labels. Show both lengths before and after a placement. If a change fails, keep the previous board and identify the affected gate.

> **Route exercise.** Block x = 1–6 on rows 3 and 9, then x = 0–5 on row 6. The resulting west path takes 28 steps and east takes 32. Reject this layout even in a west round. Removing the whole row-9 barrier makes it legal.

## Why the limit matters

A boat travels at least 80 thousandths of a tile per tick after slow effects. The longest legal route needs at most 375 moves. With a final spawn at tick 60, that boat resolves by the end of tick 434, leaving five ticks in the 440-tick window. Keep this as a build-time invariant whenever content changes.

# Spending and income

The currency decision should be visible on every action. An extra Beacon costs 24 now. Two cheap groups cost 20 and add four credits to each later payout. The defender can see the opponent’s last layout and current integrity, while upcoming purchases remain private.

## Ledger contract

| Entry | Proposed rule |
|---|---|
| Round 1 | Start with 100. No separate opening stipend. |
| Build or upgrade | Charge the catalog price on lock. The draft reserves it immediately. |
| Sell | Refund floor(60% of total invested cost) on a previously locked structure. Removing a new draft placement just cancels it. |
| Send | Up to four paid groups per round. Pay on lock. No refunds after lock. |
| Future income | Add group bonuses to the permanent bonus, capped at 42. Credit 28 plus the updated bonus at the next surviving round start. |
| Kills and leaks | No cash reward. Both are already reflected in survival and pressure. |

Rebuild a draft from the immutable opening ledger after each edit. Represent existing structures by ID and final tier. Disallow downgrades or selling and retaining the same ID. Compute sales before new costs. Give an explicit warning when the cap clips a group’s bonus.

## Worked opening

Buy Beacons at (2,4), (4,8) and (3,10) for 72. Send two Shoals for 20. Eight credits remain. If you survive, round 2 starts with **8 + 28 + 4 = 40**. You can now afford a 36-credit Chime or another Beacon plus a Shoal. The opponent chooses their own sends independently.

| Group | Price | Bonus per later round | Full payouts to recover cost |
|---|---:|---:|---:|
| Shoal | 10 | +2 | 5 |
| Sprint | 17 | +2 | 9 |
| Freight | 27 | +1 | 27, beyond the match |

With no clipping, a round 11 Shoal exactly recovers its price by round 16. A round 12 Shoal recovers only eight. A late send needs to justify its cost through pressure. Hide future income projections in the final round.

## What to measure

Log the round of the first upgrade, the first time a player hits the income cap, credits left unused at lock and the share of spending on each group. If frequent wins come from buying only Shoals, adjust bonus or group size before changing the base stipend.

# The first content set

Use flat shapes in the prototype. A tower has a distinct silhouette and one purpose. Buy levels with credits. Each upgrade keeps the tower on its cell and preserves the base firing interval and range.

## Structures

| Name | Cost | Radius | Interval | Tier 1 effect | Tier 2 cost and effect |
|---|---:|---:|---:|---|---|
| Post | 6 | — | — | Occupies a cell and bends paths | None |
| Beacon | 24 | 2.5 | 8 ticks | 12 damage to one boat | 28 for 25 damage |
| Chime | 36 | 2.25 | 20 ticks | 18 damage within 1.1 of target, including target | 40 for 38 damage |
| Eddy | 30 | 2.5 | 16 ticks | 5 damage and 20% slow for 20 ticks | 32 for 12 damage and 32 ticks of slow |

Beacon damage averages 30 per second under continuous fire. Chime averages 18 per target per second and gains value against clusters. Eddy buys time inside other towers’ radii. Posts are inexpensive, but a longer route provides little value when boats pass outside the coverage area.

## Boats and groups

| Group | Contents | Base HP each | Movement per tick | Loss per exit |
|---|---|---:|---:|---:|
| Neutral | 2 Skiffs, automatic | 40 | 100 | 1 |
| Shoal | 2 Skiffs | 40 | 100 | 1 |
| Sprint | 2 Gliders | 28 | 160 | 1 |
| Freight | 1 Barge | 150 | 100 | 3 |

Distances use 1,000 units per tile. Scale HP using integer arithmetic. Let k = round − 1. Set HP to floor(base × (100 + 18k + 2k²) / 100). A Skiff has 40 HP on round 1, 129 on round 8 and 328 on round 16. Treat that curve as a hypothesis.

## Form a wave

Launch neutral boats at combat ticks 0 and 10. Start successive paid groups at ticks 20, 40, 50 and 60. For a two-boat group, add 10 ticks for the second boat, capped at 60. Preserve purchase order on ties. A maximum wave has ten boats per lane. A player can reorder paid groups until lock.

The first milestone needs only Beacon, Skiff and an empty grid. Introduce Posts and the second gate before adding Chime, Eddy and the other groups. Each addition needs a replay fixture that demonstrates its intended advantage.

# Resolve each tick deterministically

The simulation has one job. Given a versioned ruleset, starting state and ordered inputs, produce the same state on every run. Make timing, target selection and rounding explicit so a bug report can become a small test.

## Combat order

1. **Spawn.** Insert all boats due on this tick in manifest order. Assign each a stable ID using round, defending seat and manifest index. Spawn progress is zero.
2. **Fire.** Visit structures by ascending row-major cell ID, y × 7 + x. A tower can shoot when tick ≥ readyAt. All towers are ready at combat tick 0. A tower with no target remains ready.
3. **Select.** Test squared distance against inclusive squared radius, from tower center to boat center. Choose greatest path progress, then smallest boat ID. Towers see through structures. A Chime selects its primary in range and can splash beyond tower range.
4. **Apply.** Resolve damage immediately. Remove killed boats before the next tower picks. Advance readyAt to tick + interval only on a shot. An Eddy sets slowUntil to max(previous, tick + duration). Multiple slows refresh without stacking.
5. **Move.** Add the boat’s normal speed, or floor(speed × 80 / 100) while tick < slowUntil. Slow applies on the hit tick. Resolve crossings in stable ID order. A boat killed this tick cannot also leak.
6. **Publish.** Emit the tick’s kills, impacts and exits. Record integrity and damage attribution. At tick 439 assert that no boats or spawns remain. Report an invariant violation and void the match if this fails.

## Movement without floating-point drift

A path of length L stores L + 1 cell centers. A boat stores only distance z along that path. For z below L × 1,000, calculate the center in thousandths of a tile as follows.

```text
i = floor(z / 1000)
f = z % 1000
position = path[i] * (1000 - f) + path[i + 1] * f
```

Use these coordinates in game rules. Convert to pixels only while drawing. The renderer can add a small cosmetic offset for overlapping boats. Never feed that offset back into targeting.

> **Ordering test.** Two ready Beacons see the same 12-HP boat and a second one behind it. The first destroys the leader. The second must hit the next boat. Keep the same result after reversing the structure insertion order.

# Six repeatable opening tests

These cases were executed with the companion Node script. Each uses the round-1 health values, two neutral Skiffs and two incoming Shoals. For comparison, run the same unscaled wave from each gate. The east run is a test override, independent of the normal round schedule.

| Layout and cost | Beacon coordinates | West kills / leaks | East kills / leaks |
|---|---|---:|---:|
| A · 48 | (2,4), (2,8) | 5 / 1 | 0 / 6 |
| B · 48 | (2,4), (4,8) | 1 / 5 | 1 / 5 |
| C · 72 | (2,4), (4,8), (3,10) | 6 / 0 | 6 / 0 |

<!--BOARDS-->

## What the result tells us

In A, both Beacons cover the west approach. The last boat exits on tick 189 with four HP. B spreads the same budget and damages several boats without finishing them. C adds coverage where the two approaches converge near the outlet. It fires exactly 24 times and clears either wave. Every listed path has 14 steps.

**A cheaper solution exists.** Of all 2,926 two-Beacon layouts, only three clear this wave from both gates. All place one Beacon at (3,10). The other goes at (3,8), (3,9) or (3,11). Each saves 24 credits over C. Check whether that outlet cell stays dominant against faster boats and later waves.

## How to use the companion

Run `node tidegrid-check.mjs --sweep` to reproduce the layout search with Node.js. Omit the flag to run just the fixtures. The script prints shot counts, kill ticks and leak records. It also checks reserved cells, duplicates, blocked routes, excessive detours and insertion-order independence.

Use the expected outputs as test data for the real TypeScript engine. Keep the small reference implementation separate. This makes it possible to catch mistakes introduced by rendering, new content or server changes. The script omits the full economy, multiplayer and the other tower types.

# The player interface

The most important piece of information is where the next boat will go. Put the active gate, valid placement preview and time to lock in the player’s immediate field of view. Keep the maze visible while choosing sends.

## Desktop layout

| Region | Contents and interactions |
|---|---|
| Top strip | Round, phase, clock, integrity, spendable credits and projected next payout. A lock icon switches to a check after server acknowledgement. |
| Left palette | Four structure cards with hotkeys 1–4. Selecting one shows price, range and effect. Show the upgrade or sell controls when a structure is selected. |
| Center | Own board with coordinates in debug mode. Hover a cell to preview cost, range and both revised paths. Click to commit. Escape cancels the tool. |
| Right panel | Opponent’s most recently locked board, gate indicator, integrity and incoming history. Never reveal private draft edits. |
| Bottom strip | Group cards, four ordered slots, next-round bonus and undo. Allow keyboard slot movement and removal. Show the exact lock deadline. |

## Interaction states that need explicit design

- **Invalid edit.** Hatch the cell and name the reason, such as “East route would take 32 steps. Maximum 30.” Keep the previous valid route. Never charge for a rejected edit.
- **Combat.** Default to the live board. A visible “Plan round 2” action switches to the next board with a persistent preview label. Keep live integrity visible and summarize any exits. Return to the draft view on planning start.
- **Connection loss.** Keep a clearly labeled local preview, freeze submission and show the last acknowledged revision. After recovery, compare revisions and ask the player before resubmitting stale changes.
- **Touch and keyboard.** Tap once for a preview, again to commit. Provide arrow-key cell navigation, Enter to place, Escape to cancel, undo, visible focus and text alternatives for gate and route status. Use large touch targets and a drawer for scouting on narrow screens.

## Teach through a 90-second exercise

Pause the clock. Start with A and show the east leak. Let the player rearrange the opening draft into C for free before lock. Replay the six boats, then let them spend 20 on two Shoals. Show the next balance changing to 40. Finish with an unassisted round against a bot. Track where players need a hint.

# Browser and server architecture

Use a pnpm TypeScript workspace with a Vite client, React for controls, PixiJS for the board and a Node.js room process for online matches. Keep the simulation package runnable from a command line. This allows a bot, a replay and a live room to exercise the same code.

## Responsibility by package

| Directory | Owns | Boundary |
|---|---|---|
| apps/web | Menu, room join, HUD, audio, settings, input and canvas lifecycle | Sends intents. Reads snapshots and local preview state. |
| packages/sim | Board validation, pricing, manifests, combat, outcomes and state hashing | No React, browser APIs, sockets, wall time or unseeded randomness. |
| packages/content | Versioned catalogs, map definitions and constraints | Plain data validated once on boot. Immutable for a live match. |
| packages/protocol | Runtime schemas, message types and compatibility checks | Reject unknown versions and invalid bounds before touching a room. |
| packages/view | PixiJS renderer, asset atlas, projection and animation | Read-only state. No game-rule callbacks from animation completion. |
| apps/rooms | HTTP joins, socket sessions, tick scheduler, visibility and results | Owns online state. One writer per match. |
| apps/lab | Scripted bots, replay runner, scenario sweeps and load clients | Imports simulation and protocol. Runs without a GPU. |

## One screen, two transports

Define a MatchConnection interface with submitDraft, subscribe, requestSnapshot and close. Local practice uses an in-process adapter with a bot. Online play sends the same draft through a WebSocket. Both publish the same player-specific view model. Only the adapter and clock ownership change.

## React integration

Create the match controller once per mounted game view. Mount Pixi inside a ref and explicitly dispose the ticker, listeners, textures owned by the match and network subscriptions. Test remounting in development.

Expose immutable, cached HUD slices with useSyncExternalStore. Publish only changes to visible figures or phase. The canvas reads interpolated positions directly on its frame callback. Avoid component renders for every boat on every frame.

## Rendering priorities

Use PixiJS with WebGL as the initial renderer. Layer static grid, route overlays, structures, boats, effects and selection. Resize from logical board bounds and invert the camera transform for hit testing. Rebuild the grid on resize, cache textures, cap device pixel ratio on slower devices and allow reduced motion.

# Engine contract and replay

An immutable public state boundary simplifies tests. Inside a room, reuse arrays if profiling justifies it. Keep each player’s pending plan separate from the active combat board so next-round edits cannot reroute live boats.

## Core types and functions

```typescript
type Structure = { id: number; cell: number; kind: Kind; tier: 1 | 2 }
type Draft = {
  round: number
  revision: number
  keep: { id: number; tier: 1 | 2 }[]
  add: { cell: number; kind: Kind; tier: 1 | 2 }[]
  groups: GroupKind[]
}
type Boat = {
  id: number; source: number | null; kind: BoatKind
  progress: number; hp: number; slowUntil: number
}
type Lane = {
  towers: Structure[]; path: number[]; boats: Boat[]
  readyAt: number[]; integrity: number; pending: Spawn[]
}
```

| Operation | Required behavior |
|---|---|
| validateDraft(base, draft) | Verify round, IDs, uniqueness, tier changes, groups, budget and routes. Return a priced candidate or a typed rejection. |
| lockRound(state, drafts) | Freeze every accepted layout. Assign new structure IDs in cell order. Compute destinations, debit costs, update bonuses and generate manifests. |
| stepCombat(state) | Advance one integer tick using page 06. Return ordered events and the next state. No socket writes. |
| finishRound(state) | Resolve exits, credit paid damage, eliminate seats, choose winners or build next-round bases. |
| project(state, seat) | Return public locked state plus only that seat’s private draft. Exclude secrets and future bot actions. |

Missing old IDs in keep represent a sale. New structures may be purchased directly at tier 2 for both costs. Canceling a sale restores the old ID. Issue fresh IDs on every new purchase. Reject duplicates across all lists.

## Replay format

Store engine build ID, ruleset hash, seed, seat order, locked drafts, disconnect forfeits and a per-round canonical state hash. Sort entities by ID and serialize integers in a documented order before hashing. Exclude names, session credentials, wall clocks and effects. Retain an engine build for each supported replay version. Refuse incompatible versions with a clear explanation.

For debugging, rerun from the last matching round and compare the first divergent tick’s targets, damage and progress. Record accepted draft edits separately only if testing the planning UI.

# Private matches and commands

Serve the web build and game API under one origin. A friend opens an invite URL, chooses a display name, joins the waiting room and clicks Ready. Generate an unpredictable invite token. Redeem it for a guest session, strip it from the visible URL and keep it out of logs.

## Thin transport contract

| Message | Direction and purpose |
|---|---|
| POST /rooms | Create a private room with seat count and ruleset. Return room ID, invite and guest session. |
| POST /rooms/{id}/join | Redeem an invite. Atomically reserve one open seat. Reject full, expired or started rooms. |
| hello / welcome | Open a secure WebSocket using the session. Check protocol and build versions. Return seat, rules hash, server tick and current snapshot. |
| setDraft / accepted | Send the desired complete plan. Confirm the accepted revision, normalized price and projected payout. |
| rejected | Return code, rejected revision, latest accepted revision and canonical draft. Keep the previous valid plan. |
| locked / sync | Announce locked boards and manifests, then publish compact state snapshots with authoritative ticks. |
| finished / rematch | Return placements, damage breakdown, reason and replay ID. Start a fresh match after consent. |

## Example submission for the opening on page 04

```json
{
  "type": "setDraft", "match": "m42", "round": 1, "revision": 5,
  "keep": [],
  "add": [
    {"cell": 30, "kind": "beacon", "tier": 1},
    {"cell": 60, "kind": "beacon", "tier": 1},
    {"cell": 73, "kind": "beacon", "tier": 1}
  ],
  "groups": ["shoal", "shoal"]
}
```

The server derives the seat from the authenticated socket. It computes the 92-credit charge. The client cannot choose the balance, source, destination, clock, seed or damage. Use one complete plan per message so a missing earlier edit cannot leave a half-built maze.

## Revision rules

Scope revisions to match, seat and target round. Start with revision 0, retaining existing towers and sending nothing. Accept higher revisions, including gaps. Return the cached acknowledgement for identical retries. Reject conflicting reuse or stale revisions. A failed edit never replaces a valid one. Apply an input only if received before the monotonic deadline. Drain eligible inputs before locking. Test just before, exactly at and just after that deadline.

# Timing and recovery

A tower game can tolerate a short visual delay because the combat board is frozen. Start with **20 simulation ticks per second, ten state updates per second and a 150 ms render buffer**. These are proposed settings to profile.

## Three clocks

| Clock | Owner | Implementation |
|---|---|---|
| Simulation | Node room, or local practice adapter | Consume fixed 50 ms steps from monotonic elapsed time. Preserve the remainder. |
| Network | Room publisher | Every two ticks send the latest visible state. Send reliable lock, result and command responses immediately. |
| Display | Browser | Use requestAnimationFrame. Sample two snapshots around estimated server time minus the render buffer. |

Interpolate progress on the shared route, then project onto its segments. Interpolating screen coordinates directly can make a boat cut through a corner. Interpolate only between matching round, entity and path IDs. When data runs out, hold the last position. Never fabricate a hit or leak.

## What crosses the wire

Send static paths and structures on phase change or full recovery. Frequent frames carry tick, round, integrity, active boat tuples, cooldowns as needed and numbered cosmetic events. Make each frequent frame independently decodable against the active layout. Include a layout version. If it differs, request the full layout.

Use JSON during the first playtest. Measure bytes before introducing binary encoding. Replace superseded unsent frames in the application queue. If the socket buffer keeps growing, pause frame publishing and require a fresh snapshot on recovery. Keep control messages bounded and close a persistently stalled connection.

## Reloads and disconnects

1. Send a heartbeat every five seconds. Mark the seat disconnected after three missed heartbeats or a socket close. Preserve the last accepted draft. The room continues.
2. Retry with short exponential backoff and jitter, capped at five seconds. Resume the same seat using its guest session. Invalidate the old socket generation to prevent two writers.
3. Send a full snapshot including phase, tick, layout, active boats, pending spawns, latest private revision and deadline. Discard the browser’s old interpolation buffer and expired actions.
4. After 45 seconds continuously disconnected, mark a forfeit for the next settlement. Rejoining before expiry clears the pending timeout. Resolve group routing only between rounds.

A hidden browser can stop running animation callbacks. On visibility return, request current state before enabling controls. Local practice can pause while hidden. Online play follows the server clock. If a server stalls, cap catch-up work per callback, keep outstanding ticks and stop admitting rooms while overloaded.

# From two seats to seven

Use the exact duel engine for each lane. Extend the room’s routing function and settlement rules. Keep the duel as the default mode until group tests show that players understand incoming pressure.

## Give everyone one opponent in each direction

Shuffle occupied seats once with the match seed. At each lock, take surviving seats in that order. Each seat sends to the next surviving seat, wrapping at the end. Show “Receiving from” and “Sending to” labels plus the previous locked board of each neighbor.

| Round | Live order | Paid waves | Settlement |
|---|---|---|---|
| 4 | A, B, C, D | A → B, B → C, C → D, D → A | B and D lose their last integrity. Their paid waves still resolve. |
| 5 | A, C | A → C, C → A | Apply the same two-seat rules as a private duel. |

At lock, bind a draft’s groups to the current neighbor. Avoid storing an opponent ID in an advance draft because that seat may disappear before the next round. Display “Target may change” while the current wave is live. Give all survivors the next planning window to revise.

## Edge cases to decide before the first group test

- **Bots.** Fill open seats only before Ready. Add a visible bot badge. Use the same budget, timing and public information as human players.
- **Host leaves.** Transfer lobby control to the earliest remaining human. During the match the host has no privileged controls. End empty rooms and record the reason.
- **Concurrent losses.** Rank eliminated seats by elimination round and share placement for seats eliminated together. A timed-out seat cannot win. If everyone forfeits, mark the room abandoned.
- **Watching.** Eliminated players can observe public locked boards. Hide pending plans and future manifests. Rate-limit view changes. Disable spectator chat for the first release.
- **Rematch.** Keep consenting players, reopen vacant seats and generate a fresh seat permutation. Never reuse the previous room’s command stream.

## Group release gate

Exercise 2, 3, 4, 5, 6 and 7 seats. For every surviving subset of at least two, prove each seat has exactly one incoming and outgoing edge, no self-edge and no destination outside the survivor list. For seven seats that means testing 120 subsets. Include two adjacent eliminations, a host timeout and a final simultaneous draw.

# Deploy a small private beta

Start in one region with a static web build and one persistent Node process. Serve HTTPS and secure WebSockets behind a reverse proxy. A single process can keep room state in memory while the team learns the real match size. Avoid introducing distributed state until the load test calls for it.

## Operational boundaries

| Component | Private beta | When it changes |
|---|---|---|
| Web assets | Fingerprinted assets with long cache life. Revalidate the HTML entry. Keep prior compatible builds during a deployment. | Add an asset CDN for geographic demand. |
| Rooms | In-memory map keyed by room ID. Give every match one writer and an expiry timer. | Route joins to room owners when one process reaches tested capacity. |
| Results | Local SQLite on persistent storage, or managed Postgres. Store match metadata and a unique result per match ID. | Separate result writes and analysis once traffic warrants it. |
| Replays | Compressed versioned command log, bounded retention, no session tokens. | Move large blobs to object storage. |
| Monitoring | Structured stdout logs, room counts, event-loop delay, tick duration, reconnects and rejection rates. | Add alerts based on measured beta baselines. |

Mark a process draining before release, disallow new rooms and let active matches finish. On a crash in the first beta, report an interrupted match and offer a rematch. Browser reconnection alone cannot recover a lost process. Add checkpoint restore only after validating demand.

## Trust boundaries

Use secure, HttpOnly, same-site session cookies. Check the WebSocket Origin against a strict allowlist. Validate membership and permissions on every message. Apply bounds before allocating arrays. Begin with an 8 KiB client message limit, ten draft updates per second per seat and a small burst allowance. Coalesce pointer movements locally. Test worst-case legal plans against that limit.

Treat names as text, limit their length and exclude raw invite URLs, session tokens and private draft bodies from logs. Expire unused lobbies after 15 minutes. Set a short replay retention policy for playtests, disclose it and provide a way to delete stored results.

## Capacity and cost model

Measure outbound bytes per second per player at the socket. At an illustrative 6 KiB/s, a full eight-minute seven-seat match sends about 19.7 MiB of payload before transport overhead. Multiply measured bytes by player-seconds and provider egress rates. Add the instance, storage and logging costs. Do not quote a hosting budget from an unmeasured room.

Use readiness checks for new-room admission and a separate liveness check for a stuck process. Roll back when builds disagree on protocol, room creation fails or authoritative ticks fall behind repeatedly.

# Bots and balance experiments

Use bots as repeatable opponents and regression tests. A transparent policy is easier to tune than a learned model at this stage. Give every bot the player-visible state, a seeded tie-breaker and the same draft validator and deadline as a human.

## A first useful bot

1. Generate legal edits near the active path, its turns and shared outlet. Include saving the bank, an inexpensive Post, one upgrade and several basic tower placements.
2. For each candidate, simulate the active gate against neutral-only, two Shoals, a Sprint mix and a Freight mix. Discard scenarios impossible under the public rules. Score the next gate separately using its projected HP.
3. Start with a defensive penalty of five per expected integrity lost now, two per expected loss next round and 100 per lethal scenario. Keep the three best affordable defensive candidates.
4. For remaining credits, evaluate ordered sends against the rival’s last locked board. Reward predicted paid damage and the actual future value of income after the cap. Let a conservative bot reserve 12 credits. Let an aggressive bot accept more defensive risk.
5. Budget a fixed number of candidates per decision for reproducibility. Submit the best legal plan found. Run the search outside the room’s tick loop. If it misses the deadline, use the last accepted fallback.

## Probes to run before tuning

| Suspected problem | Experiment | First adjustment to try |
|---|---|---|
| Outlet towers always win | Extend the 2,926-pair search from page 07 to three group mixes and later rounds. Compare against upgrades and Posts. | Move the exit approach or reduce overlapping coverage. |
| Early income snowballs | Mirror a Shoal-heavy bot against a defensive one. Swap seats and vary opening budgets. | Reduce the cap or shift a few credits to the guaranteed payout. |
| Long late stalemates | Plot surviving integrity and damage by round. Inspect round-16 shared wins. | Increase late HP growth or change Freight pressure. |
| Too much waiting | Measure time from last resolved boat to next lock and edits made during that gap. | Improve the advance planner or shorten the round only after rechecking the path bound. |

## Playtest questions

For an initial study, observe five new players without coaching after the tutorial. Can they predict the next entrance, explain a failed placement and identify why their income changed? Ask what they would do differently, then watch whether they try it. Treat a small sample as qualitative feedback.

Run a second study with repeat players. Compare the same maps and bot seeds before and after each change. Record the ruleset hash with every result. Change one family of parameters at a time so a shift in win rates has a plausible explanation.

# Verification and performance

Set budgets early and label them as targets. Only the reference cases and opening layout search have been run. The proposed room, graphics and networking still need implementation and measurement.

## Automated checks

| Layer | Test | Pass condition |
|---|---|---|
| Unit | Exact shot intervals, splash edges, slow expiry, tier costs and sale rounding | Boundary values match the written rules. |
| Property | Generate seeded boards and compare against independent per-gate BFS | Both distances agree. Accepted routes end at the outlet, stay open and fit the limit. |
| Ledger | Replay edits, overspending, duplicate IDs, rejected and repeated revisions | No negative bank, duplicate debit or money created by resale. |
| Replay | Repeat 1,000 seeded bot games in Node and a representative subset in browsers | Same per-round canonical hashes, winning seats and final ledger. |
| Protocol | Wrong seat, oversized draft, stale revision, late send, reconnect and duplicate join | No unauthorized state change or private draft disclosure. |
| End-to-end | Two browser contexts, real room, hidden tab, refresh, rematch and server drain | Both clients reach the same result or display the same interruption. |
| Soak | Seven-seat rooms, repeated joins and teardown for at least an hour | No growing timer, listener, socket or texture counts after warm-up. |

## Initial engineering budgets

- **Rendering.** Aim for 60 frames/s on a current laptop. Measure p95 frame duration near 16.7 ms and offer a lower-effects mode targeting 30 frames/s on slower hardware. Check Chromium, Firefox and Safari, including one physical touch device.
- **Server.** Under representative load, target p99 total work for all due rooms below 25 ms per 50 ms interval. Test 1, 5, 10 and 25 simultaneous rooms, then narrow the overload boundary. Leave capacity for joins and garbage collection.
- **Network.** Target under 15 KiB/s per player averaged across a full match. Test 40, 100 and 200 ms round trips, jitter, transient stalls and disconnections. Measure time from edit to acknowledgement separately from visual delay.
- **Recovery.** After a healthy connection returns, target a playable snapshot in two seconds. Verify no duplicate purchase, wrong round or leaked plan after reload.

## Profile before optimizing

A deliberately loose bound for seven lanes is 7 × 77 structures × 10 boats × 20 ticks = 107,800 primary candidate checks per second per room. This excludes splash, bots and serialization. Start with a direct scan. Measure actual costs before adding spatial indexing, worker threads or a binary protocol.

# Failure cases worth catching early

Prioritize failures that change match outcomes. Each incident should produce a reproducible input, a failing assertion and a permanent regression test.

| Symptom | Likely cause | What to capture or change |
|---|---|---|
| A new tower traps a boat | A draft mutated the live path | Freeze active boards and compare layout IDs before and after next-round edits. |
| One player gets free income | A retransmitted command was charged or rewarded twice | Log accepted revision and ledger delta. Apply money only at lock and payout boundaries. |
| Players see different kills | Target ties or rounding differ across runtimes | Compare the first bad tick, integer coordinates, tower order and readyAt values. |
| Movement cuts a corner | Snapshot interpolation blends screen coordinates | Sample path distance, then project onto the current segment. |
| A player edits after lock | Client timestamp used as authority | Use the server receive time and a single monotonic cutoff. |
| All active rooms slow down | Bot search or serialization blocks the room process | Profile worst ticks. Move bot search off the loop, coalesce frames and reduce admissions. |
| A stale tab replaces a fresh plan | Both sockets can write for one seat | Increment the session generation on reconnect and reject older writers. |
| Everyone builds the same opening | The common outlet dominates the board | Run the layout sweep and evaluate a second outlet geometry before adding more content. |

## Minimum instrumentation

Emit match_started, draft_rejected, round_locked, round_finished, seat_reconnected and match_finished with anonymous match and seat IDs. Include build, rules hash, round and elapsed tick. For settlement record opening bank, spending by category, sales, bonus earned, damage by group and remaining integrity.

Report human and bot matches separately. Review the distribution of match length, idle time, income, cap timing, disconnected seats and rematches. Review surprising replays alongside aggregate numbers. Avoid collecting raw pointer streams or chat.

## Release decision

**Block public expansion** on incorrect outcomes, private-state leakage, missing reconnects, repeatable client crashes or a room count below the planned event size. Keep the private duel available if group routing alone is unstable. For lower frame rate, first cut particles and secondary boards while keeping inputs, route previews and clock accuracy intact.

# Delivery plan for one engineer

Estimate in focused engineering days, assuming familiarity with React and TypeScript, simple original vector art, and no paid matchmaking or account system. The estimates include tests within each milestone. Recruitment, waiting for playtesters and substantial balance redesign are extra.

| Stage | Effort | Deliverable and exit test |
|---|---:|---|
| 1 · Local lab | 4–6 days | One editable board, both route previews, Beacon and Skiff. Match all six verified cases and explain a blocked edit. |
| 2 · Practice duel | 6–9 days | Complete round loop, ledger, full roster, advance draft, one scripted rival, terminal states and replay. Finish three consecutive matches without a reload. |
| 3 · Private online duel | 7–10 days | Invite flow, authoritative locks, snapshots, reconnects, versioned results and a staging deployment. Finish a duel across two networks with a mid-round refresh. |
| 4 · Group beta | 5–8 days | Neighbor routing, bots, forfeits, spectating and rematches. Pass every survivor-subset check and a seven-seat soak. |
| 5 · Release hardening | 5–8 days | Tutorial, control polish, accessibility, balance pass, load testing, monitoring and rollback drill. Run an uncoached session. |
| **Total** | **27–41 days** | **216–328 focused hours at eight hours per day.** |

## Calendar scenarios

| Available time | Practice ready | Online duel ready | Group beta plus hardening |
|---|---:|---:|---:|
| 40 hours/week | 2–3 weeks | 3.4–5 weeks | 5.4–8.2 weeks |
| 12 hours/week | 7–10 weeks | 11.3–16.7 weeks | 18–27.3 weeks |

Allow another 20% if committing to a date. A major art pass, production moderation or reliable server-crash recovery changes this estimate. Start the first human test as soon as the local lab works.

## If time is tight

Keep both entrances, economy, path validation, a bot and one private duel. Cut optional art effects, animated scouting, spectator mode and group rooms first. For an even smaller vertical slice, use only Beacon and Post against Skiff and Glider. Keep engine tests and server authority intact.

> **Go/no-go after stage 2.** If players can win repeatedly without watching the next entrance or making a meaningful spending decision, revise the map and roster before expanding multiplayer. The network cannot fix a shallow match.

# First implementation sprint

Work in small changes that can be reviewed and run independently. Use the companion script as a reference, then implement the production code behind unit tests. The first sprint ends when someone else can use the lab unaided.

| Task | Depends on | Output | Acceptance check |
|---|---|---|---|
| T01 | — | Workspace, strict TypeScript, test runner, formatting and CI | Clean install, typecheck and tests pass from a fresh checkout. |
| T02 | T01 | Board indexing, config validation and occupancy | Reject off-board, reserved and duplicate cells. Round-trip every legal coordinate. |
| T03 | T02 | Distance field, both routes and edit preview | Empty board gives 14/14. Exercise on page 03 gives 28/32 and fails. |
| T04 | T03 | Manifest, progress and fixed-step replay runner | Six unopposed Skiffs exit at ticks 139, 149, 159, 169, 179 and 189. |
| T05 | T04 | Beacon targeting, damage, cooldown and leak events | Match page 07 counts and exact kill ticks with reversed insertion order. |
| T06 | T03 | Canvas board and input mapping | Preview both routes, hatch invalid cells, preserve last valid board after resize. |
| T07 | T05, T06 | Play, pause, step, reset and switch entrance | Pause on a shot, inspect its target and repeat the identical outcome at different frame rates. |
| T08 | T07 | Three selectable fixtures, accessible labels and local playtest | A new player can make the east wave leak and then stop it. |

## Suggested repository commands

Define these as workspace scripts during T01. Only the standalone reference command is available with this plan.

```sh
node tidegrid-check.mjs
pnpm test
pnpm dev
pnpm lab --scenario opening-c --gate east --trace
pnpm test:e2e
pnpm load --rooms 10 --seats 7 --minutes 60
```

## Pull request checklist

Include the input fixture, expected state and failing or passing test for every rule change. Attach a short capture for interaction changes. Document protocol or ruleset version changes. For performance work, record device, browser, room population, before/after timings and the exact scenario. Decline unrelated abstractions until a second real use requires them.

# Technical reading and handoff

These references support the engineering choices. Board geometry, units, timings, economics, workload estimates and release criteria are original proposals. They still need playtesting.

## Implementation references

| Resource | How to apply it |
|---|---|
| [Amit Patel · Flow Field Pathfinding for Tower Defense](https://www.redblobgames.com/pathfinding/tower-defense/) | Read before implementing T03. One reverse search can serve every boat with the same destination. |
| [Glenn Fiedler · Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) | Use a fixed-step accumulator and leave enough time to catch up when a frame runs long. |
| [Glenn Fiedler · Snapshot Interpolation](https://gafferongames.com/post/snapshot_interpolation/) | Understand how buffering trades visual latency for smoother movement. Tune the buffer using this game’s transport and traces. |
| [PixiJS · Rendering](https://pixijs.com/8.x/guides/components/renderers) | Configure the WebGL renderer and test its behavior on target devices before adding visual effects. |
| [React · useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore) | Subscribe to stable HUD snapshots and clean up subscriptions. |
| [MDN · requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) | Account for varying refresh rates and background-tab pauses. |
| [MDN · WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket) | Account for the lack of automatic backpressure and bound application queues. |
| [OWASP · WebSocket Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html) | Review origins, sessions, authorization, validation, limits and logging before opening the beta. |

## What exists today

The companion script checks routes and combat and can search every two-Beacon opening. The Markdown is editable, and the PDF includes diagrams of the three tested layouts. No production client, complete rules engine, deployed server or measured multiplayer benchmark is included.

## First decision after the lab

Play the three openings with a second person. Then remove the outlet Beacon and give them the same budget to spend elsewhere. If different placements produce understandable tradeoffs, build the practice duel. If the answer is always to restore the outlet Beacon, try a board with a shorter shared approach and repeat the same test.

**The question to answer first is whether players enjoy revising their maze after seeing a wave slip through.** The first sprint should make that experiment cheap.
