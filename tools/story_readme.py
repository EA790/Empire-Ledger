#!/usr/bin/env python3
"""Generate data/stories/README-<codename>.md from the story JSON.

The ending table is built from the same `requires` blocks the game enforces, so
the documentation cannot drift from the gates.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STORIES = ROOT / "data" / "stories"
NAMES = {"alexander": "Alexander III of Macedon", "napoleon": "Napoleon Bonaparte",
         "muhammad_ali": "Muhammad Ali of Egypt"}
LABEL = {"smart": "Smart", "looks": "Looks", "happiness": "Happiness",
         "sadness": "Sadness", "fitness": "Fitness"}


def gate(ending):
    req = ending.get("requires") or {}
    bits = [f"{LABEL[s['key']]} {s['min']}+" for s in req.get("stats", [])]
    if req.get("talent"):
        bits.append(f"Talent: {req['talent'].title()}")
    if req.get("traits"):
        bits.append("Traits: " + ", ".join(t.title() for t in req["traits"]))
    return " · ".join(bits) or "Ungated"


def build(path: Path) -> str:
    data = json.loads(path.read_text())
    ch = data["character"]
    events = {e["id"]: e for e in data["events"]}
    lines = [f"# {NAMES[ch]} — endings", "",
             f"{data['span']['from']} to {data['span']['to']}. "
             f"{len(data['events'])} chapters, "
             f"{len(data['endings']) + 1} endings (one canon close, "
             f"{len(data['endings'])} divergences).", "",
             "## How a divergence is gated", "",
             "Story Mode fixes the figure's talent and traits, so a talent gate "
             "would be free for every player. Story endings gate on the five "
             "stats instead, and the stats move with your choices. The gate is "
             "checked *before* the choice's own deltas, so the hint shown on the "
             "button is exactly the rule enforced by `choose()`.", "",
             "A locked branch is drawn grey with `LOCKED · NEEDS <stat>` and "
             "cannot be taken. Free Play is the mode where talent and traits "
             "gate an ending — for example **Philosopher King** needs the "
             "**Genius** talent plus the **Wise** trait.", "",
             "## Canon close", "",
             f"**{data['canonEnding']['title']}** — reached by answering every "
             "chapter on the canon path.", "",
             "> " + data["canonEnding"]["text"], "",
             "## Divergences", "",
             "| Ending | Type | Branches at | Requires |", "| --- | --- | --- | --- |"]
    for e in data["endings"]:
        ev = events.get(e["eventId"], {})
        lines.append(f"| {e['title']} | {e['type']} | {e['eventId']} "
                     f"({ev.get('year', '?')}) | {gate(e)} |")
    lines += ["", "## Gated branches reachable from the opening stats", ""]
    base = {"alexander": {"fitness": 92}, "napoleon": {"fitness": 70},
            "muhammad_ali": {"fitness": 74}}[ch]
    for e in data["endings"][:3]:
        req = (e.get("requires") or {}).get("stats") or []
        if req:
            k, m = req[0]["key"], req[0]["min"]
            lines.append(f"- **{e['title']}** — needs {LABEL[k]} {m}+ "
                         f"(opening {base.get(k, '—')}).")
    lines += ["", "Regenerate with `python3 tools/story_readme.py`; "
              "gates are written by `tools/assign_ending_requirements.py`.", ""]
    return "\n".join(lines)


for path in sorted(STORIES.glob("*.json")):
    if path.name.startswith("README"):
        continue
    data = json.loads(path.read_text())
    out = STORIES / f"README-{data['codename']}.md"
    out.write_text(build(path))
    print("wrote", out.relative_to(ROOT))
