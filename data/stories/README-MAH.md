# Muhammad Ali of Egypt — endings

1769 to 1849. 29 chapters, 20 endings (one canon close, 19 divergences).

## How a divergence is gated

Story Mode fixes the figure's talent and traits, so a talent gate would be free for every player. Story endings gate on the five stats instead, and the stats move with your choices. The gate is checked *before* the choice's own deltas, so the hint shown on the button is exactly the rule enforced by `choose()`.

A locked branch is drawn grey with `LOCKED · NEEDS <stat>` and cannot be taken. Free Play is the mode where talent and traits gate an ending — for example **Philosopher King** needs the **Genius** talent plus the **Wise** trait.

## Canon close

**The Dynasty Endures** — reached by answering every chapter on the canon path.

> Muhammad Ali dies at Alexandria on 2 August 1849, aged eighty, with Ibrahim already dead and Abbas I waiting in the next room. The firman of 1841 keeps Egypt hereditary in his family; his descendants rule until 1953.

## Divergences

| Ending | Type | Branches at | Requires |
| --- | --- | --- | --- |
| The Tobacco Trader | alt-history | mah-001 (1769) | Happiness 38+ |
| The Water at Aboukir | battle | mah-003 (1799) | Fitness 65+ |
| The Charge at Rahmanieh | assassination | mah-004 (1801) | Smart 70+ |
| With the Mamelukes | alt-history | mah-005 (1803) | Happiness 29+ |
| The British Land at Alexandria | battle | mah-007 (1807) | Fitness 68+ |
| The Beys Survive | alt-history | mah-009 (1811) | Happiness 35+ |
| Navarino | battle | mah-013 (1827) | Fitness 62+ |
| No Syrian War | alt-history | mah-014 (1831) | Happiness 29+ |
| Konia | battle | mah-016 (1832) | Fitness 68+ |
| The Convention Refused | alt-history | mah-017 (1833) | Happiness 35+ |
| The Syrian Revolt | assassination | mah-020 (1835) | Smart 70+ |
| The Offer Accepted | alt-history | mah-023 (1839) | Happiness 29+ |
| The Fleet at Beirut | battle | mah-025 (1840) | Fitness 68+ |
| The Fourth Deposition | assassination | mah-026 (1840) | Smart 73+ |
| The Last Window | old-age | mah-029 (1849) | Looks 44+ |
| The Merchant's Road | alt-history | mah-002 (1798) | Happiness 29+ |
| The Firman Refused | assassination | mah-006 (1805) | Smart 76+ |
| The Desert Column | battle | mah-010 (1812) | Fitness 65+ |
| The Greek Command | battle | mah-011 (1820) | Fitness 62+ |

## Gated branches reachable from the opening stats

- **The Tobacco Trader** — needs Happiness 38+ (opening —).
- **The Water at Aboukir** — needs Fitness 65+ (opening 74).
- **The Charge at Rahmanieh** — needs Smart 70+ (opening —).

Regenerate with `python3 tools/story_readme.py`; gates are written by `tools/assign_ending_requirements.py`.
