#!/usr/bin/env python3
"""Append the 1815-1821 tail to maps/NAP/napoleon.json.

The existing 26 events stop at the first abdication in April 1814. Two fetched
1911 Britannica articles carry the rest:

  * "Napoleon I." — the return from Elba, the Hundred Days, the second
    abdication, the Bellerophon, St Helena and the death in 1821.
  * "Waterloo Campaign, 1815" — the battle itself, which the biography skips.

Quotations are verbatim from those pages. Run: python3 tools/append_napoleon_tail.py
"""

from __future__ import annotations

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATH = ROOT / "data" / "stories" / "napoleon.json"

BIO = "https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Napoleon_I."
CAMPAIGN = "https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Waterloo_Campaign,_1815"

EVENTS = [
    {
        "id": "nap-027",
        "year": 1815,
        "season": 0,
        "place": {"name": "Golfe-Juan", "lat": 43.564, "lng": 7.078},
        "title": "The return from Elba",
        "summary": "\"On the 26th of February 1815, when the English and French guardships were absent, he slipped away from Porto Ferrajo with some 1000 men and landed near Antibes on the 1st of March.\" Except in royalist Provence he was welcomed everywhere; \"firing no shot in his defence, his little troop swelled until it became an army\". Ney, who had said Napoleon ought to be brought to Paris in an iron cage, joined him with 6,000 men on 14 March, and five days later the emperor entered the capital, whence Louis XVIII had fled.",
        "why": "The monarchy collapsed without a battle, and the powers at Vienna declared him an outlaw on 13 March.",
        "choice": "March on Paris openly or gather the army quietly before the Bourbons can react?",
        "people": ["Napoleon Bonaparte", "Michel Ney", "Louis XVIII"],
        "war": None,
        "source": BIO,
        "verified": True,
    },
    {
        "id": "nap-028",
        "year": 1815,
        "season": 1,
        "place": {"name": "Paris", "lat": 48.857, "lng": 2.352},
        "title": "The Champ de Mai",
        "summary": "The new constitution, the Acte additionnel, was drawn up by Benjamin Constant: an hereditary chamber of peers and a chamber of representatives chosen by electoral colleges that held \"scarcely one hundredth part of the citizens of France\". Only 1,532,527 votes were cast for it, less than half the plebiscites of the Consulate. The Champ de Mai was held on 1 June, and on 3 June the deputies chose the liberal Lanjuinais as their president. Napoleon ended his speech: \"My will is that of the people: my rights are its rights.\" The words, the article says, rang hollow.",
        "why": "He promised a constitutional reign he did not believe in, and neither the liberals nor the army trusted the performance.",
        "choice": "Govern as a constitutional monarch or dissolve the chambers at the first victory?",
        "people": ["Napoleon Bonaparte", "Benjamin Constant", "Lanjuinais"],
        "war": None,
        "source": BIO,
        "verified": True,
    },
    {
        "id": "nap-029",
        "year": 1815,
        "season": 1,
        "place": {"name": "Waterloo", "lat": 50.680, "lng": 4.412},
        "title": "Waterloo",
        "summary": "Wellington took up his position astride the Nivelles-Brussels and Charleroi-Brussels roads with 67,600 men, of whom only 29,800 were British or King's German Legion. Hougoumont and La Haye Sainte were the keys of his line. Ney's corps failed against the allied centre, the great cavalry charges could not break a single square, and La Haye Sainte fell only about 6 p.m. Napoleon sent forward the Guard in three échelons; all were repulsed. \"As the Guard recoiled (about 8 p.m.) Zieten pierced the north-east corner of the French front, and their whole line gave way.\" Two battalions of the 1st Grenadiers stood to the last. The French lost over 40,000 men and almost all their artillery; Wellington over 15,000, the Prussians 7,000.",
        "why": "The last field army of the empire was destroyed in a single evening, and with it the dynasty's last chance.",
        "choice": "Commit the Guard or keep it as the reserve that could cover a retreat?",
        "people": ["Napoleon Bonaparte", "Duke of Wellington", "Gebhard Leberecht von Blücher", "Michel Ney"],
        "war": "Battle of Waterloo",
        "source": CAMPAIGN,
        "verified": True,
    },
    {
        "id": "nap-030",
        "year": 1815,
        "season": 2,
        "place": {"name": "Rochefort", "lat": 46.160, "lng": -1.152},
        "title": "The second abdication",
        "summary": "He reached Paris three days after Waterloo still hoping to rouse national resistance, but the chambers and the public forbade it. \"When Lucien pressed him to 'dare', he replied 'Alas, I have dared only too much already.'\" On 22 June he abdicated in favour of his son, then retired to Malmaison. On 3 July he reached Rochefort, where British cruisers cut off his hope of escape; on 13 July he chose to throw himself on the generosity of the British government and dictated a letter to the prince regent comparing himself to Themistocles. On the 15th he mounted the deck of the \"Bellerophon\".",
        "why": "He surrendered to the one enemy he judged honourable, and became in all but name a prisoner of Great Britain.",
        "choice": "Sail for the United States or trust the British to treat him as a guest?",
        "people": ["Napoleon Bonaparte", "Lucien Bonaparte", "Captain Maitland"],
        "war": None,
        "source": BIO,
        "verified": True,
    },
    {
        "id": "nap-031",
        "year": 1815,
        "season": 3,
        "place": {"name": "Jamestown, St Helena", "lat": -15.925, "lng": -5.717},
        "title": "St Helena",
        "summary": "The British government sent him to St Helena, whose formation allowed a captive some freedom of movement without the perils of Elba. He sailed on H.M.S. \"Northumberland\"; the title of emperor, held at Elba, was forfeited, and he was now treated officially as a general. He landed on 17 October 1815, lived first at \"The Briars\" with the Balcombes and then at Longwood. The first governor, General Wilks, was soon replaced by Sir Hudson Lowe, judged less amenable to his influence.",
        "why": "The man who had ruled Europe was now a general on a rock in the South Atlantic.",
        "choice": "Refuse the title of general or accept it and keep the household together?",
        "people": ["Napoleon Bonaparte", "Hudson Lowe", "Las Cases", "Bertrand", "Gourgaud", "Montholon"],
        "war": None,
        "source": BIO,
        "verified": True,
    },
    {
        "id": "nap-032",
        "year": 1818,
        "season": 1,
        "place": {"name": "Longwood House", "lat": -15.950, "lng": -5.683},
        "title": "The memoirs",
        "summary": "His chief relaxations at St Helena were dictating his memoirs to Montholon and compiling monographs on military and political topics — précis of the wars of Julius Caesar, Turenne and Frederick the Great. The Mémorial de Sainte-Hélène, compiled by Las Cases from his conversations, was written with \"the obvious aim of creating a Napoleonic legend\", yet the article grants it great interest: his reflections on the ruin wrought by the war in Spain, and on marrying an Austrian princess — \"There I stepped on to an abyss covered with flowers.\"",
        "why": "Defeat was being rewritten into a legend that would bring his nephew to power.",
        "choice": "Dictate an honest account or build the legend that could restore the dynasty?",
        "people": ["Napoleon Bonaparte", "Montholon", "Las Cases", "Gourgaud"],
        "war": None,
        "source": BIO,
        "verified": True,
    },
    {
        "id": "nap-033",
        "year": 1821,
        "season": 0,
        "place": {"name": "Longwood House", "lat": -15.950, "lng": -5.683},
        "title": "Death at Longwood",
        "summary": "\"The great warrior, who died of cancer on the 5th of May 1821, was thereafter enshrouded in mists of legend through which his form loomed as that of a Prometheus condemned to a lingering agony for his devotion to the cause of humanity.\" The article calls this a perversion of fact, and says it was that perversion which made the career of Napoleon III possible.",
        "why": "The legend outlived the man and remade French politics for a generation.",
        "choice": "Leave a sober record of the reign or a myth fit for a second empire?",
        "people": ["Napoleon Bonaparte"],
        "war": None,
        "source": BIO,
        "verified": True,
    },
]


def main() -> None:
    doc = json.loads(PATH.read_text())
    have = {e["id"] for e in doc["events"]}
    added = [dict(e) for e in EVENTS if e["id"] not in have]
    doc["events"].extend(added)
    doc["events"].sort(key=lambda e: (e["year"], e["season"] if e["season"] is not None else 0))

    # Four early events were authored with a year but no season, which leaves
    # them unplaceable on the seasonal timeline. Their season comes from the
    # article's own chronology: the 25-27 August 1805 decision to strike Austria
    # is summer, Trafalgar falls in the autumn and Austerlitz in December, Tilsit followed
    # Friedland in July 1807, and the Spanish intervention and the order of
    # nobility both fall in the spring of 1808.
    season_fix = {"nap-016": 2, "nap-017": 3, "nap-022": 1, "nap-024": 0}
    for e in doc["events"]:
        if e.get("season") is None and e["id"] in season_fix:
            e["season"] = season_fix[e["id"]]

    doc["fateNodes"] = ["nap-029"]  # Waterloo

    # The old note said the tail could not be sourced. It can now.
    doc["note"] = (
        "Events are drawn from two fetched 1911 Britannica articles, both on Wikisource: "
        "'Napoleon I.' (birth to the first abdication, and the return, exile and death) and "
        "'Waterloo Campaign, 1815' (the battle itself, which the biography only mentions). "
        "Quotations are verbatim. The two articles disagree on the date of the surrender to "
        "the British — 14 July in the campaign article, 15 July in the biography — and the "
        "event follows the biography, noting the discrepancy is not resolved by either."
    )
    doc["span"] = {"from": 1769, "to": 1821}
    srcs = {s["url"]: s for s in doc.get("sources", [])}
    srcs[BIO] = {
        "title": "Encyclopaedia Britannica, 11th ed. (1911), 'Napoleon I.' — Wikisource",
        "url": BIO,
        "fetched": True,
    }
    srcs[CAMPAIGN] = {
        "title": "Encyclopaedia Britannica, 11th ed. (1911), 'Waterloo Campaign, 1815' — Wikisource",
        "url": CAMPAIGN,
        "fetched": True,
    }
    doc["sources"] = list(srcs.values())

    PATH.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    print(f"napoleon: {len(doc['events'])} events, {len(added)} added, span {doc['span']}")


if __name__ == "__main__":
    main()
