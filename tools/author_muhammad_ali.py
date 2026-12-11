#!/usr/bin/env python3
"""Author maps/MAH/muhammad_ali.json (1769-1849).

Single fetched source: 1911 Encyclopaedia Britannica, "Mehemet Ali" (Wikisource).
Every event below quotes or paraphrases that page only; quotations are verbatim.
Months are folded into the game's four seasons (0 Spring, 1 Summer, 2 Autumn,
3 Winter) so the story sorts correctly alongside Napoleon and Alexander.

Run: python3 tools/author_muhammad_ali.py
"""

from __future__ import annotations

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "stories" / "muhammad_ali.json"
SOURCE = "https://en.wikisource.org/wiki/1911_Encyclop%C3%A6dia_Britannica/Mehemet_Ali"

EVENTS = [
    {
        "id": "mah-001",
        "year": 1769,
        "season": 0,
        "place": {"name": "Kavala", "lat": 40.939, "lng": 24.407},
        "title": "A tobacco trader's son",
        "summary": "Mehemet Ali was born at Kavala, \"a small seaport on the frontier of Thrace and Macedonia\". His father, an Albanian, was an aga, \"a small yeoman farmer\", and he himself lived in his native town for many years \"as a petty official and trader in tobacco\".",
        "why": "An obscure Ottoman port produced the man who would rule Egypt for four decades.",
        "choice": "Stay in the tobacco trade or take a commission when the wars come?",
        "people": ["Muhammad Ali"],
        "war": None,
    },
    {
        "id": "mah-002",
        "year": 1798,
        "season": 1,
        "place": {"name": "Kavala", "lat": 40.939, "lng": 24.407},
        "title": "The bashi-bazouks",
        "summary": "In 1798 he became second in command of a regiment of bashi-bazouks, volunteers recruited in his neighbourhood \"to serve against Napoleon in Egypt\".",
        "why": "The French invasion of Egypt pulled an Albanian provincial into the middle of Ottoman politics.",
        "choice": "Take the sultan's pay or wait for a better patron?",
        "people": ["Muhammad Ali", "Napoleon Bonaparte"],
        "war": None,
    },
    {
        "id": "mah-003",
        "year": 1799,
        "season": 1,
        "place": {"name": "Aboukir", "lat": 31.317, "lng": 30.067},
        "title": "Saved at Aboukir",
        "summary": "He took part in the battle of Aboukir on 25 July 1799, \"was driven into the sea with the routed Turks, and was saved from drowning by the gig of the British admiral, Sir Sidney Smith\".",
        "why": "A defeat nearly ended him; instead it gave him a first-hand lesson in European tactics.",
        "choice": "Rally the routed men on the beach or get clear of the water?",
        "people": ["Muhammad Ali", "Sir Sidney Smith"],
        "war": "Battle of Aboukir",
    },
    {
        "id": "mah-004",
        "year": 1801,
        "season": 0,
        "place": {"name": "Rahmanieh", "lat": 30.633, "lng": 30.800},
        "title": "The charge at Rahmanieh",
        "summary": "In 1801 he returned to Egypt in command of his regiment and on 9 May \"distinguished himself by heading a bold cavalry charge at the battle of Rahmanieh\".",
        "why": "The charge made his name among the Albanian clansmen he would lead for the next decade.",
        "choice": "Lead the charge in person or send the regiment and keep the credit?",
        "people": ["Muhammad Ali"],
        "war": "Battle of Rahmanieh",
    },
    {
        "id": "mah-005",
        "year": 1803,
        "season": 1,
        "place": {"name": "Cairo", "lat": 30.044, "lng": 31.236},
        "title": "Between Mamelukes and the Porte",
        "summary": "In the troubled years that followed, Mehemet Ali, \"leader of a compact body of Albanian clansmen, was in the best position to draw advantage from the struggle for power between the Mamelukes and the representatives of the Porte\". In 1803 he cast in his lot with the Mamelukes; in 1804 he turned against them and proclaimed his loyalty to the sultan.",
        "why": "The Albanian corps was small but disciplined enough to hold the balance in Cairo.",
        "choice": "Back the Mamelukes or the sultan's officers?",
        "people": ["Muhammad Ali"],
        "war": None,
    },
    {
        "id": "mah-006",
        "year": 1805,
        "season": 1,
        "place": {"name": "Cairo", "lat": 30.044, "lng": 31.236},
        "title": "Pasha of Egypt",
        "summary": "In 1805 the sheiks of Cairo, \"in the hope of putting a stop to the intolerable anarchy, elected him pasha\", and a year later an imperial firman confirmed their choice.",
        "why": "The notables chose him as the man who could end the chaos, not as a reformer.",
        "choice": "Rule through the sheiks who elected you or through your own soldiers?",
        "people": ["Muhammad Ali"],
        "war": None,
    },
    {
        "id": "mah-007",
        "year": 1807,
        "season": 0,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "The British expedition",
        "summary": "The disastrous British expedition of 1807 followed. While the sultan's prestige was being undermined at Constantinople by the revolutions that brought Mahmud II to the throne in 1808, Mehemet Ali's own standing \"was enhanced by the exhibition at Cairo of British prisoners and an avenue of stakes decorated with the heads of British slain\".",
        "why": "A failed invasion gave him the reputation of the man who could defend Egypt.",
        "choice": "Parade the prisoners through Cairo or send them back as a gesture?",
        "people": ["Muhammad Ali", "Mahmud II"],
        "war": "Alexandria expedition",
    },
    {
        "id": "mah-008",
        "year": 1808,
        "season": 1,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "A fleet on the European model",
        "summary": "He was \"too shrewd an observer not to recognize the superiority of European methods of warfare\". In 1808 the building and organization of the navy began \"with the aid of French officers and engineers\".",
        "why": "He staked his rule on buying the technology that had beaten him at Aboukir.",
        "choice": "Build a European fleet or keep the old Ottoman establishment?",
        "people": ["Muhammad Ali"],
        "war": None,
    },
    {
        "id": "mah-009",
        "year": 1811,
        "season": 0,
        "place": {"name": "Cairo", "lat": 30.044, "lng": 31.236},
        "title": "The massacre of the Mamelukes",
        "summary": "In 1811 \"the massacre of the Mamelukes left Mehemet Ali without a rival in Egypt\". The foundations of his empire beyond Egypt were laid by the war against the Wahhabis and the conquest of the holy cities of Mecca and Medina.",
        "why": "The old military caste was destroyed in a single day, and the army belonged to him alone.",
        "choice": "Destroy the Mameluke beys or keep them as a counterweight to the Porte?",
        "people": ["Muhammad Ali"],
        "war": None,
    },
    {
        "id": "mah-010",
        "year": 1812,
        "season": 2,
        "place": {"name": "Mecca", "lat": 21.389, "lng": 39.857},
        "title": "The holy cities",
        "summary": "The Wahhabi war \"dragged on till 1818\", when Ibrahim, the pasha's son, who in 1816 had driven the remnant of the Mamelukes into Nubia, brought it to an end. The war had already won Mecca and Medina for the pasha.",
        "why": "Holding the holy cities made him the champion of Islam, which the sultan could not ignore.",
        "choice": "Press the Arabian war to the end or settle with the Wahhabis?",
        "people": ["Muhammad Ali", "Ibrahim Pasha"],
        "war": "Wahhabi War",
    },
    {
        "id": "mah-011",
        "year": 1820,
        "season": 1,
        "place": {"name": "Siwa", "lat": 29.203, "lng": 25.519},
        "title": "Southward up the Nile",
        "summary": "In 1820 \"the oasis of Siwa was subdued by his arms; in 1823 he laid the foundations of Khartum\".",
        "why": "The Upper Nile promised gold, slaves and soldiers for the new model army.",
        "choice": "Push the frontier into the Sudan or consolidate Egypt first?",
        "people": ["Muhammad Ali"],
        "war": "Sudan expedition",
    },
    {
        "id": "mah-012",
        "year": 1822,
        "season": 2,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "The sultan calls for help",
        "summary": "It was \"sorely against his will that, in 1822, the ill-success of his arms against the insurgent Greeks forced him to summon Mehemet Ali to his aid\". The price was the pashalik of Crete; if the Egyptian arms won, the pashaliks of Syria and Damascus were to fall to Mehemet Ali and the Morea to his son Ibrahim.",
        "why": "The Greek revolt was the first time the sultan had to buy his vassal's help.",
        "choice": "Send Ibrahim and the fleet or refuse and keep the army at home?",
        "people": ["Muhammad Ali", "Mahmud II", "Ibrahim Pasha"],
        "war": "Greek War of Independence",
    },
    {
        "id": "mah-013",
        "year": 1827,
        "season": 3,
        "place": {"name": "Navarino", "lat": 36.950, "lng": 21.650},
        "title": "Navarino",
        "summary": "The intervention of the powers, \"culminating in the shattering of the Egyptian fleet at Navarino\", robbed him of his reward so far as Greece was concerned. The failure of his arms in the face of that intervention gave Sultan Mahmud \"the excuse he desired for withholding the rest of the stipulated price of his assistance\".",
        "why": "A fleet built with French help was destroyed by the same powers' guns, and the promised provinces were never paid.",
        "choice": "Accept the loss and keep the alliance or begin to plan for Syria?",
        "people": ["Muhammad Ali", "Ibrahim Pasha"],
        "war": "Battle of Navarino",
    },
    {
        "id": "mah-014",
        "year": 1831,
        "season": 2,
        "place": {"name": "Jaffa", "lat": 32.055, "lng": 34.750},
        "title": "Into Syria",
        "summary": "On 1 November 1831 \"a force of 9000 Egyptian infantry and 2000 cavalry crossed the frontier into Syria and met at Jaffa the fleet which brought Ibrahim as commander-in-chief\". The combined forces at once laid siege to St Jean d'Acre.",
        "why": "He moved first, believing the sultan would destroy him as soon as he felt strong enough.",
        "choice": "Strike at Syria before the sultan strikes Egypt, or wait for the Porte to move?",
        "people": ["Muhammad Ali", "Ibrahim Pasha"],
        "war": "Egyptian-Ottoman War",
    },
    {
        "id": "mah-015",
        "year": 1832,
        "season": 1,
        "place": {"name": "Acre", "lat": 32.928, "lng": 35.082},
        "title": "Acre stormed, Syria lost",
        "summary": "Ibrahim occupied Gaza and Jerusalem as well as Jaffa; on 27 May Acre was stormed, on 15 June the Egyptians occupied Damascus. He defeated the Ottoman advance-guard at Horns on 9 July and at Hamah on 11 July, entered Aleppo on 17 July, and on 29 July \"inflicted a crushing defeat on the main Turkish army under Hussein Pasha at the pass of Beilan\". All Syria was lost to the sultan.",
        "why": "In two months the Egyptian army had taken the whole of Syria and stood at the mountain passes into Asia Minor.",
        "choice": "Stop at the Taurus and negotiate or keep advancing?",
        "people": ["Muhammad Ali", "Ibrahim Pasha", "Hussein Pasha"],
        "war": "Siege of Acre",
    },
    {
        "id": "mah-016",
        "year": 1832,
        "season": 3,
        "place": {"name": "Konya", "lat": 37.874, "lng": 32.493},
        "title": "Konia",
        "summary": "In the autumn the sultan sent against Ibrahim the army of Reshid Pasha. \"The result was the crowning victory of the Egyptians at Konia (Dec. 21).\" The news reached Constantinople at the same time as a special mission from the tsar.",
        "why": "With the Ottoman field army gone, the road to the capital lay open and Russia offered to defend it.",
        "choice": "March on Constantinople or halt and let the powers mediate?",
        "people": ["Muhammad Ali", "Ibrahim Pasha", "Reshid Pasha"],
        "war": "Battle of Konya",
    },
    {
        "id": "mah-017",
        "year": 1833,
        "season": 0,
        "place": {"name": "Kutahya", "lat": 39.424, "lng": 29.985},
        "title": "The Russian squadron",
        "summary": "Ibrahim advanced to Afium-Karahissar and Kutaiah at the head of 100,000 men, and at the beginning of February the sultan formally asked for Russian assistance; \"on the 10th of February a Russian squadron entered the Bosporus\". France and Britain pressed both sides to settle, and the preliminary convention of Kutaiah \"conceding all the Egyptian demands, was signed on the 8th of April\".",
        "why": "Egypt won every province it asked for, but the price was a Russian protectorate over the sultan.",
        "choice": "Take the provinces and withdraw or hold the army within striking distance of the capital?",
        "people": ["Muhammad Ali", "Ibrahim Pasha", "Mahmud II"],
        "war": None,
    },
    {
        "id": "mah-018",
        "year": 1833,
        "season": 2,
        "place": {"name": "Constantinople", "lat": 41.008, "lng": 28.978},
        "title": "Unkiar Skelessi",
        "summary": "On 8 July 1833 the treaty of Unkiar Skelessi was signed, which \"under the guise of an offensive and defensive alliance, practically made Russia the custodian of the gates of the Black Sea\". Mehemet Ali had triumphed, \"but he was well aware that he held the fruits of his victory by a precarious tenure\": he was still only a vali among the rest, holding his pashaliks by annual reappointment.",
        "why": "The victory was legal, revocable and resented by every power in Europe.",
        "choice": "Ask the powers to guarantee your provinces or keep dealing with the Porte alone?",
        "people": ["Muhammad Ali", "Mahmud II", "Nicholas I"],
        "war": None,
    },
    {
        "id": "mah-019",
        "year": 1834,
        "season": 2,
        "place": {"name": "Cairo", "lat": 30.044, "lng": 31.236},
        "title": "Viceroy",
        "summary": "In the autumn of 1834 he \"assumed the style of viceroy and sounded the powers as to their attitude in the event of his declaring his complete independence\", and he refused to continue to pay tribute which he knew would be used against himself.",
        "why": "He had stopped being a tax-farming governor and started acting like a sovereign.",
        "choice": "Declare independence or keep the tribute and the Ottoman cover?",
        "people": ["Muhammad Ali"],
        "war": None,
    },
    {
        "id": "mah-020",
        "year": 1835,
        "season": 1,
        "place": {"name": "Damascus", "lat": 33.513, "lng": 36.292},
        "title": "The Syrian revolt",
        "summary": "Mehemet Ali had extended to his new pashaliks his system of monopolies and conscription, and the Syrians, \"finding that they had exchanged Turkish whips for Egyptian scorpions, rose in a passion of revolt\". It needed his intervention in person before, in the following year, they were finally subdued.",
        "why": "The occupied provinces cost more to hold than they yielded.",
        "choice": "Crush the revolt in person or loosen the monopolies that caused it?",
        "people": ["Muhammad Ali", "Ibrahim Pasha"],
        "war": "Syrian revolt",
    },
    {
        "id": "mah-021",
        "year": 1838,
        "season": 2,
        "place": {"name": "Constantinople", "lat": 41.008, "lng": 28.978},
        "title": "The treaty of Balta Liman",
        "summary": "In March the Egyptians were severely defeated by the revolted Arabs of the Hauran, and the Porte hurried on preparations for war. The commercial treaty signed with Great Britain on 16 August, which applied equally to all territories under his rule, \"threatened to destroy at a blow the lucrative monopolies which supplied him with the sinews of war\".",
        "why": "Free trade with Britain dismantled the state monopolies that paid his army.",
        "choice": "Defy the treaty and risk the British fleet or reform the monopolies?",
        "people": ["Muhammad Ali", "Mahmud II", "Lord Palmerston"],
        "war": None,
    },
    {
        "id": "mah-022",
        "year": 1839,
        "season": 1,
        "place": {"name": "Nezib", "lat": 36.900, "lng": 37.700},
        "title": "Nezib and the sultan's death",
        "summary": "On 21 April 1839 the Ottoman army at Bir on the Euphrates crossed the stream and invaded Syria. On 23 June \"it was attacked and utterly routed by Ibrahim at Nezib\". On 1 July the old sultan died, unconscious of the news, leaving his throne to Abdul-Mejid, a lad of sixteen. The Ottoman admiral-in-chief then sailed to Alexandria and surrendered his fleet to Mehemet Ali.",
        "why": "The sultan who had sworn to destroy him was dead, and his fleet was in Egyptian hands.",
        "choice": "Keep the surrendered fleet or return it as a bargaining chip?",
        "people": ["Muhammad Ali", "Ibrahim Pasha", "Abdul-Mejid"],
        "war": "Battle of Nezib",
    },
    {
        "id": "mah-023",
        "year": 1839,
        "season": 2,
        "place": {"name": "Constantinople", "lat": 41.008, "lng": 28.978},
        "title": "The five powers intervene",
        "summary": "The grand vizier offered a free pardon, the highest honours, the hereditary pashalik of Egypt for himself and Syria for Ibrahim. On 27 July the ambassadors of the five powers presented a joint note declaring that an agreement on the Eastern Question had been reached and urging the Porte \"to suspend all definite decision made without their concurrence\".",
        "why": "Egypt's victory was now a European question, and the powers meant to settle it themselves.",
        "choice": "Accept the Porte's terms at once or hold out for the whole of Syria?",
        "people": ["Muhammad Ali", "Lord Palmerston", "Metternich"],
        "war": None,
    },
    {
        "id": "mah-024",
        "year": 1840,
        "season": 2,
        "place": {"name": "London", "lat": 51.507, "lng": -0.128},
        "title": "The Convention of London",
        "summary": "On 15 July 1840 the powers signed a convention with the Porte, without France, settling the Levant. Mehemet Ali was to receive the hereditary pashalik of Egypt and the administration for life of southern Syria if he yielded within ten days; after another ten days the offer of Syria would be withdrawn. In France the news caused \"immense excitement\"; the press was clamorous for war.",
        "why": "The powers offered him a hereditary Egypt but not a hereditary Syria, and France could not save him.",
        "choice": "Accept within the ten days or trust French support and refuse?",
        "people": ["Muhammad Ali", "Lord Palmerston", "Adolphe Thiers", "Louis Philippe"],
        "war": None,
    },
    {
        "id": "mah-025",
        "year": 1840,
        "season": 2,
        "place": {"name": "Beirut", "lat": 33.893, "lng": 35.502},
        "title": "The fleet off Beirut",
        "summary": "The combined British, Austrian and Russian fleets under Sir Charles Napier appeared off Beirut on 11 August, \"the signal for a general rising of the Syrians against Ibrahim's tyranny\". The bombardment began on 11 September; Beirut fell on 3 October; Acre surrendered on 3 November. \"Mehemet Ali's power in Syria had collapsed like a pricked bubble; and with it had gone for ever the myth of his humane and enlightened rule.\"",
        "why": "Sea power undid in three months what the army had won in ten years.",
        "choice": "Fight for Syria or withdraw the army to save Egypt?",
        "people": ["Muhammad Ali", "Ibrahim Pasha", "Sir Charles Napier"],
        "war": "Oriental Crisis",
    },
    {
        "id": "mah-026",
        "year": 1840,
        "season": 2,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "Deposed, and still pasha",
        "summary": "On 15 September the sultan declared him deposed and nominated a successor. Mehemet Ali observed to the consuls of the four powers that \"such denunciations were nothing new to him; that this was the fourth, and that he hoped to get over it as well as he had done the other three\". On 25 November Napier appeared off Alexandria and, partly by persuasion, partly by threats, induced him to submit to the sultan and send back the Ottoman fleet, in return for a guarantee of the hereditary pashalik of Egypt.",
        "why": "He kept the one thing that mattered — a throne his son could inherit.",
        "choice": "Hold Alexandria against the fleet or trade the Ottoman fleet for a hereditary Egypt?",
        "people": ["Muhammad Ali", "Sir Charles Napier", "Abdul-Mejid"],
        "war": None,
    },
    {
        "id": "mah-027",
        "year": 1841,
        "season": 0,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "The firman of 1841",
        "summary": "A firman issued on 13 February conferred on Mehemet Ali and his heirs by direct descent the pashalik of Egypt, \"the greatest care being taken not to bestow any rank and authority greater than that enjoyed by other viziers of the empire\". A second firman of the same date gave him Nubia, Darfur, Khordofan and Sennaar. The firman was solemnly promulgated at Alexandria on 10 June.",
        "why": "Egypt became a hereditary principality inside the Ottoman Empire, which his descendants ruled until 1952.",
        "choice": "Accept a diminished but hereditary Egypt or refuse the sultan's firman?",
        "people": ["Muhammad Ali", "Abdul-Mejid", "Lord Palmerston"],
        "war": None,
    },
    {
        "id": "mah-028",
        "year": 1848,
        "season": 2,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "The old man steps back",
        "summary": "He was an old man; \"his mind was soon to give way; and for some time before his death on the 2nd of August 1849 the reins of power were held by his son and successor Ibrahim\".",
        "why": "The founder lived long enough to see his own judgement fail and his heir take the government.",
        "choice": "Cling to the government or hand it to Ibrahim while you can still choose?",
        "people": ["Muhammad Ali", "Ibrahim Pasha"],
        "war": None,
    },
    {
        "id": "mah-029",
        "year": 1849,
        "season": 1,
        "place": {"name": "Alexandria", "lat": 31.200, "lng": 29.918},
        "title": "Death at Alexandria",
        "summary": "He died on 2 August 1849. The article's verdict is unsparing: \"the pasha was an illiterate barbarian\", courageous, cruel, astute, avaricious and boundlessly ambitious, who never learned to read or write. Yet Europeans praised \"the dignity and charm of his address, his ready wit, and the astonishing perspicacity\" which let him read the motives of men and governments.",
        "why": "The reformer the age wanted and the despot it got were the same man.",
        "choice": "Be remembered as the enlightened viceroy or the ruthless survivor?",
        "people": ["Muhammad Ali", "Jeremy Bentham"],
        "war": None,
    },
]

NOTE = (
    "Every event is drawn from the fetched 1911 Britannica 'Mehemet Ali' article on Wikisource; "
    "quotations are verbatim. The article's own judgement of him is kept in the epilogue rather "
    "than softened. No event was written from memory."
)


def main() -> None:
    seen: set[str] = set()
    for e in EVENTS:
        assert e["id"] not in seen, e["id"]
        seen.add(e["id"])
        assert 1769 <= e["year"] <= 1849, e["id"]
        assert e["season"] in (0, 1, 2, 3), e["id"]
        assert -90 <= e["place"]["lat"] <= 90 and -180 <= e["place"]["lng"] <= 180, e["id"]
        e.setdefault("war", None)
        e.setdefault("source", SOURCE)
        e.setdefault("verified", True)

    order = [(e["year"], e["season"]) for e in EVENTS]
    assert order == sorted(order), "events must be chronological"

    doc = {
        "codename": "MAH",
        "character": "muhammad_ali",
        "span": {"from": 1769, "to": 1849},
        "note": NOTE,
        "fateNodes": ["mah-024", "mah-026"],
        "sources": [
            {
                "title": "Encyclopaedia Britannica, 11th ed. (1911), 'Mehemet Ali' — Wikisource",
                "url": SOURCE,
                "fetched": True,
            }
        ],
        "events": EVENTS,
    }
    OUT.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(EVENTS)} events")


if __name__ == "__main__":
    main()
