# Alexander III of Macedon — endings

-356 to -323. 32 chapters, 18 endings (one canon close, 17 divergences).

## How a divergence is gated

Story Mode fixes the figure's talent and traits, so a talent gate would be free for every player. Story endings gate on the five stats instead, and the stats move with your choices. The gate is checked *before* the choice's own deltas, so the hint shown on the button is exactly the rule enforced by `choose()`.

A locked branch is drawn grey with `LOCKED · NEEDS <stat>` and cannot be taken. Free Play is the mode where talent and traits gate an ending — for example **Philosopher King** needs the **Genius** talent plus the **Wise** trait.

## Canon close

**The Fever at Babylon** — reached by answering every chapter on the canon path.

> Alexander dies in Nebuchadnezzar's palace in June 323 BCE, thirty-two years old, after ten days of fever. His generals gather around the bed; within a generation the empire is carved into successor kingdoms, and the city he meant to make his capital is abandoned to the river.

## Divergences

| Ending | Type | Branches at | Requires |
| --- | --- | --- | --- |
| A Scholar's Son | alt-history | atg-001 (-356) | Happiness 56+ |
| The Cousin's Crown | assassination | atg-005 (-336) | Smart 69+ |
| Thebes Unbroken | alt-history | atg-007 (-335) | Happiness 50+ |
| The River Takes Him | battle | atg-008 (-334) | Fitness 77+ |
| The Great King's Bargain | alt-history | atg-010 (-333) | Happiness 56+ |
| Seven Months Too Long | battle | atg-011 (-332) | Fitness 83+ |
| Pharaoh Without a Crown | alt-history | atg-013 (-332) | Happiness 50+ |
| The Plain of Bones | battle | atg-015 (-331) | Fitness 77+ |
| Two Kings | alt-history | atg-017 (-330) | Happiness 56+ |
| The Old Guard Revolts | assassination | atg-018 (-330) | Smart 69+ |
| The Wine and the Sword | assassination | atg-021 (-328) | Smart 66+ |
| Callisthenes Lives | alt-history | atg-022 (-327) | Happiness 47+ |
| A Son of Two Worlds | alt-history | atg-023 (-327) | Happiness 56+ |
| The Elephants Win | battle | atg-024 (-326) | Fitness 83+ |
| The Army Turns | alt-history | atg-025 (-326) | Happiness 50+ |
| The Wall at Multan | battle | atg-026 (-326) | Fitness 77+ |
| The Road Not to Babylon | old-age | atg-032 (-323) | Looks 78+ |

## Gated branches reachable from the opening stats

- **A Scholar's Son** — needs Happiness 56+ (opening —).
- **The Cousin's Crown** — needs Smart 69+ (opening —).
- **Thebes Unbroken** — needs Happiness 50+ (opening —).

Regenerate with `python3 tools/story_readme.py`; gates are written by `tools/assign_ending_requirements.py`.
