"""Apply the rounds of docs/handoffs/mm-spec-proposal.md to COPIES of SPEC.md and README.md.

usage: python3 -I docs/handoffs/mm-apply-rounds.py R-3a      (applies R-0, then every later round up to and including the named one)
The edit text is parsed out of the proposal file itself, so what is applied is exactly what the owner reads.
The real SPEC.md, README.md and schemas/ are only read.
"""
import difflib
import os
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path('/Users/kwongtn/seshatlas')
PROP = ROOT / 'docs/handoffs/mm-spec-proposal.md'
# Scratch directory for the copies (env MM_ROUNDS_WORK) and a Python with the packages that `validate_spec_blocks.py` needs
# (env MM_ROUNDS_PYTHON; a venv with `pyyaml` and `jsonschema` was used on 2026-11-24).
WORK = pathlib.Path(os.environ.get('MM_ROUNDS_WORK', '/tmp/mm-rounds'))
VPY = pathlib.Path(os.environ.get('MM_ROUNDS_PYTHON', sys.executable))
ORDER = ['R-0', 'R-3a', 'R-3a2', 'R-3a3', 'R-3a4', 'R-3b', 'R-3b2', 'R-4a', 'R-4b', 'R-4a2', 'R-4b2', 'R-6', 'R-5a', 'R-5b', 'R-5d', 'R-7', 'R-3c', 'R-5c', 'R-CD1', 'R-CD2', 'R-5a2', 'R-3b3', 'R-5c2', 'R-7.2', 'R-3a5']
# Rounds already applied to the real SPEC.md and README.md (env MM_ROUNDS_APPLIED, comma separated): skipped, not applied twice.
# Every round up to R-4b (fixed stars E3b and E4b included, 2026-11-26) is applied to the real SPEC.md.
# R-6, R-5a, R-4a2, R-4b2, R-7 and R-3c are applied too (2026-11-26; R-7 and R-3c with `schemas:sync`), and so are R-5b, R-5d and R-5c (2026-11-26).
# R-3a4 (the Dreamspell count, 12.9 and 12.8) is applied (2026-11-29). An edit may hold more than one replacement: `Old`/`New`, then `Old 2`/`New 2` and so on.
# R-5a2 (12.13 `labels.nakshatra` holds all 27 names) and R-3b3 (12.10 `labels.year_months` and `labels.sefirot`) are applied (2026-11-30). R-CD1 (diagram packs: 6.6, 12.8, new 12.18, 5.13, 10.5) is applied (2026-11-30). R-CD2 (the mirror leaves out packs that are not shared: 6.1, 6.9, 12.18, 14.2, 14.3) is applied (2026-11-30).
# R-5c2 (12.17: the KP payload gains `table`, and `labels.nakshatra` and `labels.lord` hold all of their names), R-7.2 (12.14: `labels.mountain` holds all 24 names when a mountain is used) and R-3a5 (12.9: `labels` gains `day_signs` and `haab_months`) are drafted (2026-11-30, on the owner's answers relayed by the orchestrator) and are NOT in the default APPLIED list: the orchestrator applies them after reading the report.
# A round name may hold a dot (`R-7.2`): the heading pattern of `parse` allows it.
APPLIED = [x for x in os.environ.get('MM_ROUNDS_APPLIED', 'R-0,R-3a,R-3a2,R-3a3,R-3a4,R-3b,R-3b2,R-4a,R-4b,R-4a2,R-4b2,R-6,R-5a,R-5b,R-5d,R-7,R-3c,R-5c,R-CD1,R-CD2,R-5a2,R-3b3,R-5c2,R-7.2,R-3a5').split(',') if x]

# (round, edit) -> (file, kind, anchor line prefix). kind: replace | insert (one or more lines) | section (blank line, then lines)
SPEC = {
    ('R-0', 'E1a'): ('SPEC.md', 'insert', '| **MRE Reverse engineer** |'),
    ('R-0', 'E1b'): ('SPEC.md', 'replace', None),
    ('R-0', 'E1c'): ('README.md', 'insert', '- **MRE Reverse engineer:**'),
    ('R-0', 'E8'): ('SPEC.md', 'replace', None),
    ('R-0', 'E9a'): ('SPEC.md', 'replace', None),
    ('R-0', 'E9b'): ('SPEC.md', 'replace', None),
    ('R-3a', 'E3'): ('SPEC.md', 'section', '- **Privacy.** Charts leave only through the gate of §10.5.'),
    ('R-3a', 'E4a'): ('SPEC.md', 'insert', '- **Chart-data packs** are YAML'),
    ('R-3a', 'E4b'): ('SPEC.md', 'replace', None),
    ('R-3a2', 'E3'): ('SPEC.md', 'replace', None),
    ('R-3b', 'E3'): ('SPEC.md', 'section', '- **Mesoamerican fixtures.**'),
    ('R-3b', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: Mesoamerican (§12.9).**'),
    ('R-3a3', 'E3a'): ('SPEC.md', 'replace', None),
    ('R-3a3', 'E3b'): ('SPEC.md', 'insert', '- Renderer: Markdown with one section for each payload key from `long_count` to `aztec`'),
    ('R-3a4', 'E3a'): ('SPEC.md', 'replace', None),
    ('R-3a4', 'E3b'): ('SPEC.md', 'replace', None),
    ('R-3a4', 'E3c'): ('SPEC.md', 'replace', None),
    ('R-3a4', 'E4'): ('SPEC.md', 'replace', None),
    ('R-3b2', 'E3'): ('SPEC.md', 'replace', None),
    ('R-4a', 'E3'): ('SPEC.md', 'section', '- **Hebrew fixtures.**'),
    ('R-4a', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: Hebrew (§12.10).**'),
    ('R-4b', 'E3a'): ('SPEC.md', 'insert', '- Options (recorded in the snapshot, chosen in Settings, §12.8): `house_system`'),
    ('R-4b', 'E3b'): ('SPEC.md', 'insert', '- Extra-block fixtures (milestone MM):'),
    ('R-4b', 'E4a'): ('SPEC.md', 'insert', '- **MM chart-data packs: Western timing (§12.11).**'),
    ('R-4b', 'E4b'): ('SPEC.md', 'insert', '- **MM chart-data packs: Western extra blocks (§12.4).**'),
    ('R-4a2', 'E3'): ('SPEC.md', 'replace', None),
    ('R-4b2', 'E5'): ('SPEC.md', 'replace', None),
    ('R-6', 'E3'): ('SPEC.md', 'section', '- **Timing fixtures.**'),
    ('R-6', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: fixed stars (§12.4).**'),
    ('R-5a', 'E3'): ('SPEC.md', 'section', '- **Human Design fixtures.**'),
    ('R-5a', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: Human Design (§12.12).**'),
    ('R-5b', 'E3'): ('SPEC.md', 'insert', '- **Vedic fixtures.**'),
    ('R-5b', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: Vedic (§12.13).**'),
    ('R-5d', 'E3a'): ('SPEC.md', 'insert', '- Schools: `default` (Vimshottari'),
    ('R-5d', 'E3b'): ('SPEC.md', 'insert', '- Ashtakavarga and rule-held fixtures (milestone MM):'),
    ('R-5d', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: Vedic (§12.13).**'),
    ('R-7', 'E2'): ('SPEC.md', 'replace', None),
    ('R-7', 'E3'): ('SPEC.md', 'section', '- **Vedic fixtures.**'),
    ('R-7', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: Vedic (§12.13).**'),
    ('R-7', 'E5a'): ('SPEC.md', 'insert', '| `gender` | enum `female`'),
    ('R-7', 'E5b'): ('SPEC.md', 'replace', None),
    ('R-3c', 'E2'): ('SPEC.md', 'replace', None),
    ('R-3c', 'E3a'): ('SPEC.md', 'section', '- **Feng Shui fixtures.**'),
    ('R-3c', 'E3b'): ('SPEC.md', 'section', '- **Numerology fixtures.**'),
    ('R-3c', 'E4a'): ('SPEC.md', 'insert', '- **MM chart-data packs: Feng Shui (§12.14).**'),
    ('R-3c', 'E4b'): ('SPEC.md', 'insert', '- **MM chart-data packs: numerology (§12.15).**'),
    ('R-3c', 'E5a'): ('SPEC.md', 'insert', '| `gender` | enum `female`'),
    ('R-3c', 'E5b'): ('SPEC.md', 'replace', None),
    ('R-3c', 'E6a'): ('SPEC.md', 'replace', None),
    ('R-3c', 'E6b'): ('SPEC.md', 'section', '**Charts leave through one gate.**'),
    ('R-3c', 'E6c'): ('SPEC.md', 'replace', None),
    ('R-5c', 'E3'): ('SPEC.md', 'section', '- **Gematria fixtures.**'),
    ('R-5c', 'E4'): ('SPEC.md', 'insert', '- **MM chart-data packs: gematria (§12.16).**'),
    ('R-CD1', 'E1'): ('SPEC.md', 'replace', None),
    ('R-CD1', 'E2'): ('SPEC.md', 'insert', '- **Hostile input.**'),
    ('R-CD1', 'E3'): ('SPEC.md', 'section', '- **KP fixtures.**'),
    ('R-CD1', 'E4'): ('SPEC.md', 'replace', None),
    ('R-CD1', 'E5'): ('SPEC.md', 'replace', None),
    ('R-CD2', 'E1'): ('SPEC.md', 'replace', None),
    ('R-CD2', 'E2'): ('SPEC.md', 'replace', None),
    ('R-CD2', 'E3'): ('SPEC.md', 'insert', '- Import and choice:'),
    ('R-CD2', 'E4'): ('SPEC.md', 'replace', None),
    ('R-CD2', 'E5'): ('SPEC.md', 'section', 'Reading files use YAML front matter with the storage form of the reading'),
    ('R-5a2', 'E3'): ('SPEC.md', 'replace', None),
    ('R-3b3', 'E3'): ('SPEC.md', 'replace', None),
    ('R-5c2', 'E3'): ('SPEC.md', 'replace', None),
    ('R-7.2', 'E3'): ('SPEC.md', 'replace', None),
    ('R-3a5', 'E3'): ('SPEC.md', 'replace', None),
}

P2_EN = ['you', 'your', 'yours', 'yourself', 'will', "won't", 'shall', 'should', "shouldn't", 'going to', 'ought to',
         'lucky', 'unlucky', 'luckily', 'good luck', 'bad luck', 'favourable', 'favorable', 'unfavourable', 'unfavorable',
         'auspicious', 'inauspicious', 'fortunate', 'unfortunate', 'fortunately', 'unfortunately', 'ominous']


def parse(text):
    parts = re.split(r'^## Round (R-[\w.]+)\s*$', text, flags=re.M)
    rounds = {}
    for i in range(1, len(parts), 2):
        rnd, body = parts[i], parts[i + 1]
        eparts = re.split(r'^### (E\w+)\. .*$', body, flags=re.M)
        edits = {}
        for j in range(1, len(eparts), 2):
            eid, ebody = eparts[j], eparts[j + 1]
            # a '## ' heading ends the round's last edit (R-0 has trailing sections)
            ebody = re.split(r'^## ', ebody, flags=re.M)[0]
            lines = ebody.split('\n')
            label, blocks, k = None, {}, 0
            while k < len(lines):
                m = re.match(r'^\*\*(Old|New|Insert)(?: (\d))?', lines[k])
                if m:
                    label = m.group(1) + (m.group(2) or '')
                if lines[k] == '````text':
                    k += 1
                    buf = []
                    while lines[k] != '````':
                        buf.append(lines[k])
                        k += 1
                    assert label and label not in blocks, (rnd, eid, label)
                    blocks[label] = '\n'.join(buf)
                k += 1
            where = re.search(r'\*\*Where:\*\*(.*?)\n\n', ebody, flags=re.S).group(1)
            edits[eid] = {'where': where, 'blocks': blocks}
        rounds[rnd] = edits
    return rounds


def pairs(b, rnd, eid):
    """The (old, new) replacements of an edit: `Old`/`New`, then `Old 2`/`New 2` and so on."""
    olds = sorted(k for k in b if k.startswith('Old'))
    assert olds and set(b) == set(olds) | {'New' + k[3:] for k in olds}, (rnd, eid, set(b))
    return [(b[k], b['New' + k[3:]]) for k in olds]


def main(upto):
    rounds = parse(PROP.read_text(encoding='utf-8'))
    todo = [r for r in ORDER[: ORDER.index(upto) + 1] if r not in APPLIED]
    skip = [x for x in os.environ.get('SKIP', '').split(',') if x]
    d = WORK / ('cum-' + upto.lower().replace('-', '') + ('-skip' if skip else ''))
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    texts = {}
    for f in ('SPEC.md', 'README.md'):
        shutil.copy(ROOT / f, d / f)
        texts[f] = (d / f).read_text(encoding='utf-8')
    orig = dict(texts)
    applied = []
    for rnd in todo:
        assert set(k[1] for k in SPEC if k[0] == rnd) == set(rounds[rnd]), (rnd, set(rounds[rnd]))
        for eid, edit in rounds[rnd].items():
            if f'{rnd}:{eid}' in skip:
                print(f'SKIPPED {rnd} {eid}')
                continue
            f, kind, anchor = SPEC[(rnd, eid)]
            s, b = texts[f], edit['blocks']
            if kind == 'replace':
                for old, new in pairs(b, rnd, eid):
                    assert s.count(old) == 1, f'{rnd} {eid}: old occurs {s.count(old)} times'
                    s = s.replace(old, new)
            else:
                assert set(b) == {'Insert'}, (rnd, eid, set(b))
                assert anchor in edit['where'], f'{rnd} {eid}: anchor not named in its Where text'
                lines = s.split('\n')
                hits = [i for i, l in enumerate(lines) if l.startswith(anchor)]
                assert len(hits) == 1, f'{rnd} {eid}: anchor matches {len(hits)} lines'
                ins = b['Insert'].split('\n')
                if kind == 'section':
                    ins = [''] + ins
                lines[hits[0] + 1 : hits[0] + 1] = ins
                s = '\n'.join(lines)
            texts[f] = s
            applied.append((rnd, eid, f, kind, anchor))
            print(f'applied {rnd} {eid} to {f} ({kind})')
    # the final copy: every anchor still unique, every inserted or new text present exactly once
    for pos, (rnd, eid, f, kind, anchor) in enumerate(applied):
        b, s = rounds[rnd][eid]['blocks'], texts[f]
        if kind == 'replace':
            # a later replace edit that starts from this edit's New text (R-3c's E2 rewrites the line that R-7's E2 wrote) overwrites it on purpose
            for old, new in pairs(b, rnd, eid):
                later = any(new in o2 for r2, e2, f2, k2, _ in applied[pos + 1 :] if k2 == 'replace' and f2 == f for o2, _n2 in pairs(rounds[r2][e2]['blocks'], r2, e2))
                assert s.count(new) == 1 or (later and s.count(new) == 0), (rnd, eid, 'new text count', s.count(new))
        else:
            n = sum(1 for l in s.split('\n') if l.startswith(anchor))
            assert n == 1, (rnd, eid, 'anchor count in final copy', n)
            assert s.count(b['Insert']) == 1, (rnd, eid, 'inserted text count', s.count(b['Insert']))
    for f in texts:
        (d / f).write_text(texts[f], encoding='utf-8')
        a, c = orig[f].split('\n'), texts[f].split('\n')
        add = rem = 0
        for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, c, autojunk=False).get_opcodes():
            if tag != 'equal':
                rem += i2 - i1
                add += j2 - j1
        print(f'{f}: {add} lines added or changed, {rem} lines removed or changed (original {len(a)} lines, copy {len(c)})')
    # P2 word scan over the text of the rounds after R-0
    hits = []
    for rnd in todo:
        for eid, edit in rounds[rnd].items():
            for lab, t in edit['blocks'].items():
                if lab == 'Old':
                    continue
                for w in P2_EN:
                    for m in re.finditer(r'(?<![A-Za-z])' + re.escape(w) + r'(?![A-Za-z])', t, flags=re.I):
                        hits.append((rnd, eid, w, t[max(0, m.start() - 40) : m.end() + 30].replace('\n', ' ')))
    print('P2 word hits in inserted text:', len(hits))
    for h in hits:
        print('   ', h)
    # the validator: the unchanged original, then this cumulative copy
    base = WORK / 'baseline'
    base.mkdir(exist_ok=True)
    shutil.copy(ROOT / 'SPEC.md', base / 'SPEC.md')
    for label, p in (('baseline (untouched copy)', base / 'SPEC.md'), (f'cumulative copy up to {upto}', d / 'SPEC.md')):
        r = subprocess.run([str(VPY), '-I', str(ROOT / 'validate_spec_blocks.py'), str(p)], capture_output=True, text=True)
        print(f'validator on {label}: exit {r.returncode}')
        print('   ' + r.stdout.strip().replace('\n', '\n   '))
    print('copy directory:', d)


main(sys.argv[1])
