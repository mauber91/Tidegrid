# Tidegrid

A two-to-seven-player strategy game for modern browsers. Defend a canal with signal towers and spend the same credits to send boats into a rival canal. The entrance alternates between west and east. Each paid group increases your future income.

## Play

**[Play the live demo](https://mauber91.github.io/Tidegrid/)** in your browser. Select **Start wave** to play against a bot, or open **Play modes** to change the player count or explore the channel lab. Private multiplayer requires the server below.

[Download the standalone game](https://github.com/mauber91/Tidegrid/raw/refs/heads/main/release/Tidegrid.html) and open the saved HTML file in a desktop browser for solo practice and the scenario lab. It includes the game, art and fonts. For private multiplayer rooms, run the server below.

For the latest game source, use the main branch. The [original v0.1.0 source archive](https://github.com/mauber91/Tidegrid/raw/refs/heads/main/release/Tidegrid-source.zip) includes the source, production build, tests, design documents and a Git bundle with the original development history. The [checksums](release/SHA256SUMS) cover both downloads.

For local development, use Node.js 24 and npm. From the project root run

```sh
npm ci
npm run verify
npm start
```

Visit [localhost:3000](http://localhost:3000). For hot reload, leave the server running and run `npm run dev` in a second terminal. Open the Vite URL. The dev server forwards the game socket to port 3000.

## First round

1. Practice starts on the 15 × 25 Zigzag board. The two walls cost 210 of your 240 credits. The west route takes a skiff 26 seconds instead of 14. Choose **Post** and drag a wall to preview its effect, then release to place it. Both entrances must stay connected. Undo removes the whole stroke.
2. Use the plus button beside Shoal twice. Those sends cost 20 and add four to the next payout. Click a tower to upgrade or sell it. Removing an uncommitted tower cancels the purchase.
3. Press **Start wave**. Watch for leaks. Switch to **Next round** to spend the projected bank and prepare for the other entrance. After combat the next plan locks in eight seconds. Pause or change speed in practice.
4. Survive with the most integrity after 16 rounds or be the last remaining captain. Neutral boats do not credit damage. Paid damage breaks a tie on integrity. Simultaneous elimination can produce a draw.

Open **Play modes** (tap the Tidegrid logo on mobile) and select **Empty** for a blank board or **Classic** for a three-Beacon start. Both layouts and **Zigzag** work at either size. The 7 × 13 compact board starts with 100 credits. Select **New practice match** to apply your settings.

Tap the rival captain to inspect their canal. On phones, use **Build** and **Send** to open each panel and **Canal** to return to the board.

The route readout shows the active gate's distance, skiff travel time before slows and time gained over open water. Local play has no fixed route-length cap. Waves can run beyond 22 seconds to resolve longer trips. Starting in round two of practice, each 16 extra tiles add a neutral skiff, up to three. The channel lab keeps its fixed six-boat scenarios.

Use the Tidegrid logo or **Play modes** to choose a new practice match, a lab scenario or a private room on the server. On a phone use the Build, Canal and Send tabs. A tap on an open tile with a selected tool places it immediately. Undo reverses a draft edit.

**Keyboard** · 1 Beacon, 2 Chime, 3 Eddy, 4 Post, Z undo, Escape cancel, P pause local play. With the board focused use arrows to select a tile and Enter to place. The lab supports stepping a single tick and replaying the wave.

## Private games

Choose **Create private room**, set capacity and a callsign, then share the room link or code. Each other human joins using a distinct callsign. When at least two humans are present and all are ready, remaining slots become bots. To play on one computer, use two independent tabs or browser profiles. For another device, open the server through an address both devices can reach. A localhost link only works on the host machine.

Private rooms retain the original 7 × 13 board, 30-step route limit and synchronized 22-second combat window. The first online plan starts with an empty board and lasts eight seconds. A reload in the same tab restores the seat using a session-scoped key. After 45 seconds disconnected the server forfeits that seat. Online rooms run in a single process and disappear if it restarts.

## Validation and diagnostics

| Command | Purpose |
| --- | --- |
| `npm run check` | TypeScript validation |
| `npm test` | Simulation, ledger, routing, bots and WebSocket integration |
| `npm run test:room` | Real-time 30-second round with two clients, five bots, a reconnect and a future draft |
| `npm run balance` | Nine deterministic bot matchups |
| `node tools/tidegrid-check.mjs --sweep` | Independent reference simulation and all 2,926 two-Beacon openers |
| `npm run build` | Production web assets and a single offline HTML file in dist |
| `npx playwright install chromium` then `npm run e2e` | Browser tests against the production build. Run the build first. CHROMIUM_PATH can select an installed Chromium executable. |

## Deployment

GitHub Pages serves the root of `gh-pages`. To update the demo, run `npm ci` and `npm run verify` on `main`, then copy `dist/Tidegrid.html` to `index.html` in a separate checkout of `gh-pages`. Keep `.nojekyll` in place and push the updated branch. The static build hides multiplayer controls and runs entirely in the browser.

### Multiplayer server

Run a single persistent Node instance. Serve the web build and `/ws` from the same origin. Set PORT if 3000 is in use. The server exposes `GET /healthz`. To use the included container recipe, run

```sh
docker build -t tidegrid .
docker run --rm -p 3000:3000 tidegrid
```

Use a TLS reverse proxy with WebSocket upgrades, the original Host header, suitable timeouts, and connection limits before inviting remote players. Use one instance until room affinity and recovery are implemented. Keep private invite codes out of shared logs. There is no external analytics or hosted service requirement.

## Project status

This is a playable private beta. The [game plan](GAME_DESIGN.md) and [illustrated PDF](docs/Tidegrid.pdf) describe the original design targets. See [architecture](ARCHITECTURE.md), [decisions](DECISIONS.md), [module contracts](CONTRACTS.md) and [verification status](TASKS.md) for the implementation. Font and dependency notices are in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
