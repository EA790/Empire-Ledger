# NAP — the world of Napoleon Bonaparte, 1769–1821

**Codename:** `NAP`. **Campaign:** `data/stories/napoleon.json` (33 events, 1769–1821).

## What this folder is
Research annex for the Napoleon campaign. The playable timeline lives in
`data/stories/`, validated at boot by `src/data/storySchema.ts` and at authoring
time by `tools/validate_stories.py`.

## Sources (fetched)
1. **Encyclopaedia Britannica, 11th ed. (1911), "Napoleon I."** — Wikisource.
   https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Napoleon_I.
   Birth at Ajaccio, Brienne, Toulon, Vendémiaire, the Italian and Egyptian
   campaigns, Brumaire, the Consulate, the Concordat, the Empire, Austerlitz,
   Tilsit, Spain, Russia, Leipzig, the first abdication, Elba, the Hundred Days,
   the second abdication, the *Bellerophon*, St Helena and the death in 1821.
2. **Encyclopaedia Britannica, 11th ed. (1911), "Waterloo Campaign, 1815"** — Wikisource.
   https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Waterloo_Campaign,_1815
   The battle itself, which the biography only mentions in passing: Wellington's
   67,600 men, Hougoumont and La Haye Sainte, the cavalry charges, the Guard's
   repulse at about 8 p.m., the Prussian entry at Plancenoit.

## Verification log
| Claim | Source | Fetched |
|---|---|---|
| Born at Ajaccio, 15 August 1769; baptismal register decisive | Napoleon I. | yes |
| Toulon opened to the British, 29 August 1793 | Napoleon I. | yes |
| *Coup* of 18 Brumaire; Consulate proclaimed | Napoleon I. | yes |
| Concordat promulgated 18 April 1802 | Napoleon I. | yes |
| Consul for life, August 1802 | Napoleon I. | yes |
| Trafalgar; Ulm and Austerlitz (2 December 1805) | Napoleon I. | yes |
| Peace of Tilsit after Friedland | Napoleon I. | yes |
| Abdication 11 April 1814; farewell to the Guard 20 April | Napoleon I. | yes |
| Left Elba 26 February 1815, landed near Antibes 1 March; Ney joined 14 March | Napoleon I. | yes |
| Champ de Mai 1 June 1815; 1,532,527 votes for the Acte additionnel | Napoleon I. | yes |
| Waterloo: Guard repulsed, French line broke about 8 p.m. | Waterloo Campaign | yes |
| Abdicated 22 June 1815; boarded the *Bellerophon* 15 July | Napoleon I. | yes |
| Landed at St Helena 17 October 1815; Longwood; Sir Hudson Lowe | Napoleon I. | yes |
| Died of cancer 5 May 1821 | Napoleon I. | yes |

## Known discrepancy
The sources disagree on the date he surrendered to the British: 14 July in the
campaign article, 15 July in the biography. Event `nap-030` follows the
biography and records the conflict in the file's `note`.

## Deliberately omitted
- The Egyptian campaign's battles, Marengo and the Code Civil are not narrated
  in the fetched biography text in enough detail for a dated event, so they are
  either year-only or absent rather than invented.
- Napoleon III's career is referenced only in the epilogue, as the article does.

## Effects
Choices pay Influence for the canon path; diverging trades Influence for Coin and
sets `timeline:napoleon-diverged`. These are game mechanics, not historical claims.
