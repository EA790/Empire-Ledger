#!/usr/bin/env python3
"""Add playable choice options to the authored campaigns.

The story files hold a historian's `choice` line for each event, written as a
dilemma: "Charge the river line at once or wait for the Persians to disperse?"
This turns that sentence into two buttons, so the wording on screen is the
authored prose rather than a generic "option A / option B".

Effects are game mechanics, not history. The canon path pays Influence; the
divergence path trades Influence for Coin and records a timeline flag, which is
the cost the design notes require for a divergence. Fate nodes are worth more
both ways.

Run after any story edit, then tools/validate_stories.py:
    python3 tools/add_story_options.py
"""

from __future__ import annotations

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
STORIES = ROOT / "data" / "stories"


def label(text: str) -> str:
    t = text.strip().rstrip("?.!,;: ")
    t = t[:1].upper() + t[1:]
    if len(t) > 58:
        t = t[:55].rsplit(" ", 1)[0] + "…"
    return t


def main() -> None:
    for path in sorted(STORIES.glob("*.json")):
        doc = json.loads(path.read_text())
        character = doc["character"]
        fate = set(doc.get("fateNodes", []))
        for e in doc["events"]:
            parts = re.split(r"\s+or\s+", e["choice"], maxsplit=1)
            if len(parts) != 2:
                raise SystemExit(f"{e['id']}: choice has no 'or' to split")
            canon, diverge = label(parts[0]), label(parts[1])
            is_fate = e["id"] in fate

            canon_effects = [{"resource": "influence", "amount": 6 if is_fate else 3}]
            if is_fate:
                canon_effects.append({"flag": f"timeline:{character}-canon"})

            diverge_effects = [
                {"resource": "coin", "amount": 8 if is_fate else 5},
                {"resource": "influence", "amount": -3 if is_fate else -2},
                {"flag": f"timeline:{character}-diverged", "cost": "prestige"},
            ]

            e["options"] = [
                {
                    "id": "canon",
                    "label": canon,
                    "outcome": "The record holds." if not is_fate else "The record holds — narrowly.",
                    "effects": canon_effects,
                },
                {
                    "id": "diverge",
                    "label": diverge,
                    "outcome": "History forks here." if not is_fate else "The fate node turns.",
                    "effects": diverge_effects,
                },
            ]

        doc["mechanics"] = (
            "Choices pay Influence for the canon path; diverging trades Influence for Coin and "
            "sets a timeline flag. Effects are game mechanics, not historical claims."
        )
        path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
        print(f"{path.name}: {len(doc['events'])} events, {len(fate)} fate nodes")


if __name__ == "__main__":
    main()
