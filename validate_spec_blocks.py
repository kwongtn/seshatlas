#!/usr/bin/env python3
"""Validate the fenced YAML/JSON blocks in SPEC.md.

Checks performed:
  1. every ```yaml block parses (multi-document allowed) and every ```json block parses;
  2. every JSON Schema in Appendix A (``$id`` under https://seshatlas.local/schemas/) is a
     valid Draft 2020-12 schema;
  3. every YAML document carrying a ``schema: seshatlas/<kind>/v1`` field validates against
     the matching Appendix A schema (deck, meanings, overlay, spread, prompts, method, entity,
     guide, guide-terms, guide-background);
  4. orientation-model fragments (§6.3) validate against the ``orientationModel`` definition;
  5. semantic checks the schemas cannot express: band tiling of [0, 360), ``upright`` present,
     unique card keys / position keys, prompt block id prefix == category, Lenormand inset
     uniqueness, I Ching trigram/hexagram consistency, and the Appendix C reading front matter
     against reading.v1.json.

Usage:  python3 validate_spec_blocks.py SPEC.md
Exit:   0 = clean, 1 = problems found, 3 = missing dependency.

Requires: pyyaml, jsonschema>=4.18, referencing.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter

try:
    import yaml
    from jsonschema import Draft202012Validator, FormatChecker
    from referencing import Registry, Resource
    from referencing.jsonschema import DRAFT202012
except ImportError as exc:  # pragma: no cover
    print(f"missing dependency: {exc}")
    sys.exit(3)

SCHEMA_BASE = "https://seshatlas.local/schemas/"
KIND_TO_SCHEMA = {
    "seshatlas/deck/v1": "deck.v1.json",
    "seshatlas/meanings/v1": "meanings.v1.json",
    "seshatlas/overlay/v1": "overlay.v1.json",
    "seshatlas/spread/v1": "spread.v1.json",
    "seshatlas/prompts/v1": "prompts.v1.json",
    "seshatlas/method/v1": "method.v1.json",
    "seshatlas/entity/v1": "entity.v1.json",
    "seshatlas/guide/v1": "guide.v1.json",
    "seshatlas/guide-terms/v1": "guideterms.v1.json",
    "seshatlas/guide-background/v1": "guidebackground.v1.json",
    "seshatlas/reading/v1": "reading.v1.json",
}

problems: list[str] = []


def problem(msg: str) -> None:
    problems.append(msg)
    print("PROBLEM:", msg)


# --------------------------------------------------------------------------- fences
def extract_blocks(text: str):
    """Yield (lang, start_line_1based, content) for every fenced block, fence-length aware."""
    lines = text.split("\n")
    fence_re = re.compile(r"^(`{3,})(\S*)\s*$")
    i = 0
    while i < len(lines):
        m = fence_re.match(lines[i])
        if not m:
            i += 1
            continue
        fence, lang = m.group(1), m.group(2)
        close_re = re.compile(r"^`{%d,}\s*$" % len(fence))
        j = i + 1
        while j < len(lines) and not close_re.match(lines[j]):
            j += 1
        yield lang, i + 2, "\n".join(lines[i + 1 : j])
        i = j + 1


# --------------------------------------------------------------------------- semantic checks
def check_orientation_model(model: dict, where: str) -> None:
    if model.get("type") != "banded":
        return
    bands = model.get("bands", [])
    keys = [b["key"] for b in bands]
    if "upright" not in keys:
        problem(f"{where}: banded model lacks an 'upright' band")
    if len(keys) != len(set(keys)):
        problem(f"{where}: duplicate band keys {keys}")
    # tiling: each band covers [from, to) with wrap-around; the union must be exactly [0,360)
    covered = [0.0] * 3600  # tenth-of-degree buckets
    for b in bands:
        f, t = float(b["from"]), float(b["to"])
        start = int(round(f * 10))
        end = int(round(t * 10))
        idx = start
        while idx != end:
            covered[idx % 3600] += 1
            idx = (idx + 1) % 3600
    if any(c != 1 for c in covered):
        gaps = sum(1 for c in covered if c == 0)
        overlaps = sum(1 for c in covered if c > 1)
        problem(f"{where}: bands do not tile [0,360) exactly (gap buckets={gaps}, overlap buckets={overlaps})")
    for b in bands:
        fb = b.get("fallback")
        if fb and fb not in keys:
            problem(f"{where}: band {b['key']} fallback '{fb}' is not a band key")


def check_deck(doc: dict, where: str) -> None:
    cards = doc.get("cards", [])
    keys = [c["key"] for c in cards]
    dup = [k for k, n in Counter(keys).items() if n > 1]
    if dup:
        problem(f"{where}: duplicate card keys {dup}")
    check_orientation_model(doc.get("orientation_model", {}), where)
    for c in cards:
        if "orientation_model" in c:
            check_orientation_model(c["orientation_model"], f"{where} card {c['key']}")
    if doc.get("id") == "petit-lenormand-36":
        insets = [c.get("correspondences", {}).get("inset") for c in cards]
        if len(cards) != 36:
            problem(f"{where}: Lenormand deck has {len(cards)} cards, expected 36")
        if len(set(insets)) != len(insets) or None in insets:
            problem(f"{where}: Lenormand insets are not unique/complete: {Counter(insets).most_common(3)}")
        numbers = sorted(c.get("number") for c in cards)
        if numbers != list(range(1, 37)):
            problem(f"{where}: Lenormand numbers are not 1..36")
    if doc.get("id") == "elder-futhark":
        non_rev = {c["key"] for c in cards if c.get("reversible") is False and c["key"] != "blank"}
        expected = {"gebo", "hagalaz", "nauthiz", "isa", "jera", "eihwaz", "sowilo", "ingwaz", "dagaz"}
        if non_rev != expected:
            problem(f"{where}: non-reversible runes {sorted(non_rev)} != expected {sorted(expected)}")


def check_spread(doc: dict, where: str) -> None:
    keys = [p["key"] for p in doc.get("positions", [])]
    dup = [k for k, n in Counter(keys).items() if n > 1]
    if dup:
        problem(f"{where}: duplicate position keys {dup}")
    orders = [p["order"] for p in doc.get("positions", [])]
    if len(orders) != len(set(orders)):
        problem(f"{where}: duplicate position orders {orders}")
    layout = doc.get("layout", {})
    if layout.get("type") == "grid" and not (layout.get("cols") and layout.get("rows")):
        problem(f"{where}: grid layout needs cols and rows")
    if layout.get("type") == "free":
        for p in doc.get("positions", []):
            if "x" not in p or "y" not in p:
                problem(f"{where}: free layout position {p['key']} lacks x/y")
    mn, mx = doc.get("min_cards"), doc.get("max_cards")
    if mn and mx and mn > mx:
        problem(f"{where}: min_cards > max_cards")


def check_prompts(doc: dict, where: str) -> None:
    for b in doc.get("blocks", []):
        if b["id"].split(".", 1)[0] != b["category"]:
            problem(f"{where}: block {b['id']} prefix != category {b['category']}")


def check_iching(trigrams: list[dict] | None, hexagrams: list[dict] | None, where: str) -> None:
    if trigrams:
        patterns = [tuple(t["lines"]) for t in trigrams]
        if len(set(patterns)) != 8 or len(patterns) != 8:
            problem(f"{where}: trigram line patterns are not the 8 distinct patterns")
        tri = {t["key"]: tuple(t["lines"]) for t in trigrams}
        check_iching.tri = tri  # remember for hexagram check
    if hexagrams:
        tri = getattr(check_iching, "tri", None)
        fixtures = {1: [1, 1, 1, 1, 1, 1], 2: [0, 0, 0, 0, 0, 0], 44: [0, 1, 1, 1, 1, 1]}
        for h in hexagrams:
            n = h["number"]
            if n in fixtures and h["lines"] != fixtures[n]:
                problem(f"{where}: hexagram {n} lines {h['lines']} != fixture {fixtures[n]}")
            if tri:
                lower, upper = h["trigrams"]["lower"], h["trigrams"]["upper"]
                expect = list(tri[lower]) + list(tri[upper])
                if expect != h["lines"]:
                    problem(f"{where}: hexagram {n} lines {h['lines']} inconsistent with trigrams {lower}+{upper} {expect}")


# --------------------------------------------------------------------------- main
def main(path: str) -> int:
    text = open(path, encoding="utf-8").read()
    if "<!-- CONTINUE -->" in text:
        problem("leftover CONTINUE marker")

    blocks = list(extract_blocks(text))
    counts = Counter(lang for lang, _, _ in blocks)

    # 1. parse everything; collect schemas and yaml docs
    schemas: dict[str, dict] = {}
    yaml_docs: list[tuple[int, dict]] = []
    for lang, line_no, content in blocks:
        try:
            if lang == "yaml":
                for d in yaml.safe_load_all(content):
                    if d is None:
                        continue
                    if not isinstance(d, dict):
                        problem(f"yaml block at line {line_no}: top-level is not a mapping")
                        continue
                    yaml_docs.append((line_no, d))
            elif lang == "json":
                obj = json.loads(content)
                sid = obj.get("$id", "") if isinstance(obj, dict) else ""
                if isinstance(sid, str) and sid.startswith(SCHEMA_BASE):
                    schemas[sid[len(SCHEMA_BASE):]] = obj
        except Exception as exc:  # noqa: BLE001
            problem(f"{lang} block at line {line_no} does not parse: {exc}")

    # 2. schemas are valid Draft 2020-12
    registry = Registry()
    for name, schema in schemas.items():
        try:
            Draft202012Validator.check_schema(schema)
        except Exception as exc:  # noqa: BLE001
            problem(f"schema {name} is not a valid Draft 2020-12 schema: {exc}")
        registry = registry.with_resource(SCHEMA_BASE + name, Resource.from_contents(schema, default_specification=DRAFT202012))
    missing = [s for s in set(KIND_TO_SCHEMA.values()) | {"common.v1.json", "trailer.v1.json"} if s not in schemas]
    if missing:
        problem(f"schemas missing from Appendix A: {missing}")

    def validate(instance, schema_name: str, where: str) -> None:
        if schema_name not in schemas:
            return
        v = Draft202012Validator(schemas[schema_name], registry=registry, format_checker=FormatChecker())
        errs = sorted(v.iter_errors(instance), key=lambda e: list(e.path))
        for e in errs:
            loc = "/".join(str(p) for p in e.path) or "<root>"
            problem(f"{where} vs {schema_name} at {loc}: {e.message[:200]}")

    # 3./5. typed yaml documents
    kinds = Counter()
    trigrams = hexagrams = None
    for line_no, d in yaml_docs:
        kind = d.get("schema")
        where = f"yaml doc at line {line_no}"
        if kind in KIND_TO_SCHEMA:
            kinds[kind] += 1
            validate(d, KIND_TO_SCHEMA[kind], f"{where} ({kind})")
            if kind == "seshatlas/deck/v1":
                check_deck(d, where)
            elif kind == "seshatlas/spread/v1":
                check_spread(d, where)
            elif kind == "seshatlas/prompts/v1":
                check_prompts(d, where)
        elif kind == "seshatlas/method-data/v1":
            kinds[kind] += 1
            if "trigrams" in d:
                trigrams = d["trigrams"]
            if "hexagrams" in d:
                hexagrams = d["hexagrams"]
        elif set(d.keys()) == {"orientation_model"}:
            kinds["orientation_model fragment"] += 1
            validate(d["orientation_model"], "common.v1.json", "")  # no-op: common has no root type
            frag_schema = {"$ref": SCHEMA_BASE + "common.v1.json#/$defs/orientationModel"}
            v = Draft202012Validator(frag_schema, registry=registry)
            for e in v.iter_errors(d["orientation_model"]):
                problem(f"{where} orientation_model fragment: {e.message[:200]}")
            check_orientation_model(d["orientation_model"], where)
    check_iching(trigrams, hexagrams, "I Ching data")

    # 5b. Appendix C front matter (inside a ````markdown block) against reading.v1.json
    m = re.search(r"## Appendix C.*?````markdown\n---\n(.*?)\n---\n", text, re.S)
    if not m:
        problem("Appendix C reading front matter not found")
    else:
        try:
            fm = yaml.safe_load(m.group(1))
            validate(fm, "reading.v1.json", "Appendix C front matter")
            kinds["seshatlas/reading/v1 (Appendix C)"] += 1
        except Exception as exc:  # noqa: BLE001
            problem(f"Appendix C front matter does not parse: {exc}")

    # 5c. trailer example in Appendix C against trailer.v1.json
    for lang, line_no, content in blocks:
        if lang == "json" and '"seshatlas_trailer"' in content:
            try:
                obj = json.loads(content)
                if obj.get("summary"):  # the filled-in example, not the empty template
                    validate(obj, "trailer.v1.json", f"trailer example at line {line_no}")
            except Exception:  # noqa: BLE001
                pass

    print("fenced blocks by language:", dict(counts))
    print("typed documents validated:", dict(kinds))
    print("schemas found:", sorted(schemas))
    print("problems:", len(problems))
    return 1 if problems else 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
