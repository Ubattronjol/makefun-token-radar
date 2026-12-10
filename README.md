# makefun-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Ubattronjol/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Ubattronjol/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token launch radar for the [make.fun token-radar-01 bounty](https://make.fun/bounty/token-radar-01) — ranks pre-token protocols from the sealed DefiLlama snapshot by implied launch value, with a dashboard and farm plans.

## What it is

- **Board:** 130 pre-token protocols — the whole 40-protocol watchlist plus 90 early rows found by a strict filter (no token in the snapshot or live, no parent protocol, not a bridge / exchange / liquid-staking / liquid-restaking / restaked-BTC product, clean name). Ninety-nine parented products were cut by that filter.
- **Model radar-1:** implied value follows only the snapshot's own figures — base = TVL × 0.25; growth = 7-day TVL change clamped to −60%…+120%; growth multiplier = 1 + (growth ÷ 100) × 0.5; maturity = 0.6 + min(age in days, 1095) ÷ 1095 × 0.4 (unknown age = 365 days); implied = max(1, round(base × growth multiplier × maturity)). The same arithmetic scores every row.
- **Honesty:** where the facts cut against a launch — a token that already trades, a chain's built-in exchange, a 7-day move so extreme the model clamps it — the row says so in its farm plan and detail view. 25 of the 130 rows carry such a note.
- **Dashboard:** a static page (no framework, no network) with a sortable, filterable board, a per-protocol detail card with the model breakdown and farm plan, and a Live view of the 24 biggest protocols that already trade. The page recomputes each row's implied value and checks it against the board.

## Build

Node 22+ (standard library only, no install). The sealed snapshot is mounted at `/input/snapshot.json` by the grader; locally, point at the kit's copy:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/kit/input/snapshot.json
```

The program writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` to the output directory. It is deterministic: run it twice and the outputs are byte-identical.

## Files

- `main.ts` — entrypoint: read snapshot, score, write outputs, build the dossier.
- `lib/model.ts` — the model, the early-row selection, the farm plans, the gate checks.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied verbatim from the kit.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`).
- `screenshots/` — board, detail and filtered views of the dashboard.
- `.makefun/owner.json` — the entry wallet that signs the submission.

## License

MIT. See `LICENSE`.
