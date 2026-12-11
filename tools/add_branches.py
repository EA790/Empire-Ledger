#!/usr/bin/env python3
"""Give the three campaigns a branching story tree with multiple endings.

Design
------
The spine stays the sourced, dated biography. A fork is an option that ends the
run early, at an authored ending instead of the next chapter. Endings are
counterfactual fiction ("what might have happened"), never historical claims, and
are labelled that way in every file and on screen.

Each ending is attached to one specific divergence choice, keyed by event id, so
the tree cannot drift when events are re-ordered.

This also gives every option a five-stat delta (Smart, Looks, Happiness,
Sadness, Fitness), which Story Mode carries alongside its resources.

Run: python3 tools/add_branches.py && python3 tools/validate_stories.py
"""

from __future__ import annotations

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
STORIES = ROOT / "data" / "stories"

# (event id, ending type, title, text) — attached to that event's divergence.
ENDINGS: dict[str, list[tuple[str, str, str, str]]] = {
    "alexander": [
        ("atg-001", "alt-history", "A Scholar's Son",
         "Philip sends the boy to Athens instead of to the cavalry. He returns a philosopher with a soft voice and no appetite for war; Macedon's army follows his father's generals, and Alexander dies at fifty in a library, remembered for a book on Homer."),
        ("atg-005", "assassination", "The Cousin's Crown",
         "Spare the rivals and they do not spare you. Amyntas is proclaimed king by the old guard within the year; Alexander is found in the palace garden with a Persian blade in his back, and the invasion of Asia is never prepared."),
        ("atg-007", "alt-history", "Thebes Unbroken",
         "You accept the city's surrender and leave its walls standing. Thebes becomes the meeting place of every Greek grievance; Sparta and Athens join it, and the league your father built dissolves before you ever cross the Hellespont."),
        ("atg-008", "battle", "The River Takes Him",
         "You wait on the bank for the Persians to scatter. They do not. The cavalry charge goes in without you at its head, breaks, and Alexander is cut down in the shallows of the Granicus at twenty-two, his shield never reaching the far side."),
        ("atg-010", "alt-history", "The Great King's Bargain",
         "You take everything west of the Euphrates and call it peace. Darius keeps Persepolis and Susa, and the empire you rule is rich, small and permanently afraid of the army that was left on the other bank."),
        ("atg-011", "battle", "Seven Months Too Long",
         "Tyre holds into a second season. Fever runs through the siege lines; Alexander is carried to the tent with the same illness that nearly killed him in Cilicia, and this time the physicians lose him at thirty."),
        ("atg-013", "alt-history", "Pharaoh Without a Crown",
         "You rule Egypt as the Persians did, through satraps and tax rolls, and refuse the title the priests offer. Memphis never builds the city at the Canopic mouth; the Mediterranean trades with Tyre for another thousand years."),
        ("atg-015", "battle", "The Plain of Bones",
         "At Gaugamela you lead the Companion cavalry too far into the Persian centre. The scythed chariots close behind the wedge and the king is lost in the dust of his own victory; the army that would have taken Babylon disintegrates by nightfall."),
        ("atg-017", "alt-history", "Two Kings",
         "You let Bessus keep Bactria as a vassal and turn west. The empire splits along the Hindu Kush within a year, and Alexander spends the rest of his life defending a frontier he never intended to have."),
        ("atg-018", "assassination", "The Old Guard Revolts",
         "You spare Parmenio. The veterans he commanded for twenty years will not forgive the purge of Philotas; in Ecbatana the king is killed by his own officers, and the murder is blamed on a Persian conspiracy nobody believes."),
        ("atg-021", "assassination", "The Wine and the Sword",
         "Clitus lives through the night. He does not live through the year: the quarrel over Persian manners spreads through the officer corps, and Alexander is stabbed at Maracanda by men who had fought at his father's side."),
        ("atg-022", "alt-history", "Callisthenes Lives",
         "You abandon prostration and keep the philosopher. The Macedonian court stays Macedonian; there is no fusion with the Persian nobility, and the empire remains a foreign occupation that outlives its founder by less than a decade."),
        ("atg-023", "alt-history", "A Son of Two Worlds",
         "You decline the marriage and leave the Sogdian chiefs unreconciled. Bactria never pacifies; instead of India, Alexander spends five years in a mountain war, and dies in a fortress rather than a palace."),
        ("atg-024", "battle", "The Elephants Win",
         "You cross the Hydaspes without the night march. Porus meets you on open ground with two hundred elephants and the phalanx cannot open its ranks in time; Alexander falls in the mud of the Punjab and the east is never entered."),
        ("atg-025", "alt-history", "The Army Turns",
         "You turn back at the Beas without argument. The army reaches Babylon intact, and the king who might have died in the Mallian town lives to divide his satrapies among his generals himself."),
        ("atg-026", "battle", "The Wall at Multan",
         "This time the ladders are not close behind. Alexander takes the wall alone with three companions and is cut down in the street of the Malli at thirty; the wound that nearly killed him in the record finishes the work."),
        ("atg-032", "old-age", "The Road Not to Babylon",
         "You winter in Ecbatana instead of descending to the river, and the fever never finds you. Alexander lives to sixty-one, gray and half-deaf, dividing his time between Babylon and a Macedonian estate, and dies in a bed with his generals watching each other."),
    ],
    "napoleon": [
        ("nap-001", "alt-history", "A Corsican Notary",
         "The family stays in Ajaccio and the boy takes up law. There is no commission at Brienne, no Toulon, no whiff of grapeshot; Napoleon Bonaparte dies in 1821 as a respected provincial magistrate who has never seen Paris."),
        ("nap-003", "battle", "Toulon, 1793",
         "You choose the royalist fleet and the wrong side of the Revolution. The siege ends the other way; the young artillery officer is taken with the town, tried with the rebels, and shot in the arsenal before he is twenty-five."),
        ("nap-005", "assassination", "The Whiff of Grapeshot",
         "You decline to defend the Convention. The royalist column reaches the Tuileries, the Republic falls in a morning, and the officer who would have been its sword is killed in the street outside the church of Saint-Roch."),
        ("nap-006", "alt-history", "A Subordinate General",
         "You accept the role the Directory offers and win their battles for them. There is no independent Italian campaign, no treaty dictated at Campo Formio; you are a useful, well-paid general who is never trusted with an army of your own."),
        ("nap-008", "battle", "The Pyramids and the Plague",
         "You stay in Egypt with the army. The plague and the Mameluke cavalry do what the Directory could not; Bonaparte dies at Jaffa in 1799, and the coup of Brumaire is never attempted."),
        ("nap-010", "assassination", "Brumaire Fails",
         "The deputies do not run. The grenadiers hesitate, the Jacobins recover their nerve, and the general who came to save the Republic is arrested in the orangery at Saint-Cloud and guillotined with his brother."),
        ("nap-015", "battle", "The Sun of Austerlitz",
         "You attack a day early, before the Russian reinforcements are drawn off the Pratzen heights. The allied centre holds, the Guard is committed too late, and Napoleon is killed or captured on the frozen ponds of Moravia."),
        ("nap-019", "alt-history", "The Peace of Tilsit Kept",
         "You honour the agreement and do not turn on Spain. There is no Peninsular ulcer, no Continental System to enforce; the empire settles into a wealthy, uneasy peace and Napoleon dies in the Tuileries of something ordinary."),
        ("nap-021", "battle", "The Spanish Ulcer",
         "You lead in person and the guerrillas do what Wellington could not. A musket ball at Somosierra ends the emperor at forty; the empire is divided among his marshals before the year is out."),
        ("nap-023", "battle", "Russia",
         "You winter at Smolensk instead of pushing on Moscow. The army survives, but the war does not end; two more campaigns bleed France white, and the emperor who was never defeated in the field loses his throne to arithmetic."),
        ("nap-025", "battle", "Leipzig",
         "The bridge over the Elster is blown early. Napoleon is taken on the field with the rearguard, and the allies, who had sworn to end his rule, end it in a cell at Magdeburg."),
        ("nap-026", "alt-history", "No Elba",
         "You refuse exile and fight on. The army is gone, the marshals have changed their coats, and the last emperor of the French dies in a skirmish south of Fontainebleau in April 1814 — martyr rather than legend."),
        ("nap-027", "battle", "The Road to Paris",
         "You march north instead of west. The royalist troops at Grenoble do not join you; the small column is broken at La Mure, and the returned emperor is shot by a captain who had served under him in Italy."),
        ("nap-029", "battle", "Waterloo",
         "You commit the Guard earlier, or later, or not at all. The squares hold, Blücher arrives, and the emperor is killed on the ridge beside La Haye Sainte — the last French army dies with him, and the Bourbons return without terms."),
        ("nap-030", "alt-history", "The American Exile",
         "You reach Rochefort before the cruisers close the roads and take a fast ship west. Napoleon Bonaparte lives out his life in a New Jersey farmhouse, writing bad memoirs, and is buried under a stone that says only 'General'."),
        ("nap-031", "old-age", "St Helena Without the Legend",
         "You accept the title of general and the small house at Longwood without a fight. There is no Mémorial, no Napoleonic legend; you die at sixty-eight of an ordinary illness, and your nephew never becomes emperor."),
        ("nap-033", "alt-history", "The Second Empire",
         "You dictate a myth instead of a record, and it works. The legend outlives you by thirty years, and in 1852 a Bonaparte sits on the throne again — a future bought with the truth about the past."),
    ],
    "muhammad_ali": [
        ("mah-001", "alt-history", "The Tobacco Trader",
         "You stay in Kavala and never take the sultan's commission. There is no pasha of Egypt, no dynasty, no Suez; the province is ruled by whichever Ottoman officer arrives next, and the name Muhammad Ali means nothing outside a market square."),
        ("mah-003", "battle", "The Water at Aboukir",
         "Sidney Smith's gig is elsewhere that morning. The Albanian officer who would have governed Egypt drowns in the bay at thirty, and the country is fought over by Mamelukes and the Porte for another generation."),
        ("mah-004", "assassination", "The Charge at Rahmanieh",
         "You send the regiment and stay with the baggage. The charge fails without you; the clan chiefs find a leader who does not risk his own skin, and Mehemet Ali is murdered in his tent by his own Albanians within the year."),
        ("mah-005", "alt-history", "With the Mamelukes",
         "You stay loyal to the beys. They win, and Egypt remains a Mameluke oligarchy with an Albanian guard; you die a rich commander, never a ruler, and the country has no modern army, no fleet, no Khartum."),
        ("mah-007", "battle", "The British Land at Alexandria",
         "The 1807 expedition is better handled. The British hold Alexandria, then Rosetta, then Cairo; the pasha who might have unified Egypt is killed covering the retreat, and Egypt becomes a British protectorate a century early."),
        ("mah-009", "alt-history", "The Beys Survive",
         "You do not spring the trap at the Citadel. The Mamelukes remain a rival army within Egypt; the country is never centralized, never taxed as one estate, and the pasha spends his life in a balance of forces he cannot break."),
        ("mah-013", "battle", "Navarino",
         "The fleet is saved by staying in port. Without the Greek disaster you keep Constantinople's favour, but the promised pashaliks are still withheld; you die a loyal vali with a small navy and no Syria."),
        ("mah-014", "alt-history", "No Syrian War",
         "You wait for the sultan to move first. He does, with a reorganized army and British advice; the Egyptians are beaten on their own frontier, and the hereditary pashalik is lost before it is ever won."),
        ("mah-016", "battle", "Konia",
         "Reshid Pasha wins the day. The Egyptian army falls back through the Taurus and the sultan's terms are dictated at Cairo; Ibrahim is taken hostage, and the pasha's last years are spent as a supervised governor."),
        ("mah-017", "alt-history", "The Convention Refused",
         "You hold the army within sight of the capital and refuse the Kutaiah terms. Russia lands troops, Britain sends the fleet, and Egypt is partitioned between them before the decade is out — a small country crushed between empires it cannot fight."),
        ("mah-020", "assassination", "The Syrian Revolt",
         "You go to Damascus to crush the rising yourself. A Druze marksman ends the pasha in the street outside the citadel; Ibrahim inherits a province in open revolt and an Ottoman army on the frontier."),
        ("mah-023", "alt-history", "The Offer Accepted",
         "You accept the Porte's terms in 1839: hereditary Egypt, Syria for Ibrahim, and no war. The dynasty is secure forty years early, the fleet stays in Alexandria, and there is no 1840 humiliation to remember."),
        ("mah-025", "battle", "The Fleet at Beirut",
         "You fight the allied squadron instead of withdrawing. The Egyptian navy is sunk in the roads, Ibrahim is cut off in the mountains, and the pasha surrenders on the deck of a British ship — Egypt itself is taken from him."),
        ("mah-026", "assassination", "The Fourth Deposition",
         "You refuse Napier's terms and hold Alexandria. The city falls after a bombardment; in the chaos a Turkish officer who lost a brother at Nezib shoots the old pasha in his own palace, and the firman of 1841 is never issued."),
        ("mah-029", "old-age", "The Last Window",
         "You live to eighty-nine, blind and half-mad, still carried to the window to watch the harbour. The dynasty you founded rules Egypt for another century, and the last thing you hear is a French steamer sounding its horn."),
        ("mah-002", "alt-history", "The Merchant's Road",
         "You keep to the caravan routes and never enter the sultan's service. The Albanian companies are disbanded, the French land at Alexandria against a governor who has never fought, and Egypt enters the nineteenth century as a province of nobody in particular."),
        ("mah-006", "assassination", "The Firman Refused",
         "You tear up the sultan's firman and rule without it. Constantinople declares you a rebel; the Albanian officers who might have defended you are bought one by one, and a knife finds you in the bath-house at Cairo before the month is out."),
        ("mah-010", "battle", "The Desert Column",
         "You lead the Wahhabi expedition yourself and the desert takes the army. Ambushed in a wadi short of Diriyah, the pasha's column is destroyed and his body is never recovered; the Arabian war ends with an Ottoman general governing Egypt from the citadel."),
        ("mah-011", "battle", "The Greek Command",
         "You take the Greek command in person and sail with the fleet. At Navarino the allied squadrons do not stop at a demonstration; the Egyptian flagship is sunk with the pasha aboard, and the dynasty dies in its first generation."),
    ],
}

# The historical close of each life, used when a run reaches the final chapter
# without taking an early ending. It is a node in the tree like any other.
CANON_ENDINGS: dict[str, tuple[str, str]] = {
    "alexander": (
        "The Fever at Babylon",
        "Alexander dies in Nebuchadnezzar's palace in June 323 BCE, thirty-two years old, after ten days of fever. His generals gather around the bed; within a generation the empire is carved into successor kingdoms, and the city he meant to make his capital is abandoned to the river.",
    ),
    "napoleon": (
        "St Helena",
        "Napoleon dies at Longwood on 5 May 1821, aged fifty-one, attended by British doctors and a handful of loyal servants. The autopsy is disputed, the memoirs are dictated, and the legend begins its long career without him.",
    ),
    "muhammad_ali": (
        "The Dynasty Endures",
        "Muhammad Ali dies at Alexandria on 2 August 1849, aged eighty, with Ibrahim already dead and Abbas I waiting in the next room. The firman of 1841 keeps Egypt hereditary in his family; his descendants rule until 1953.",
    ),
}


def main() -> None:
    for path in sorted(STORIES.glob("*.json")):
        doc = json.loads(path.read_text())
        character = doc["character"]
        rows = ENDINGS.get(character)
        if not rows:
            continue
        by_event = {e["id"]: e for e in doc["events"]}
        endings = []
        for event_id, etype, title, text in rows:
            event = by_event.get(event_id)
            if event is None:
                raise SystemExit(f"{character}: ending points at missing event {event_id}")
            eid = event_id.replace("-0", "-e", 1) if "-0" in event_id else f"{event_id}-e"
            eid = f"end-{eid}"
            endings.append(
                {
                    "id": eid,
                    "type": etype,
                    "title": title,
                    "text": text,
                    "eventId": event_id,
                }
            )
            # Attach to the divergence option: that is the fork that leaves the record.
            options = event["options"]
            diverge = next(o for o in options if o["id"] == "diverge")
            diverge["ending"] = eid
            # Canon readings keep their own small stat flavour.
            canon = next(o for o in options if o["id"] == "canon")
            canon.setdefault("stats", {})
            diverge.setdefault("stats", {})

        # Five-stat deltas. These are game mechanics, not historical claims: the
        # canon reading is the life as it was lived (wits and standing), the
        # divergence costs composure and buys hardiness.
        fate = set(doc.get("fateNodes", []))
        for i, event in enumerate(doc["events"]):
            canon = next(o for o in event["options"] if o["id"] == "canon")
            diverge = next(o for o in event["options"] if o["id"] == "diverge")
            war = event.get("war") is not None
            is_fate = event["id"] in fate
            canon["stats"] = {
                "smart": 3 if is_fate else (2 if war else 1),
                "looks": 1 if i % 4 == 0 else 0,
                "happiness": 2 if is_fate else 1,
                "sadness": -1 if is_fate else 0,
                "fitness": 2 if (war or is_fate) else 0,
            }
            diverge["stats"] = {
                "smart": 1 if is_fate else 0,
                "looks": 0,
                "happiness": -2 if is_fate else -1,
                "sadness": 3 if is_fate else 1,
                "fitness": 3 if war else 2,
            }

        # Every ending should be reachable from exactly one event.
        assert len({e["id"] for e in endings}) == len(endings)
        title, text = CANON_ENDINGS[character]
        last = doc["events"][-1]["id"]
        doc["canonEnding"] = {
            "id": f"end-{doc['codename'].lower()}-canon",
            "type": "canon",
            "title": title,
            "text": text,
            "eventId": last,
        }
        doc["endings"] = endings
        doc["endingPolicy"] = (
            "Canon paths follow the sourced record to the final chapter. Endings attached to a "
            "divergence are counterfactual fiction, not historical claims; each is labelled "
            "'ALTERNATE HISTORY' on screen."
        )
        path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
        print(f"{path.name}: {len(endings)} endings")


if __name__ == "__main__":
    main()
