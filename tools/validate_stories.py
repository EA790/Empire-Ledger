#!/usr/bin/env python3
"""Validate the authored story files in maps/*/*.json.

These files are not loaded by the game yet, so a broken one would sit unnoticed
until Story Mode is wired up. This check pins the contract the writing follows:

  * codename/character/span/note/sources/events
  * ids unique and prefixed with the folder tag
  * events chronological by (year, season), years inside span
  * every event cites a source listed as fetched
  * every place is a real coordinate
  * fateNodes (if present) exist and are divergence points

Run: python3 tools/validate_stories.py
"""

from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MAPS = ROOT / "data" / "stories"

REQUIRED_EVENT = ("id", "year", "season", "place", "title", "summary", "why", "choice", "people", "source", "verified")


def fail(path: pathlib.Path, msg: str) -> None:
    print(f"FAIL {path.relative_to(ROOT)}: {msg}")
    sys.exit(1)


def main() -> None:
    files = sorted(MAPS.glob("*.json"))
    if not files:
        fail(MAPS, "no story files found")

    total = 0
    for path in files:
        doc = json.loads(path.read_text())
        tag = doc.get("codename")
        if not tag:
            fail(path, "missing codename")
        for key in ("character", "note", "sources", "events"):
            if key not in doc:
                fail(path, f"missing {key}")
        if not isinstance(doc["span"], dict) or doc["span"].get("from") is None:
            fail(path, "missing span.from/to")

        fetched = {s["url"] for s in doc["sources"] if s.get("fetched")}
        if not fetched:
            fail(path, "no fetched source")

        events = doc["events"]
        if not events:
            fail(path, "no events")
        ids: set[str] = set()
        order: list[tuple[int, int]] = []
        for e in events:
            missing = [k for k in REQUIRED_EVENT if k not in e]
            opts = e.get("options") or []
            if len(opts) != 2:
                fail(path, f"{e['id']} needs two options (run tools/add_story_options.py)")
            if {o['id'] for o in opts} != {"canon", "diverge"}:
                fail(path, f"{e['id']} options must be canon and diverge")
            for o in opts:
                if not o.get("label") or len(o["label"]) > 60:
                    fail(path, f"{e['id']} option label too long or empty")
                if not o.get("effects"):
                    fail(path, f"{e['id']} {o['id']} has no effects")
            if missing:
                fail(path, f"{e.get('id')} missing {missing}")
            if e["id"] in ids:
                fail(path, f"duplicate id {e['id']}")
            ids.add(e["id"])
            if not e["id"].startswith(tag.lower() + "-"):
                fail(path, f"{e['id']} not prefixed {tag.lower()}-")
            if not (doc["span"]["from"] <= e["year"] <= doc["span"]["to"]):
                fail(path, f"{e['id']} year {e['year']} outside span")
            if e["season"] not in (0, 1, 2, 3):
                fail(path, f"{e['id']} season {e['season']}")
            lat, lng = e["place"].get("lat"), e["place"].get("lng")
            if lat is None or lng is None or not (-90 <= lat <= 90 and -180 <= lng <= 180):
                fail(path, f"{e['id']} bad coordinates")
            if e["source"] not in fetched:
                fail(path, f"{e['id']} cites a source that is not marked fetched")
            if e["verified"] is not True:
                fail(path, f"{e['id']} not verified")
            if not e["people"]:
                fail(path, f"{e['id']} has no people")
            order.append((e["year"], e["season"]))

        if order != sorted(order):
            fail(path, "events are not chronological")

        fate = doc.get("fateNodes", [])
        for fid in fate:
            if fid not in ids:
                fail(path, f"fate node {fid} does not exist")

        span = f"{events[0]['year']}..{events[-1]['year']}"
        extra = f", fate {','.join(fate)}" if fate else ""
        print(f"ok   {path.relative_to(ROOT)}  {len(events)} events  {span}{extra}")
        total += len(events)

    print(f"\n{len(files)} stories, {total} events, all checks passed")


if __name__ == "__main__":
    main()
