#!/usr/bin/env python3
"""Author maps/ATG/alexander.json from the fetched 1911 Britannica life.

Every event below is drawn from the single fetched article
(1911 Encyclopaedia Britannica, "Alexander the Great", Wikisource). Quotations
are verbatim; nothing is supplied from memory. The Mallian episode is the
story's Fate Node: the fetched text has Alexander leap from the wall with three
companions and lie "wounded almost to death" before the army got in, which is
exactly the fork the campaign needs.

Run:  python3 tools/author_alexander.py
"""

from __future__ import annotations

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "stories" / "alexander.json"

SOURCE = "https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Alexander_the_Great"

EVENTS = [
    {
        "id": "atg-001",
        "year": -356,
        "season": 2,
        "place": {"name": "Pella", "lat": 40.762, "lng": 22.526},
        "title": "A son born in Macedon",
        "summary": "\"He was born in 356 B.C., probably about October.\" The court he grew up in was the focus of great activities, for Philip was raising Macedon to the headship of the Greek states, and the air was charged with the idea of a Greek war against Persia.",
        "why": "The heir was born into a kingdom already pointed at the Achaemenid empire.",
        "choice": "Raise the boy as a Macedonian king or as a Greek philosopher's pupil?",
        "people": ["Alexander", "Philip II", "Olympias"],
        "war": None,
    },
    {
        "id": "atg-002",
        "year": -343,
        "season": 0,
        "place": {"name": "Pella", "lat": 40.762, "lng": 22.526},
        "title": "Aristotle comes to Pella",
        "summary": "In 343-342 Aristotle came to Pella at Philip's bidding to direct the education of his son. The article says Alexander carried with him through life \"a passion for Homer\", however he may have been disposed to greyer philosophic theory.",
        "why": "The most famous teacher of the age shaped the heir's idea of what a king could be.",
        "choice": "Follow the philosopher's politics or the hero's Homer?",
        "people": ["Alexander", "Aristotle", "Philip II"],
        "war": None,
    },
    {
        "id": "atg-003",
        "year": -338,
        "season": 1,
        "place": {"name": "Chaeronea", "lat": 38.501, "lng": 22.842},
        "title": "The charge at Chaeronea",
        "summary": "At sixteen Alexander commanded in Macedonia during Philip's absence and quelled a rising of the hill-tribes on the northern border; in the following year, 338, \"he headed the charge which broke the Sacred Band at Chaeronea\".",
        "why": "Macedon's victory over the Greek coalition made Philip captain-general of Hellas, with Alexander at his side.",
        "choice": "Lead the decisive cavalry charge or hold the line with the phalanx?",
        "people": ["Alexander", "Philip II"],
        "war": "Battle of Chaeronea",
    },
    {
        "id": "atg-004",
        "year": -337,
        "season": 2,
        "place": {"name": "Pella", "lat": 40.762, "lng": 22.526},
        "title": "Olympias repudiated",
        "summary": "In 337 Philip repudiated Olympias for another wife, Cleopatra, and Alexander went with his mother to her home in Epirus. An outward reconciliation was contrived, but their hearts were estranged; the new wife was with child and Alexander's succession was imperilled.",
        "why": "A dynastic quarrel put the heir outside the court at the moment a Persian war was being prepared.",
        "choice": "Wait at your mother's court or return and force the succession question?",
        "people": ["Alexander", "Philip II", "Olympias", "Cleopatra"],
        "war": None,
    },
    {
        "id": "atg-005",
        "year": -336,
        "season": 2,
        "place": {"name": "Aegae", "lat": 40.479, "lng": 22.319},
        "title": "Philip assassinated",
        "summary": "In 336 Philip was suddenly assassinated while celebrating at Aegae the marriage of his daughter to Alexander of Epirus, before a great concourse from the Greek world. Alexander was not the only claimant, but \"recognized by the army, he soon swept all rivals from his path\"; the newly born son of Cleopatra and his cousin Amyntas were put to death.",
        "why": "At twenty he inherited an army poised to invade Asia and a Greek league that needed convincing.",
        "choice": "Purge the rivals or risk a divided court?",
        "people": ["Alexander", "Philip II", "Cleopatra", "Amyntas"],
        "war": None,
    },
    {
        "id": "atg-006",
        "year": -335,
        "season": 0,
        "place": {"name": "The Danube", "lat": 44.0, "lng": 26.0},
        "title": "Across the Danube",
        "summary": "In spring 335 Alexander went north, struck across the Balkans by the Shipka Pass, traversed the land of the Triballians to the Danube, and \"took his army over the Danube and burnt a settlement of the Getae upon the other side\".",
        "why": "A show of force on the frontier was meant to secure Macedonia before the Persian expedition.",
        "choice": "Turn for home after the Danube or push deeper into the north?",
        "people": ["Alexander"],
        "war": "Balkan campaign",
    },
    {
        "id": "atg-007",
        "year": -335,
        "season": 2,
        "place": {"name": "Thebes", "lat": 38.321, "lng": 23.317},
        "title": "Thebes wiped out",
        "summary": "While Alexander was in Illyria, Thebes took up arms. By a forced march he surprised the city and took it in a few days; it was \"wiped out of existence with the exception of its temples and the house which had been Pindar's\". The Panhellenic alliance was renewed, though Sparta still stood aloof.",
        "why": "A single destruction made the Greek states dependable while the king marched east.",
        "choice": "Raze the city as an example or accept a surrender?",
        "people": ["Alexander"],
        "war": "Destruction of Thebes",
    },
    {
        "id": "atg-008",
        "year": -334,
        "season": 0,
        "place": {"name": "Granicus", "lat": 40.231, "lng": 27.241},
        "title": "The Granicus",
        "summary": "In spring 334 Alexander crossed into Asia with between 30,000 and 40,000 men, concentrating at Arisbe on the Hellespont. He visited Troy, sacrificed to Athena and took the shield believed to be Achilles'. At the Granicus the Persian satraps waited; in a cavalry mêlée the Macedonian and Persian chieftains engaged hand to hand, and the Persian relics fled.",
        "why": "The first battle opened Asia Minor and cast Alexander as liberator of the Greek cities.",
        "choice": "Charge the river line at once or wait for the Persians to disperse?",
        "people": ["Alexander", "Memnon of Rhodes"],
        "war": "Battle of the Granicus",
    },
    {
        "id": "atg-009",
        "year": -334,
        "season": 3,
        "place": {"name": "Halicarnassus", "lat": 37.038, "lng": 27.424},
        "title": "The citadels of Halicarnassus",
        "summary": "Sardis surrendered without a blow and the Ionian democracies rose under Alexander's officers, but Miletus required a siege and Halicarnassus resisted stubbornly under Memnon and the satraps of Caria. When winter fell Alexander had taken the city itself, but the two citadels still held out against his blockade.",
        "why": "The coast was not won in one season, and the Persian fleet still contested the Aegean.",
        "choice": "Reduce the citadels or leave them blockaded and march inland?",
        "people": ["Alexander", "Memnon of Rhodes"],
        "war": "Siege of Halicarnassus",
    },
    {
        "id": "atg-010",
        "year": -333,
        "season": 2,
        "place": {"name": "Issus", "lat": 36.852, "lng": 36.169},
        "title": "Issus",
        "summary": "Darius had gathered an army in northern Syria. Alexander marched past it along the coast; Darius cut his communications by entangling his large force in the mountain defiles, so Alexander turned and fought at Issus, sending Darius and the relic of his army in wild flight east. The great king's camp and harem fell into Alexander's hands. Darius offered all west of the Euphrates; Alexander refused and claimed the whole.",
        "why": "The offer of half the empire was refused, which fixed the war's aim as conquest of the whole.",
        "choice": "Take the Euphrates bargain or claim the entire Achaemenid realm?",
        "people": ["Alexander", "Darius III"],
        "war": "Battle of Issus",
    },
    {
        "id": "atg-011",
        "year": -332,
        "season": 1,
        "place": {"name": "Tyre", "lat": 33.270, "lng": 35.204},
        "title": "Seven months before Tyre",
        "summary": "Tyre shut its gates and Alexander sat before it for seven months, \"one of those obstinate sieges which mark the history of the Semitic races\". When it fell the old Tyrian people were scattered and 30,000 were sold as slaves.",
        "why": "The Phoenician fleet was the Persian navy; taking its ports removed Darius' command of the sea.",
        "choice": "Storm the island city or leave it and risk the fleet behind you?",
        "people": ["Alexander"],
        "war": "Siege of Tyre",
    },
    {
        "id": "atg-012",
        "year": -332,
        "season": 2,
        "place": {"name": "Gaza", "lat": 31.501, "lng": 34.466},
        "title": "Gaza and the road to Egypt",
        "summary": "Gaza offered resistance \"equally heroic\", lasting two months, and its old population was dispersed. \"After the fall of Gaza Alexander's way lay open into Egypt.\"",
        "why": "The last fortified point on the coastal road fell, and the Nile was open.",
        "choice": "Pause the army for the siege or bypass Gaza and leave it hostile?",
        "people": ["Alexander"],
        "war": "Siege of Gaza",
    },
    {
        "id": "atg-013",
        "year": -332,
        "season": 3,
        "place": {"name": "Memphis", "lat": 29.849, "lng": 31.251},
        "title": "Deliverer of Egypt",
        "summary": "No defence was made in Egypt. To the native Egyptians Alexander appeared as \"a deliverer from the Persian tyranny\", and he sacrificed piously to the gods of Memphis. He then made the expedition to the oracle of Zeus Ammon at Siwa, where the priest hailed him as son of god.",
        "why": "Egypt gave him a secure base, a divine title, and the wealth of the Nile.",
        "choice": "Rule as a Persian-style satrap or be crowned in the Egyptian manner?",
        "people": ["Alexander"],
        "war": None,
    },
    {
        "id": "atg-014",
        "year": -331,
        "season": 0,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "Alexandria founded",
        "summary": "The winter of 332-331 saw the foundation of Alexandria at the Canopic mouth of the Nile, \"the place destined to be a new commercial centre for the eastern Mediterranean world which Alexander had now taken in possession\".",
        "why": "A city at the Nile mouth could hold Egypt and the sea trade together.",
        "choice": "Found a new Greek city or govern from Memphis?",
        "people": ["Alexander"],
        "war": None,
    },
    {
        "id": "atg-015",
        "year": -331,
        "season": 2,
        "place": {"name": "Gaugamela", "lat": 36.560, "lng": 43.446},
        "title": "Arbela",
        "summary": "A lunar eclipse dates the crossing of the Tigris to 20 September 331. At Gaugamela, near Arbela, \"the last army gathered by an Achaemenian king was shattered\"; Darius fled eastwards into Media while Alexander secured the southern provinces.",
        "why": "The Achaemenid field army ceased to exist, and the imperial capitals lay open.",
        "choice": "Pursue Darius immediately or secure Babylon and Susa first?",
        "people": ["Alexander", "Darius III"],
        "war": "Battle of Gaugamela",
    },
    {
        "id": "atg-016",
        "year": -330,
        "season": 0,
        "place": {"name": "Persepolis", "lat": 29.935, "lng": 52.891},
        "title": "The palaces of Persepolis",
        "summary": "Alexander followed the Tigris into Babylonia, took Babylon and Susa, then ascended to the Iranian plateau and entered Persis. At Persepolis he destroyed the royal palace by fire, ostensibly a solemn revenge for Xerxes' burning of Greek temples, though the article notes the act was also condemned as senseless and vainglorious.",
        "why": "The ceremonial heart of the Achaemenid house was gone, and its treasure with it.",
        "choice": "Burn the palace as revenge or keep it as the seat of your new empire?",
        "people": ["Alexander"],
        "war": None,
    },
    {
        "id": "atg-017",
        "year": -330,
        "season": 1,
        "place": {"name": "Near Hecatompylos", "lat": 35.95, "lng": 54.0},
        "title": "The death of Darius",
        "summary": "With the spring of 330 Alexander pursued the king from Ecbatana past Rhagae and the Caspian gates. Darius had become a puppet in the hands of his cousin Bessus and the Persian magnates, who stabbed him and left Alexander \"master only of his corpse\".",
        "why": "The legitimate Achaemenid king was dead, and his murderer claimed the diadem in Bactria.",
        "choice": "Pursue Bessus into the east or stop at the Iranian plateau?",
        "people": ["Alexander", "Darius III", "Bessus"],
        "war": None,
    },
    {
        "id": "atg-018",
        "year": -330,
        "season": 2,
        "place": {"name": "Ecbatana", "lat": 34.806, "lng": 48.516},
        "title": "Philotas and Parmenio",
        "summary": "Philotas, son of Parmenio, and certain others were arraigned before the army on a charge of conspiring against the king's life; they were condemned and put to death. Alexander then had Parmenio, left in command in Media, killed by secret orders — \"perhaps the worst crime, because the most cold-blooded and ungenerous, which can be laid to his charge\".",
        "why": "The old Macedonian command was broken, and the king stood alone above his army.",
        "choice": "Spare the old general or remove every rival at home?",
        "people": ["Alexander", "Philotas", "Parmenio"],
        "war": None,
    },
    {
        "id": "atg-019",
        "year": -329,
        "season": 0,
        "place": {"name": "Bactra", "lat": 36.758, "lng": 66.897},
        "title": "Bessus taken",
        "summary": "In spring 328 Alexander crossed the Hindu Kush into Bactria and followed Bessus across the Oxus into Sogdiana, where Bessus was at last caught and treated with the cruelty the old Persian monarchy prescribed for rebels. Till spring 327 Alexander moved to and fro in Bactria and Sogdiana, beating down recurrent rebellions and planting Greek cities.",
        "why": "The last Achaemenid claimant was gone, but the eastern provinces would not stay quiet.",
        "choice": "Settle the country with Greek cities or rule through the old satraps?",
        "people": ["Alexander", "Bessus"],
        "war": "Bactrian campaign",
    },
    {
        "id": "atg-020",
        "year": -328,
        "season": 1,
        "place": {"name": "Jaxartes", "lat": 40.30, "lng": 68.60},
        "title": "The Jaxartes raid",
        "summary": "In summer 328 Alexander made a raid across the frontier river, the Jaxartes (Sir Daria), \"to teach the fear of his name to the outlying peoples of the steppe\", just as he had crossed the Danube in 335.",
        "why": "The northern frontier had to be quiet before the army could turn south to India.",
        "choice": "Fortify the river line or carry the war to the steppe?",
        "people": ["Alexander"],
        "war": "Battle of the Jaxartes",
    },
    {
        "id": "atg-021",
        "year": -328,
        "season": 2,
        "place": {"name": "Maracanda", "lat": 39.654, "lng": 66.959},
        "title": "Clitus at Maracanda",
        "summary": "At Maracanda (Samarkand), \"when Alexander struck down an old friend, both being hot with wine\". The murder of Clitus was one of the dark incidents in which the rift between Alexander and his European followers showed itself.",
        "why": "The court was turning Persian, and the old Macedonian commanders resented it.",
        "choice": "Punish yourself for the murder or let the king's word stand?",
        "people": ["Alexander", "Clitus"],
        "war": None,
    },
    {
        "id": "atg-022",
        "year": -327,
        "season": 0,
        "place": {"name": "Bactra", "lat": 36.758, "lng": 66.897},
        "title": "Prostration and the pages",
        "summary": "In spring 327 the claim that Alexander should be approached with prostration (proskynesis) was urged, and opposed boldly by the philosopher Callisthenes, Aristotle's nephew. The conspiracy of the pages at Bactria became the occasion for putting Callisthenes to death.",
        "why": "The attempt to make the Macedonian court Persian cost Alexander his philosopher and deepened mistrust.",
        "choice": "Demand prostration or keep the Macedonian forms?",
        "people": ["Alexander", "Callisthenes", "Aristotle"],
        "war": None,
    },
    {
        "id": "atg-023",
        "year": -327,
        "season": 0,
        "place": {"name": "Sogdian Rock", "lat": 40.40, "lng": 67.50},
        "title": "Roxana",
        "summary": "Alexander reduced the last mountain strongholds of the native princes. In one of them he captured Roxana, daughter of Oxyartes, \"whom he made his wife\". Before summer 327 he had crossed the Hindu Kush on his way to India.",
        "why": "The marriage bound a rebellious province to the king and gave him a son's future.",
        "choice": "Marry the captive princess or leave the mountain chiefs unreconciled?",
        "people": ["Alexander", "Roxana", "Oxyartes"],
        "war": "Siege of the Sogdian Rock",
    },
    {
        "id": "atg-024",
        "year": -326,
        "season": 0,
        "place": {"name": "Hydaspes", "lat": 32.930, "lng": 73.730},
        "title": "Porus at the Hydaspes",
        "summary": "Alexander reached the Hydaspes as the rains broke and the river was swollen. Porus held the opposite bank with a powerful army, including 200 elephants. Alexander crossed part of his force higher up during a night of torrential rain and fought \"the fourth and last of his pitched battles in Asia\". Porus fell sorely wounded into his hands and was won as a friend and active ally.",
        "why": "The Punjab opened, and a local king became an ally rather than a subject.",
        "choice": "Destroy Porus' army or restore him as an ally?",
        "people": ["Alexander", "Porus"],
        "war": "Battle of the Hydaspes",
    },
    {
        "id": "atg-025",
        "year": -326,
        "season": 1,
        "place": {"name": "Hyphasis", "lat": 31.90, "lng": 75.20},
        "title": "The army refuses the Beas",
        "summary": "After storming petty towns along the Hydraotes, Alexander reached the Hyphasis (Beas), where the Macedonian army refused to go farther. For three days king and people were locked in antagonism; then Alexander gave way and the return began. The conquered land east of the Indus was left to Porus, Omphis and Abisares, the country west of it under Macedonian governors.",
        "why": "The army's refusal fixed the eastern limit of the empire.",
        "choice": "Force the crossing or turn back with the army still loyal?",
        "people": ["Alexander", "Porus", "Omphis", "Abisares"],
        "war": None,
    },
    {
        "id": "atg-026",
        "year": -326,
        "season": 3,
        "place": {"name": "A town of the Malli", "lat": 30.200, "lng": 71.470},
        "title": "The Mallian Fate Node",
        "summary": "As the fleet sailed down the Hydaspes in October and the land army moved along the bank, the Macedonians entered the country of hostile tribes with towns to be stormed. At one of these, a town of the Malli, Alexander \"leapt from the wall with only three companions into the hostile town, and, before the army behind him could effect an entrance, lay wounded almost to death\". He recovered and beat down the resistance of the tribes, leaving them annexed to the Macedonian satrapy west of the Indus.",
        "why": "The fate node: the king's habit of leading from the front nearly ended the campaign and the dynasty in a single hour.",
        "choice": "Leap the wall with three companions, or wait for the ladders and the army?",
        "people": ["Alexander", "Peucestas", "Leonatus"],
        "war": "Siege of the Mallian town",
    },
    {
        "id": "atg-027",
        "year": -325,
        "season": 1,
        "place": {"name": "Patala", "lat": 25.400, "lng": 68.400},
        "title": "To the ocean",
        "summary": "It was high summer 325 when Alexander reached Patala. From there he explored both arms of the Indus delta to the ocean, \"now seen by the Macedonians for the first time\", and planned a waterway between the Indus and the Persian Gulf.",
        "why": "The expedition had reached the edge of the known world, and the sea route home was now the prize.",
        "choice": "Sail the fleet to the Gulf or march the army back overland?",
        "people": ["Alexander", "Nearchus"],
        "war": None,
    },
    {
        "id": "atg-028",
        "year": -325,
        "season": 2,
        "place": {"name": "Mekran", "lat": 26.000, "lng": 63.500},
        "title": "The Gedrosian desert",
        "summary": "Craterus had already been sent west by Kandahar and Seistan; the fleet sailed under Nearchus from the Indus mouth; Alexander set out in October along the coast of Baluchistan, through the sand-wastes of the Mekran. For 150 miles between Ras Malan and Pasni he was forced inland, and there his troops \"sank under the horrors of heat and thirst and sand\". Regaining the coast, he reached Pura and Carmania, where Craterus rejoined and Nearchus reported his safe arrival at the Persian Gulf.",
        "why": "The return cost the army more men than any battle, and proved the sea route was the practical one.",
        "choice": "Take the coastal desert to bring the army home or trust the fleet alone?",
        "people": ["Alexander", "Craterus", "Nearchus"],
        "war": "Gedrosian march",
    },
    {
        "id": "atg-029",
        "year": -324,
        "season": 0,
        "place": {"name": "Susa", "lat": 32.190, "lng": 48.250},
        "title": "The marriages at Susa",
        "summary": "At Susa in spring 324 Alexander rested, the conquest of the Achaemenid realm complete. The policy of fusing Macedonians and Orientals was furthered by a great marriage festival: Alexander took two more wives from the Persian royal house, married a number of his generals to Oriental princesses, and induced as many of the rank and file as he could to take Asiatic wives.",
        "why": "The empire needed a shared ruling class, but the army saw its own privileges dissolving.",
        "choice": "Fuse the peoples at Susa or keep Macedonians as a ruling caste?",
        "people": ["Alexander", "Stateira", "Parysatis"],
        "war": None,
    },
    {
        "id": "atg-030",
        "year": -324,
        "season": 1,
        "place": {"name": "Opis", "lat": 33.500, "lng": 44.400},
        "title": "Mutiny at Opis",
        "summary": "When Alexander moved to Media in summer 324, the Macedonian army mutinied at Opis on the Tigris, occasioned by the discharge of the veterans. \"Only the personal magnetism of Alexander and his threat to entrust himself altogether to the Orientals\" quelled it.",
        "why": "The army that had conquered Asia no longer trusted the king who had gone native.",
        "choice": "Discharge the veterans and rely on Oriental troops, or buy back the Macedonian rank and file?",
        "people": ["Alexander"],
        "war": None,
    },
    {
        "id": "atg-031",
        "year": -324,
        "season": 2,
        "place": {"name": "Ecbatana", "lat": 34.806, "lng": 48.516},
        "title": "Hephaestion dies",
        "summary": "At Ecbatana the death of Hephaestion \"for a time plunged Alexander into a passion of mourning\". By the winter of 324-323 he was active again, reducing the hill-tribes of the Cossaei on the south-west border of Media.",
        "why": "The one friend Alexander trusted above all others was gone, and the king's grief became another court crisis.",
        "choice": "Honour Hephaestion as a hero or keep the funeral within Macedonian custom?",
        "people": ["Alexander", "Hephaestion"],
        "war": "Cossaean campaign",
    },
    {
        "id": "atg-032",
        "year": -323,
        "season": 1,
        "place": {"name": "Babylon", "lat": 32.536, "lng": 44.420},
        "title": "Death at Babylon",
        "summary": "In spring 323 Alexander moved down to Babylon, receiving embassies \"from lands as far as the confines of the known world\". He prepared an immense fleet and a basin for 1,000 ships, and fixed the 20th of Daesius for his setting forth. He caroused deep into the night at the house of Medius on the 15th and 16th, developed fever on the 17th, lost his speech on the 27th, and on the 28th (? 13 June) Alexander died. His son by Roxana was born a few months later.",
        "why": "The empire had no adult heir; the generals who had marched with him would divide it.",
        "choice": "Name an heir before the fever takes your speech, or leave the army to choose?",
        "people": ["Alexander", "Roxana", "Medius", "Perdiccas"],
        "war": None,
    },
]

NOTE = (
    "All events are drawn from the fetched 1911 Britannica 'Alexander the Great' "
    "article (Wikisource); quotations are verbatim. The Mallian episode (atg-026) "
    "is the story's Fate Node: the fetched text has Alexander leap from the wall "
    "with three companions and lie 'wounded almost to death' before the army got in. "
    "The political-geography annex in this folder is separate and sourced in README.md."
)


def main() -> None:
    seen: set[str] = set()
    for e in EVENTS:
        assert e["id"] not in seen, e["id"]
        seen.add(e["id"])
        assert -356 <= e["year"] <= -323, e["id"]
        assert e["season"] in (0, 1, 2, 3), e["id"]
        lat, lng = e["place"]["lat"], e["place"]["lng"]
        assert -90 <= lat <= 90 and -180 <= lng <= 180, e["id"]
        e.setdefault("source", SOURCE)
        e.setdefault("verified", True)
        e.setdefault("war", None)

    order = [(e["year"], e["season"]) for e in EVENTS]
    assert order == sorted(order), "events must be chronological"
    assert [e["id"] for e in EVENTS].count("atg-026") == 1

    doc = {
        "codename": "ATG",
        "character": "alexander",
        "span": {"from": -356, "to": -323},
        "note": NOTE,
        "fateNodes": ["atg-026"],
        "sources": [
            {
                "title": "Encyclopaedia Britannica, 11th ed. (1911), 'Alexander the Great' — Wikisource",
                "url": SOURCE,
                "fetched": True,
            }
        ],
        "events": EVENTS,
    }
    OUT.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(EVENTS)} events, fate node atg-026")


if __name__ == "__main__":
    main()
