# RP ideas: rule packs, a person's own patterns that flag their records (ideation)

Status: **slice 1 built 2026-12-22: see [ADR-0162](../adr/0162-rule-packs.md) and [RULES-PACKS.md](../RULES-PACKS.md), which win where this note differs.** Written 2026-12-22 in chat for the owner. The working name `RP`
(rule packs) is mine; the owner names it. Facts about the repository come from reading `packages/core/src/domain/filter.ts`, `domain/prediction.ts`,
`methods/iching.ts` and SPEC sections 5.14, 6.6, 8.5 and 12.7 on 2026-12-22.

> **Owner requests (2026-12-22, verbatim).**
> 1. "Does this system have a plugin system for pattern recognition (e.g. if question has tags A and prediction has this, flag it) Or if A & B exist C is true?"
> 2. "Looks good -- let's expand the format. It should also support the 'changing' bit. Hence `iching` should have {nuclear: <number>, changing: <position>} to trigger a pattern"

## 1. At a glance

| Item | State |
|---|---|
| Today | No rule or pattern plugin. Saved filters (SPEC 8.5) are queries run by hand; statistics (5.14) are a fixed list; code plugins are "not now" ([chart-plugins.md](chart-plugins.md), T4) |
| Proposal | A **`rules` pack kind**: YAML, declarative, no code and no expressions, written by the person or imported. The built-in set ships **no rules** (it would have to say what a pattern means) |
| A match is | A fact: "rule X matched this reading". Computed on read, never stored (P3), never worded as a meaning (P2), never written to the record (P10) |
| "A and B then C" | The rule's `label` is C. One level: a rule cannot read another rule's label |
| Needs | A SPEC round the owner authorises (section 7). Nothing in this note edits SPEC |

## 2. The format (a sketch)

```yaml
schema: seshatlas/method-data/v1
method: rules
rules:
  - id: career-nuclear-64-line-3
    label: { en: "Career, nuclear 未济, line 3 moving", zh-CN: "事业，互卦未济，三爻动" }
    when:
      all:
        - reading:    { method: iching, tags: [career] }
        - iching:     { nuclear: 64, changing: 3 }
        - prediction: { status: open }
```

- `when` is one condition. A condition is `all: [...]`, `any: [...]`, `not: <condition>`, or a **term**.
- A term is one record kind (`reading`, `iching`, `prediction`) with keys. **Keys inside a term are ANDed.** A key that is a list means "any of" or "all of", as the
  tables below say. A key that is not in the closed list is refused when the pack loads (never ignored).
- `label` is a short name the rule's author wrote, in the usual locale map. It is a name, not a meaning.

## 3. The `iching` term

| Key | Takes | Matches when |
|---|---|---|
| `primary` | 1 to 64, or a list | the primary hexagram (本卦) is that number, or any number of the list |
| `relating` | 1 to 64, or a list | **at least one line changes**, and the relating hexagram (之卦) is that number or any of the list |
| `nuclear` | 1 to 64, or a list | the nuclear hexagram (互卦) **of the primary hexagram** is that number or any of the list |
| `hexagram` | 1 to 64, or a list | **any role:** the primary, the nuclear or the relating hexagram is that number or any of the list (the relating counts only when a line changes) |
| `trigram` | a trigram key, or a list | **any role:** the upper or the lower trigram of the primary, the nuclear or the relating hexagram is that trigram or any of the list (the relating counts only when a line changes) |
| `changing` | 1 to 6, or a list | **every** listed line is a changing line; other lines may change too |
| `changing_count` | 0 to 6 | exactly that many lines change |

Meanings fixed here, so a shared rule means the same cast to everyone:

- **Numbers are King Wen**, whatever order the person displays or types (ADR-0161 keeps search and the tables in King Wen order; this does the same).
- **Positions count from the bottom, 1 to 6**, as `IChingFacts.changing` does. The setting "start from the top" changes how lines are entered, not what is stored.
- **`nuclear` is the nuclear hexagram of the primary hexagram** (lines 2 to 4 below, 3 to 5 above), the same one the reading page shows. With line 3 changing, the
  nuclear hexagram of the *relating* hexagram is a different one, and a rule cannot ask for it in this design.
- **`relating` needs a changing line.** The adapter returns the primary itself as the relating hexagram when nothing changes; a rule must not read that as a match.
- **`hexagram` and `trigram` ask about any role.** `hexagram: 64` is the same as an `any` of `primary: 64`, `nuclear: 64` and `relating: 64`; `trigram: kan` says that
  one of the six trigrams of the three hexagrams is 坎. They do not say which role matched; a rule that must know uses `primary`, `relating` or `nuclear`. A trigram is
  named by the I Ching pack's own key (`qian dui li zhen xun kan gen kun`), not by a character, so a rule reads the same in every language and in either script. A
  `trigram` is the same as listing every hexagram that has that trigram, and it cannot miss one or keep one that should have gone.
- **Exact and "none" come from `changing_count`:** `changing: 3` is "line 3 moves"; `changing: 3` with `changing_count: 1` is "only line 3 moves"; `changing_count: 0`
  is "nothing moves".
- A cast saved with "no line changes" (ADR-0161) holds no 6 or 9, so `changing` never matches and `changing_count: 0` always does.

**Worked case** (checked against the numbering code, 2026-12-22). The cast `[7,8,9,8,7,7]`, bottom line first, gives primary 37 家人, changing line 3,
relating 42 益 and nuclear 64 未济. So the rule above matches it when the reading is tagged `career` and has an open prediction. Negative cases, each of which must
be a test: `[7,8,7,8,7,7]` has primary 37, nuclear 64 and no changing line (no match); `[7,8,9,8,9,7]` has nuclear 64 and lines 3 and 5 changing (matches `changing: 3`, does not
match `changing: 3` with `changing_count: 1`). For the first cast, `hexagram: 64` matches (through the nuclear hexagram) and `trigram: kan` matches too: the primary 37 (巽 over 离)
and the relating 42 (巽 over 震) have no 坎, but the nuclear 64 has it as its lower trigram.

## 4. The other terms

| Term | Keys | Notes |
|---|---|---|
| `reading` | `method`; `tags` (**all** listed must be present); `tags_any` (**at least one** listed tag is present); `question_category` (a name, or a list of names: any of) | The same names as `ReadingFilter`, so a rule and a saved filter say one thing the same way. `tags` and `tags_any` may both be given (ANDed). A reading has one category, so a list there can only mean "any of". Tag names are folded as the app folds them (`TagName`: NFC, trimmed, lower case); a category is compared exactly, as the filter does |
| `prediction` | `status` (`open`, `confirmed`, `partly`, `missed`, `unclear`, `withdrawn`), `contains` (a case-folded piece of the prediction's text) | A prediction has no tags of its own: it is reached through its reading. A prediction counts only when its interpretation is accepted (P10). A reading matches when **any** of its predictions does |

Other methods (cards, orientation, hexagram texts) would follow the same shape. They are not designed here.

## 5. What a match is, and where it shows

- **Computed on read** by one pure function in core (`matchRules(rules, reading)`), so editing a rule relabels every reading at once and nothing stale is stored.
- **Shown** as a row of "matched: <label>" badges on the reading page, and as a new `rule: <id>` key of `ReadingFilter`. The key makes the matches of a rule
  usable by saved filters and by the statistics, without a new view. It is my proposal; the owner chooses.
- **All enabled rule packs run.** This differs from the "one active pack per adapter" rule (SPEC 6.6), because rules add up and do not replace each other.
- **No notifications in this design.** Open loops and the ICS feed stay date-driven.
- **Cost:** evaluated per request over the readings in the filter, as the statistics are. Fine at diary scale; an index is the later step if it ever is not.

## 6. Checks the loader makes

An unknown key; a hexagram number outside 1 to 64; a trigram key that is not one of the eight; a position outside 1 to 6; `changing_count` outside 0 to 6; an empty list
(`tags_any`, `hexagram`, `trigram` or any other); a tag name that is not a valid tag after folding; a repeated rule id; an `all` or `any` that is empty;
a `not` that holds more than one condition; a tree deeper than a small limit (4); more than 200 rules in a pack. A refusal is `PACK_INVALID`, like any other pack.

## 7. What this needs from the owner

SPEC and `schemas/` are the owner's (AGENT-RULES), so none of this is authorised yet. The round would be:

1. **Section 6.6 and Appendix A:** the adapter `rules` (input kind none, no calculation of its own) and the JSON Schema of its data file.
2. **Section 5.14 and 8.5:** the `rule` key of the reading filter, and one sentence that statistics may be taken over the matches of a rule.
3. **Section 10.5:** whether a match goes into a bundle or over MCP. A label is the person's own word, but it can still be a name or a topic. My default: **not** in
   bundles or MCP until the owner says so, with a bundle toggle as the later step.
4. **Section 6.6:** that all enabled `rules` packs run (above).

Questions only the owner can answer: the name (`rules`, `patterns`, `watch`); whether `prediction.contains` is wanted in the first cut (it is the part of the original
example that matches free text); and whether a match may ever raise a check-in. My default for the last one is no.

## 8. Not in this design

Code plugins (T4 stays "not now"); rules that read other rules; a rule on the nuclear hexagram of the relating hexagram; restricting `hexagram` or `trigram` to one role, or to the half that holds the changing line;
number-order choices inside a rule; notifications; a built-in rule set; any wording of what a match means.
