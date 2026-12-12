# Release checklist

## Private beta 0.1

- [x] Run six reference fixtures across both entrances, check insertion order and exact hit outcomes.
- [x] Implement the solo loop, editable next draft, unit catalog, bots, accelerated playback and scenario lab.
- [x] Test 120 survivor combinations and bot matches with two through seven seats.
- [x] Test separate WebSocket clients, privacy, reload, session recovery and draft carry into round two.
- [x] Exercise the offline build, mobile touch placement, lobby, combat and lab replay in headless Chromium.
- [x] Include reproducible build commands, the standalone export and container recipe.

## Before a public launch

- [ ] Run physical iOS Safari, Firefox and cross-region latency tests. Add keyboard and screen-reader user studies.
- [ ] Conduct human balance sessions and a one-hour multi-room soak. Full JSON snapshots can exceed the proposed 15 KiB/s per player budget. Profile a compact delta format.
- [ ] Persist match history and full versioned replays, and add crash recovery and graceful server draining.
- [ ] Test container deployment and reverse proxy configuration, review capacity, add abuse controls and monitoring.
- [ ] Review all original roadmap proposals in GAME_DESIGN.md against the implemented scope before scheduling additional work.
