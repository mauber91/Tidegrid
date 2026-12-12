# Engineering decisions

- **Shared TypeScript engine.** The local game, bots and authoritative room process call the same functions. Private drafts are replaced by complete desired layouts. The server derives costs and outcomes.
- **Canvas 2D.** Only 91 cells and up to ten boats per lane need drawing. A single canvas per board supports the game without WebGL initialization, extra textures or a graphics runtime dependency. React handles menus, audio settings and input. On-screen effects do not change outcomes.
- **npm workspaces and Node tests.** One lockfile and a standard test runner keep the setup small. TypeScript runs with the tsx loader. The production build uses Vite. All art is drawn procedurally.
- **Locked 30-second rounds.** The first local plan waits for the player. Later and online plans use 160 ticks, followed by 440 fixed combat ticks. Only previews can change during combat.
- **Private beta scope.** Use guest sessions and per-tab resume tokens. Keep rooms in memory. Local replay reconstructs the last locked wave. No accounts, persistent results, public matchmaking or server-crash recovery are included.
