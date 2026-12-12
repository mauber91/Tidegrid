# Runtime architecture

The browser entry point mounts React once and subscribes to the controller. Local practice advances a fixed 50 ms step from requestAnimationFrame elapsed time. Tab visibility pauses the local clock. A lab battle uses the first round's boat values and the selected gate. Both modes record the last launch so the wave can be replayed.

The renderer maps device pixels to seven columns and thirteen rows. All movement uses integer thousandths of a tile. Rendering interpolates path progress for recent snapshots. Attack pulses expire after four ticks. Placement previews use the same reverse breadth-first search as the engine. The server has no graphics dependency.

An online client sends a complete draft with an increasing revision over a same-origin WebSocket. Each room owns at most seven seats. Public views contain locked boards, boat positions, integrity, current effects and the live clock. The server adds only the recipient's private draft. A disconnect retains the session for a grace period. A resumed session replaces the old socket generation.

The server fills spare positions with bots at launch. Each living player sends to the next living player in seat order. The active wave runs with the locked destinations. A new plan takes effect only when the next round locks. Settlement awards income to survivors and recomputes the target ring. The loop uses 20 simulation steps and up to ten periodic full snapshots per second plus command responses. Version 0.1 uses a simple timer and full JSON snapshots. The design document's distributed scaling and compact wire-format ideas are future improvements.
