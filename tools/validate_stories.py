#!/usr/bin/env python3
"""Validate the authored story files in data/stories/*.json.

This is the authoring-time counterpart to src/data/storySchema.ts. It pins the
contract the writing follows:

  * codename/character/span/note/sources/events
  * ids unique and prefixed with the story tag
  * events chronological by (year, season), years inside span
  * every event cites a source listed as fetched
  * every place is a real coordinate
  * fateNodes exist and are divergence points
  * two options per event, each with effects and all five stat deltas
  * endings unique, typed, and pointing at a real event
  * every attached ending exists exactly once

Run: python3 tools/validate_stories.py
"""

from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
STORIES = ROOT / "data" / "stories"

REQUIRED_EVENT = (
    "id",
    "year",
    "season",
    "place",
    "title",
    "summary",
    "why",
    "choice",
    "people",
    "source",
    "verified",
)
ENDING_TYPES = {"canon", "battle", "assassination", "old-age", "alt-history"}
STAT_KEYS = {"smart", "looks", "happiness", "sadness", "fitness"}


def fail(path: pathlib.Path, msg: str) -> None:
    print(f"FAIL {path.relative_to(ROOT)}: {msg}")
    sys.exit(1)


def main() -> None:
    files = sorted(STORIES.glob("*.json"))
    if not files:
        fail(STORIES, "no story files found")

    total = 0
    total_endings = 0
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
            if missing:
                fail(path, f"{e.get('id')} missing {missing}")
            if e["id"] in ids:
                fail(path, f"duplicate id {e['id']}")
            ids.add(e["id"])
            if not e["id"].startswith(tag.lower() + "-"):
                fail(path, f"{e['id']} not prefixed {tag.lower()}-")
            if e["id"] in doc.get("fateNodes", []) and "war" not in e:
                fail(path, f"fate node {e['id']} missing war field")

            opts = e.get("options") or []
            if len(opts) != 2:
                fail(path, f"{e['id']} needs two options (run tools/add_story_options.py)")
            if {o["id"] for o in opts} != {"canon", "diverge"}:
                fail(path, f"{e['id']} options must be canon and diverge")
            for o in opts:
                if not o.get("label") or len(o["label"]) > 60:
                    fail(path, f"{e['id']} option label too long or empty")
                if not o.get("effects"):
                    fail(path, f"{e['id']} {o['id']} has no effects")
                if set(o.get("stats") or {}) != STAT_KEYS:
                    fail(path, f"{e['id']} {o['id']} needs all five stat deltas")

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

        canon = doc.get("canonEnding")
        if not canon:
            fail(path, "missing canonEnding")
        endings = doc.get("endings", [])
        if len(endings) < 10:
            fail(path, f"only {len(endings)} alternate endings")
        all_endings = endings + [canon]
        ending_ids = [en["id"] for en in all_endings]
        if len(set(ending_ids)) != len(ending_ids):
            fail(path, "ending ids are not unique")
        for en in all_endings:
            if en["type"] not in ENDING_TYPES:
                fail(path, f"{en['id']} has unknown ending type {en['type']}")
            if en.get("eventId") not in ids:
                fail(path, f"{en['id']} points at missing event {en.get('eventId')}")
            if not en.get("title") or not en.get("text"):
                fail(path, f"{en['id']} missing title or text")

        attached = [
            o["ending"]
            for e in events
            for o in e.get("options", [])
            if o.get("ending")
        ]
        if len(attached) != len(set(attached)):
            fail(path, "an ending is attached to more than one option")
        for ref in attached:
            if ref not in ending_ids:
                fail(path, f"option points at missing ending {ref}")

        total_endings += len(all_endings)
        span = f"{events[0]['year']}..{events[-1]['year']}"
        extra = f", fate {','.join(fate)}" if fate else ""
        print(
            f"ok   {path.relative_to(ROOT)}  {len(events)} events  {span}"
            f"  {len(all_endings)} endings{extra}"
        )
        total += len(events)

    print(f"\n{len(files)} stories, {total} events, {total_endings} endings, all checks passed")


if __name__ == "__main__":
    main()
