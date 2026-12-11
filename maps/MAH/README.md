# MAH — the world of Muhammad Ali, 1769–1849

**Codename:** `MAH`. **Campaign:** `data/stories/muhammad_ali.json` (29 events, 1769–1849).

## What this folder is
Research annex for the Muhammad Ali campaign. The playable timeline lives in
`data/stories/`, validated at boot by `src/data/storySchema.ts` and at authoring
time by `tools/validate_stories.py`.

## Source (fetched)
**Encyclopaedia Britannica, 11th ed. (1911), "Mehemet Ali"** (W. Alison Phillips) — Wikisource.
https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Mehemet_Ali

The article is the single source for every event. It is unusual among the
campaign sources in carrying a signed contemporary judgement of its subject,
which the epilogue keeps rather than softens.

## Verification log
| Claim | Fetched |
|---|---|
| Born at Kavala, son of an Albanian aga, "trader in tobacco" | yes |
| Second in command of bashi-bazouks, 1798; saved at Aboukir by Sir Sidney Smith's gig | yes |
| Commanded his regiment at Rahmanieh, 9 May 1801 | yes |
| Elected pasha by the sheiks of Cairo, 1805; firman a year later | yes |
| British expedition of 1807; prisoners and heads displayed at Cairo | yes |
| Navy begun 1808 with French officers and engineers | yes |
| Massacre of the Mamelukes, 1811 | yes |
| Wahhabi war to 1818; Siwa 1820; Khartum founded 1823 | yes |
| Summoned to the Greek war, 1822; Crete as the price | yes |
| Fleet shattered at Navarino; promised pashaliks withheld | yes |
| 1 November 1831: 9,000 infantry and 2,000 cavalry into Syria; Acre besieged | yes |
| Acre stormed 27 May 1832; Damascus 15 June; Beilan 29 July | yes |
| Konia, 21 December 1832 | yes |
| Russian squadron entered the Bosporus 10 February 1833; Convention of Kutaiah 8 April 1833 | yes |
| Treaty of Unkiar Skelessi, 8 July 1833 | yes |
| Assumed the style of viceroy, autumn 1834; refused tribute | yes |
| Commercial treaty with Great Britain, 16 August 1838 | yes |
| Ottoman army crossed at Bir 21 April 1839; routed at Nezib 23 June; sultan died 1 July | yes |
| Five powers' joint note, 27 July 1839 | yes |
| Convention of London, 15 July 1840 | yes |
| Beirut bombarded 11 September; fell 3 October; Acre 3 November 1840 | yes |
| Deposed 15 September 1840; four depositions survived | yes |
| Napier off Alexandria, 25 November 1840; hereditary Egypt guaranteed | yes |
| Firman of 13 February 1841, promulgated at Alexandria 10 June | yes |
| Government in Ibrahim's hands before his death, 2 August 1849 | yes |

## Characterisation
The article calls him "an illiterate barbarian … courageous, cruel, astute …
avaricious and boundlessly ambitious", while granting "the dignity and charm of
his address, his ready wit, and the astonishing perspicacity". Both halves are
kept: `mah-029` quotes the verdict rather than paraphrasing it politely.

## Fate nodes
- `mah-024` — the Convention of London: accept a hereditary Egypt or hold out
  for Syria on French support.
- `mah-026` — deposition and the return of the Ottoman fleet.

## Effects
Canon choices pay Influence; diverging trades Influence for Coin and sets
`timeline:muhammad_ali-diverged`. Mechanics, not history.
