# ATG — the world of Alexander the Great, 356–323 BCE

**Codename:** `ATG` (Alexander the Great). The three-letter code is the folder/story tag for this
map set; campaign characters and cut-scenes can refer to the `ATG` snapshot family without
naming the historical figure in UI strings.

**Purpose:** a source-checked political geography of the `Empire Ledger` world at six dates that
bracket Alexander's life — 356, 336, 334, 331, 326 and 323 BCE — for `maps/ATG/atg_borders.json`.
It is a research annex: it does **not** replace `data/historical_borders.json`. Region ids come
from `data/world.json`; civ ids come from `data/civs.json` (the eight ids `macedon`, `persia`,
`rome`, `carthage`, `mongols`, `sparta`, `egypt`, `maurya`).

> **Tooling status (read first).** `web_search` was unavailable for this run (backend error
> `exa_unavailable`), and direct fetches of livius.org, britannica.com, worldhistory.org,
> iranicaonline.org and metmuseum.org were refused (HTTP 403/429). Those pages are therefore
> recorded as **unverified** below. Everything asserted in the JSON is backed by text actually
> fetched from the four reachable sources (all quoted in this file). Where no fetched text
> decides a region, the region is left unowned — see *Deliberately unclaimed*.

---

## 1. Sources (fetched)

1. **Encyclopaedia Britannica, 11th ed. (1911), "Alexander the Great"** — public-domain
   Britannica text transcribed on Wikisource.
   https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Alexander_the_Great
   *Contributed:* dated narrative spine — birth 356, accession 336, crossing 334, Issus 333,
   Gaza/Egypt 332–331, Gaugamela → Babylon → Susa → Persepolis, Hydaspes/Hyphasis 326,
   death at Babylon 323; also the 335 Balkan campaign and the Macedonian hegemony over Greece.
2. **Encyclopaedia Britannica, 11th ed. (1911), "Artaxerxes"** (by Eduard Meyer) — Wikisource.
   https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Artaxerxes
   *Contributed:* the Achaemenid state of play in 356 (Artaxerxes III; satraps ordered to dismiss
   mercenaries; Artabazus of Phrygia) and the reconquest of Egypt in **343**, which dates
   Egypt's return to Persian rule.
3. **Encyclopaedia Britannica, 11th ed. (1911), "Carthage"** — Wikisource.
   https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Carthage
   *Contributed:* the shape of Carthage's African domain ("Zeugitana… Byzacium… the emporia…
   as far as Cyrenaica") and Punic Sicily.
4. **Encyclopaedia Britannica, 11th ed. (1911), "Persia"** — Wikisource.
   https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Persia
   *Contributed:* the conventional extent of the Achaemenid satrapies ("from the Mediterranean to
   the Indus and from the Caucasian chain and Jaxartes to the Persian Gulf").
5. **Perseus Digital Library (Tufts), Plutarch, *Life of Alexander*, trans. B. Perrin (Loeb 1919)** —
   https://www.perseus.tufts.edu/hopper/text?doc=Perseus:text:1999.01.0243:chapter=76
   *Contributed:* the death scene and its editor's date note ("June 13, 323 B.C."). Primary text.
6. **Attalus.org (Andrew Smith), "323 B.C. — events and references"** —
   https://www.attalus.org/bc4/year323.html
   *Contributed:* year-fixed events of 323 with ancient citations: Ptolemy made satrap of Egypt;
   the Macedonians appoint satraps; Athens votes war on Macedonia after Alexander's death.
7. **Stanford ORBIS** — https://orbis.stanford.edu/
   *Contributed:* geographic/network frame for the eastern Mediterranean only. ORBIS models the
   **Roman** world, so it was **not** used for any political claim here.

### Attempted and blocked (recorded as unverified)

| Source | URL | Result |
|---|---|---|
| Livius.org (Jona Lendering) | https://www.livius.org/articles/person/alexander-the-great/ | HTTP 403 — not fetched (also 403 on Wayback) |
| Encyclopaedia Britannica online | https://www.britannica.com/biography/Alexander-the-Great | HTTP 403 — not fetched |
| World History Encyclopedia | https://www.worldhistory.org/Alexander_the_Great/ | HTTP 403 — not fetched |
| Encyclopaedia Iranica | https://www.iranicaonline.org/articles/achaemenid-dynasty | HTTP 403 — not fetched |
| The Met, Heilbrunn Timeline | https://www.metmuseum.org/toah/hd/alex/hd_alex.htm | HTTP 429 — not fetched |

No claim in the JSON depends on these five.

---

## 2. Verification log

| Claim (as used in the snapshots) | Source | Fetched? |
|---|---|---|
| Alexander was born in **356 BCE** ("He was born in 356 B.C., probably about October"). | Britannica 1911, *Alexander* (S1) | yes |
| In **336** Philip was assassinated and Alexander, "recognized by the army", took the throne. | Britannica 1911, *Alexander* (S1) | yes |
| Macedon held the **headship of the Greek states**; the Panhellenic alliance excluded Sparta ("from which Sparta still stood aloof"). | Britannica 1911, *Alexander* (S1) | yes |
| In spring **334** Alexander crossed to Asia with "Macedonians, Illyrians, Thracians and the contingents of the Greek states" at Arisbe on the Hellespont. | Britannica 1911, *Alexander* (S1) | yes |
| **333 Issus**: Darius defeated and fled east; Alexander went on "to occupy Syria and Phoenicia". | Britannica 1911, *Alexander* (S1) | yes |
| **Tyre** held out seven months, **Gaza** two; "after the fall of Gaza Alexander's way lay open into Egypt". | Britannica 1911, *Alexander* (S1) | yes |
| Egypt was won in the winter of **332–331**; the Egyptians saw Alexander as "a deliverer from the Persian tyranny"; **Alexandria** founded. | Britannica 1911, *Alexander* (S1) | yes |
| **Gaugamela/Arbela**: "the last army gathered by an Achaemenian king was shattered"; Darius fled to Media. | Britannica 1911, *Alexander* (S1) | yes |
| After Gaugamela Alexander took **Babylon** and **Susa**, then Persepolis; the pursuit of Darius resumed "with the spring of 330". | Britannica 1911, *Alexander* (S1) | yes |
| **Bactria** was a Persian province: Bessus "had taken the diadem as Darius' successor in Bactria". | Britannica 1911, *Alexander* (S1) | yes |
| By summer **327** Alexander had crossed the Hindu Kush after reducing the provinces north of it. | Britannica 1911, *Alexander* (S1) | yes |
| **326**: bridge over the Indus, into the Punjab; Porus defeated at the Hydaspes; army refused to cross the **Hyphasis**. | Britannica 1911, *Alexander* (S1) | yes |
| "The country west of the Indus" was left "under Macedonian governors", the conquered land east of it under Porus/Omphis/Abisares. | Britannica 1911, *Alexander* (S1) | yes |
| Alexander **died at Babylon on 28 Daesius (? June 13) 323**. | Britannica 1911, *Alexander* (S1); Plutarch *Alex.* 76 (S5) | yes |
| In **356** Egypt was **not** Persian: Artaxerxes III's expeditions failed and Egypt was only reconquered in **343** ("conquered Egypt (343); Nectanebus fled to Ethiopia"). | Britannica 1911, *Artaxerxes* (S2) | yes |
| In **356** the western satrapies were Persian (Artabazus "of Phrygia" resisted and fled to Philip; satraps ordered to dismiss mercenaries). | Britannica 1911, *Artaxerxes* (S2) | yes |
| Achaemenid satrapies ran "from the Mediterranean to the Indus and from the Caucasian chain and Jaxartes to the Persian Gulf". | Britannica 1911, *Persia* (S4) | yes |
| Carthage's African domain = Zeugitana, Byzacium, and the emporia "as far as Cyrenaica"; Punic power also on the Sicilian coast. | Britannica 1911, *Carthage* (S3) | yes |
| In **323** Ptolemy became **satrap** of Egypt (not yet an independent kingdom); satraps were appointed for the provinces. | Attalus, 323 BCE (S6) | yes |
| After Alexander's death **Athens voted war on Macedonia**, i.e. the Greek states were still under Macedonian control in 323. | Attalus, 323 BCE (S6) | yes |
| 335: Alexander marched to the Danube through the Triballian land and back to Illyria to "restore Macedonian prestige". | Britannica 1911, *Alexander* (S1) | yes |
| "Macedonia held Egypt from 332 BCE" (parent example) | Britannica 1911, *Alexander* (S1) | yes — Egypt entered Macedonian hands in the winter 332–331 |
| Where the **Indus** stood politically in 356/336/334/331 | — | **unverified** → region unclaimed until 326 |
| Status of **Thrace** and **Illyria** as annexed territory (as opposed to campaign ground) | — | **unverified** → unclaimed |
| Any **Maurya** presence west of the Ganges before 323 | — | **unverified** → unclaimed |
| Political ownership of **Arabia, Scythia/Steppe, Caucasia, Tarim, Italy, Sicily, Iberia, Gaul, Britain, Germany, Scandinavia, sub-Saharan Africa, East Asia** | — | **unverified** → unclaimed |

**Quotes used above, verbatim from the fetched text:** "He was born in 356 B.C."; "In the spring of
334, Alexander crossed… into Asia"; "the last army gathered by an Achaemenian king was shattered";
"conquered Egypt (343); Nectanebus fled to Ethiopia"; "the emporia which stretch in the form of a
crescent to the centre of the Great Syrtis as far as Cyrenaica"; "Ptolemy establishes himself as
satrap of Egypt".

---

## 3. Map references found

Actual map images/pages located and opened (public-domain scans; not used as evidence for borders,
but as visual references for the period):

- *Map of the Empire of Alexander the Great* (1893) — Wikimedia Commons file page:
  https://commons.wikimedia.org/wiki/File:Map_of_the_Empire_of_Alexander_the_Great_(1893).jpg
- *Empire of Alexander the Great*, from *Atlas of European History* (1909) — Commons:
  https://commons.wikimedia.org/wiki/File:Empire_of_Alexander_the_Great_(Atlas_of_European_history,_1909).PNG
- *Macedonian Empire, Alexander the Great period (BC 326)* — Commons:
  https://commons.wikimedia.org/wiki/File:Macedonian_Empire,_Alexander_the_Great_period(BC326).png
- Stanford ORBIS (Roman-era interactive map, for comparison of the eastern Mediterranean network):
  https://orbis.stanford.edu/

Blocked map pages (could not open): Britannica's Alexander map plates (403); Livius' map index
(403); World History Encyclopedia map pages (403).

---

## 4. Deliberately unclaimed

These regions appear in `data/world.json` but are **not** assigned in any snapshot, because no
fetched source places a valid civ there in 356–323 BCE, or because the only plausible holder has
no civ id:

- **No civ id in `data/civs.json`:** Scythia / The Steppe (Scythians), Arabia, and the Indian
  regions before Macedonian contact. `data/historical_borders.json` uses a `scythia` civ that does
  not exist in `civs.json`, so it cannot be used here.
- **Source silent:** Tarim Basin, Mongolia, Han China, Indochina, Caucasia, Germania, Scandinavia,
  Britannia, Hibernia, Gaul, Iberia, Dacia, Mauretania, Libya Interior, Sahara, Nubia, Aethiopia,
  Azania, Zambezi Plateau, Caput Bonae Spei, Guinea Coast.
- **Contested / too coarse:** Sicilia (Punic west vs Greek east), Italia (Rome held central Italy,
  not the whole region), Thracia and Illyria (campaign ground in 335, annexation not established by
  any fetched text), Cyrenaica (Greek Cyrene; passed to Ptolemy only after 323).
- **Egypt in 356:** independent of Persia after the failed expeditions, until 343 — not Persian, and
  no "Egyptian" civ applies before the Ptolemies, so `aegyptus` is unowned at −356.
- **Maurya:** never assigned. No fetched source puts Maurya power in the Ganges/Deccan/Indus in
  356–323; `maurya` therefore has no regions here.

## 5. Interpretation notes

- The six snapshots are **coarse**: one region often spans several satrapies or tribal areas. A
  region is assigned only when the fetched text supports control of its core.
- Snapshot boundaries: −331 keeps `persia`/`media` Achaemenid because Persepolis and Ecbatana
  fell in 330; the −326 snapshot shows them Macedonian. −323 keeps `aegyptus` under `macedon`
  because Ptolemy was a **satrap** in 323, not a king.
- `egypt` (named "Ptolemaic Egypt") is therefore unused; using it for 323 would misdate the
  Ptolemaic kingdom.
- `carthage` is credited with `numidia` + `tripolitania` as the closest regions to Carthage's
  Zeugitana/Byzacium/emporia domain — an approximation, flagged here rather than in the data.
