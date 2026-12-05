# Project notes

freecode reads this file before every change. Add anything it should always remember about this project.

## Empire Ledger notes
- Portrait Canvas 2D game, TS strict. Design space 1080x1920; all UI in logical px.
- No engine, no runtime network. zod + nanoid only. Data JSON lives in `/data` and is
  statically imported (never fetched). All data goes through src/data/loader.ts.
- BCE/CE math via src/core/histDate.ts (no year 0). Seeded RNG in src/core/rng.ts.
- Build in milestone order; stop and report after each. See DECISIONS.md.

## GitHub
- Remote: git@github.com:EA790/Empire-Ledger.git, branch main.
- Push uses a repo-scoped deploy key in `.secrets/` (git-ignored); see GITHUB.md
  for the owner authorisation step and restore commands. `sh tools/git-push.sh` pushes.
