# Napoleon Bonaparte — endings

1769 to 1821. 33 chapters, 18 endings (one canon close, 17 divergences).

## How a divergence is gated

Story Mode fixes the figure's talent and traits, so a talent gate would be free for every player. Story endings gate on the five stats instead, and the stats move with your choices. The gate is checked *before* the choice's own deltas, so the hint shown on the button is exactly the rule enforced by `choose()`.

A locked branch is drawn grey with `LOCKED · NEEDS <stat>` and cannot be taken. Free Play is the mode where talent and traits gate an ending — for example **Philosopher King** needs the **Genius** talent plus the **Wise** trait.

## Canon close

**St Helena** — reached by answering every chapter on the canon path.

> Napoleon dies at Longwood on 5 May 1821, aged fifty-one, attended by British doctors and a handful of loyal servants. The autopsy is disputed, the memoirs are dictated, and the legend begins its long career without him.

## Divergences

| Ending | Type | Branches at | Requires |
| --- | --- | --- | --- |
| A Corsican Notary | alt-history | nap-001 (1769) | Happiness 42+ |
| Toulon, 1793 | battle | nap-003 (1793) | Fitness 61+ |
| The Whiff of Grapeshot | assassination | nap-005 (1795) | Smart 82+ |
| A Subordinate General | alt-history | nap-006 (1796) | Happiness 33+ |
| The Pyramids and the Plague | battle | nap-008 (1799) | Fitness 64+ |
| Brumaire Fails | assassination | nap-010 (1799) | Smart 85+ |
| The Sun of Austerlitz | battle | nap-015 (1805) | Fitness 58+ |
| The Peace of Tilsit Kept | alt-history | nap-019 (1806) | Happiness 33+ |
| The Spanish Ulcer | battle | nap-021 (1807) | Fitness 64+ |
| Russia | battle | nap-023 (1807) | Fitness 61+ |
| Leipzig | battle | nap-025 (1814) | Fitness 58+ |
| No Elba | alt-history | nap-026 (1814) | Happiness 33+ |
| The Road to Paris | battle | nap-027 (1815) | Fitness 64+ |
| Waterloo | battle | nap-029 (1815) | Fitness 61+ |
| The American Exile | alt-history | nap-030 (1815) | Happiness 36+ |
| St Helena Without the Legend | old-age | nap-031 (1815) | Looks 33+ |
| The Second Empire | alt-history | nap-033 (1821) | Happiness 42+ |

## Gated branches reachable from the opening stats

- **A Corsican Notary** — needs Happiness 42+ (opening —).
- **Toulon, 1793** — needs Fitness 61+ (opening 70).
- **The Whiff of Grapeshot** — needs Smart 82+ (opening —).

Regenerate with `python3 tools/story_readme.py`; gates are written by `tools/assign_ending_requirements.py`.
