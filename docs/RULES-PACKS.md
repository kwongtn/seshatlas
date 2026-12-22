# Rule packs: a guide for pack authors

A rule pack is a method pack with `adapter: rules` and `input_kind: none`. It holds your own rules that flag a reading: "if these things meet,
show this label". The pack is data, not code: no expression, script or calculation, and a key the loader does not know is refused.

A **label is a name you wrote, never a meaning**. The app does not say what a match means. A match is worked out in your browser when you
open a reading, and is never stored, exported, copied, bundled, mirrored or returned over MCP. The pack itself is a pack like any other.
The built-in set ships no rules. Decisions: [ADR-0162](adr/0162-rule-packs.md).

## The folder

```
my-rules/
  method.yaml
  rules.yaml
```

```yaml
# method.yaml
schema: seshatlas/method/v1
id: my-rules
version: 1.0.0
name: { en: "My rules" }
license: { spdx: "CC0-1.0" }
publisher: "Me"
adapter: rules
input_kind: none
data:
  - ./rules.yaml
```

Use **one** data file. Every rule goes in its `rules` list:

```yaml
# rules.yaml
schema: seshatlas/method-data/v1
method: rules
rules:
  - id: example-a
    label: { en: "Example rule A", zh-CN: "示例规则甲" }
    when:
      all:
        - reading: { method: iching, tags: [career] }
        - iching: { nuclear: 64, changing: 3 }
        - prediction: { status: open }
  - id: example-b
    label: { en: "Example rule B" }
    when:
      any:
        - reading: { tags_any: [home, travel] }
        - prediction: { status: [open, partly], contains: "next month" }
  - id: example-c
    label: { en: "Example rule C" }
    when:
      all:
        - reading: { method: iching }
        - not:
            iching: { trigram: kan }
  - id: example-d
    label: { en: "Example rule D" }
    when:
      iching: { regroup: 28, changing_count: 1 }
```

## Conditions

`when` holds one condition. A condition is a table with **exactly one** of these keys:

| Key | Takes | Holds when |
|---|---|---|
| `all` | a list of conditions | every one holds |
| `any` | a list of conditions | at least one holds |
| `not` | one condition | it does not hold |
| `reading` | a term | the term matches |
| `iching` | a term | the term matches |
| `prediction` | a term | the term matches |

A term is a table with at least one key. **All the keys of one term must hold.**

`not` is plain negation, so it is **true when the inner condition is false for any reason**, including when there is nothing to look at. A
`not` over an `iching` term is true for a reading with no I Ching cast. To say "an I Ching reading without the trigram 坎", add
`reading: { method: iching }` as in Example rule C. The same applies to `not` over `regroup` while the half is not named (below), and over
`prediction` for a reading with no prediction.

### `reading`

| Key | Takes | Matches when |
|---|---|---|
| `method` | text, 1 to 64 characters | the reading's method id is exactly this (`iching`, `tarot` ...) |
| `tags` | a list of tag names | the reading has **all** of them |
| `tags_any` | a list of tag names | the reading has **at least one** |
| `question_category` | a text or a list, each 1 to 200 characters | the reading's category is exactly one of them |

Tags are compared folded as the app folds them (NFC, trimmed, lower case). A tag name is 1 to 64 characters with no comma, `#` or control
character. A category is compared exactly, capitals included. A reading with no category matches no `question_category`.

### `iching`

A reading with no I Ching cast matches no `iching` term.

| Key | Takes | Matches when |
|---|---|---|
| `primary` | 1 to 64, or a list | the primary hexagram (本卦) is one of them |
| `relating` | 1 to 64, or a list | at least one line changes and the relating hexagram (之卦) is one of them |
| `nuclear` | 1 to 64, or a list | the nuclear hexagram (互卦) **of the primary** is one of them |
| `hexagram` | 1 to 64, or a list | any of the primary, nuclear or (if a line changes) relating hexagram is one of them |
| `trigram` | a trigram key, or a list | any upper or lower trigram of the primary, nuclear or (if a line changes) relating hexagram is one of them |
| `regroup` | 1 to 64, or a list | any of the six regrouped hexagrams is one of them (below) |
| `changing` | 1 to 6, or a list | **every** listed line is changing; other lines may change too |
| `changing_count` | 0 to 6 | exactly that many lines change |

- Numbers are **King Wen**, whatever order you display or type ([ADR-0161](adr/0161-iching-settings.md)).
- Lines are numbered **1 to 6 from the bottom**, even if you enter them from the top.
- Trigram keys: `qian dui li zhen xun kan gen kun`.
- `changing: 3` means line 3 moves; with `changing_count: 1` it means only line 3 moves; `changing_count: 0` means nothing moves.
- A cast saved under "no line changes" has no changing line, so `changing` never matches it.

### `prediction`

Only predictions of **accepted** interpretations count. A reading has no prediction to match if it has none.

| Key | Takes | Matches when |
|---|---|---|
| `status` | one, or a list, of `open confirmed partly missed unclear withdrawn` | the prediction has one of these statuses |
| `contains` | text, 1 to 100 characters | the prediction's text holds it, ignoring case |

**One prediction** must satisfy every key of a term. Two `prediction` terms under `all` may be satisfied by two different predictions.
Without `status`, every status counts, withdrawn included.

## Regrouping (半相重组)

For a cast with a changing line, the reading page shows six further hexagrams made from the half of the lines that holds the changes: lines 1 to 3
(lower) or 4 to 6 (upper). Three trigrams are taken from that same half: T1 of the primary hexagram, T2 of its nuclear hexagram, T3 of the
relating hexagram. They are paired 12, 21, 13, 31, 23, 32, the first of a pair being the upper trigram. The six are given by number and name.

- No changing line: no block, and `regroup` never matches.
- Changing lines in **both** halves: the app picks neither. You name the half on the reading page; the choice is not stored. Until then the block
  shows that choice and no hexagrams, and `regroup` does not match.
- With changing lines in one half only, the half is that one.
- The page may number the six in the order you chose in Settings (Fu Xi, Mawangdui). In a rule always write the King Wen number.

## Worked cases

Cast `[7,8,9,8,7,7]`, bottom line first: primary 37, changing line 3, relating 42, nuclear 64. Example rule A matches it when the reading is
tagged `career` and has an open prediction.

Cast `[7,7,8,7,7,6]`: primary 58, changing line 6, relating 10, nuclear 37. The half is the upper one and the six are **28, 61, 43, 10, 9, 44**
(pairs 12, 21, 13, 31, 23, 32). Example rule D matches it.

## Limits and checks

Any fault refuses the whole pack. Messages are `<pointer>: <message>`, for example `/rules/0/when/iching/primary: a hexagram is a whole number from
1 to 64.`, with the file name (the first three checks below give the sentence alone). At most 100 problems are reported.

| Check | Message |
|---|---|
| `input_kind` is not `none` | ``A rules pack has `input_kind: none`.`` |
| no data file has `method: rules` or a `rules` key | ``A rules pack needs a data file with `method: rules`.`` |
| `rules: []` | `A rules file needs at least one rule.` |
| a key the loader does not know, in the file, a rule, a condition or a term | ``unknown key `x`.`` |
| `schema` | `must be seshatlas/method-data/v1.` |
| `method` is not `rules` (a file with a `rules` key) | `must be rules.` |
| `rules` is not a list | `must be a list of rules.` |
| more than 200 rules in the pack (all data files together) | `a pack holds at most 200 rules.` |
| a rule is not a table | `a rule is a table with id, label and when.` |
| `id`: 1 to 63 of `a-z`, `0-9`, `-`, not starting with `-` | `an id is 1 to 63 of a-z, 0-9 and -, not starting with -.` |
| repeated `id` in a file | ``the id `x` is repeated.`` |
| `label`: 1 to 8 locales (`en`, `zh-CN` ...), each 1 to 120 characters | `a label is 1 to 8 locales, each with 1 to 120 characters.` |
| a condition is not a table | `a condition is a table with one operator or term.` |
| not exactly one operator or term | `a condition has exactly one of all, any, not, reading, iching, prediction.` |
| `all` or `any` is not a list | `must be a list of conditions.` |
| a term is not a table, or is empty | `a term is a table with at least one key.` |
| more than 4 levels, the term counted as one (at most three `all`/`any`/`not` above it) | `the condition is deeper than 4 levels.` |
| an empty list | `the list is empty.` |
| a list of more than 64 entries | `the list is longer than 64.` |
| `tags` or `tags_any` is not a list | `must be a list.` |
| a bad tag name | `not a tag name (1 to 64 characters, no comma or #).` |
| bad `method` | `must be a method id.` |
| bad `question_category` | `must be 1 to 200 characters of text.` |
| a hexagram outside 1 to 64 | `a hexagram is a whole number from 1 to 64.` |
| a bad trigram | `a trigram is one of qian dui li zhen xun kan gen kun.` |
| a line position outside 1 to 6 | `a line position is a whole number from 1 to 6.` |
| `changing_count` outside 0 to 6 | `must be a whole number from 0 to 6.` |
| bad `status` | `a status is one of open confirmed partly missed unclear withdrawn.` |
| bad `contains` | `must be 1 to 100 characters of text.` |

## Check and import

Check a folder or zip (give an absolute path: the command runs inside `packages/cli`):

```sh
corepack pnpm --filter @seshatlas/cli seshatctl pack validate /absolute/path/to/my-rules
```

To import, zip the files (at the top of the zip) and use **Settings, Packs**, "Check and install":

```sh
cd my-rules && zip -r ../my-rules.zip .
```

Importing needs an administrator and is for the whole instance: **every account sees your labels**, so do not put anything private in them. The newest
version of each pack id runs, so publish a change under a higher `version`. There is nothing to choose and no active pack.

## Known limits

- **No way to remove or switch off an imported pack** in the app today. A newer version replaces what runs.
- Badges show on the reading page only: no `rule:` filter, no statistics over matches, no badges in lists, no per-person on/off.
- Only I Ching has its own term; other methods match through `reading` and `prediction`.
- A method, tag or category name that does not exist is not flagged; the rule just never matches.
- Ids are checked for repeats per data file only. With several files, a repeated id passes the check and then the pack matches nothing in
  the browser: use one data file.
- A rule cannot ask about the nuclear hexagram of the relating hexagram, or which role a `hexagram` or `trigram` match came from.
