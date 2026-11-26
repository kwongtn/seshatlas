// What a merge does (ET.2, ADR-0117 section 4.3), rule by rule, on the pure function.
import { describe, expect, it } from 'vitest';
import { foldName } from '../mentions.js';
import { type MergeState, mergeInto } from './merge.js';
import type { TransferEntity } from './zip-read.js';

const T = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e';
const I = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6f';
const AT = '2026-10-31T09:48:00+08:00';
let n = 0;
const fresh = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

const mine = (o: Partial<MergeState> = {}): MergeState => ({
  id: T,
  name: 'Rowan Pike',
  relationship: null,
  summary: '',
  gender: null,
  spellings: null,
  birth: null,
  property: null,
  privacy_class: 'private',
  is_client: false,
  aliases: [],
  stories: [],
  links: [],
  ...o,
});
const theirs = (o: Partial<TransferEntity> = {}): TransferEntity => ({
  id: I,
  role: 'bring',
  type: 'person',
  name: 'Rowan Pike',
  aliases: [],
  invalidAliases: 0,
  relationship: null,
  summary: '',
  gender: null,
  spellings: null,
  birth: null,
  property: null,
  privacy_class: 'private',
  is_client: false,
  client: null,
  links: [],
  stories: [],
  consents: [],
  consent: null,
  created_at: AT,
  updated_at: AT,
  ...o,
});
const run = (
  state: MergeState,
  incoming: TransferEntity,
  over: Partial<Parameters<typeof mergeInto>[1]> = {},
) =>
  mergeInto(state, {
    incoming,
    prefer: 'mine',
    links: [],
    linksDropped: 0,
    pseudonymKeys: new Set(),
    newId: fresh,
    ...over,
  });
const story = (id: string, text: string, date = '2025-01-01') => ({
  id,
  entity_id: I,
  date,
  text,
  tags: [] as string[],
  created_at: AT,
  updated_at: AT,
  deleted_at: null,
});
const BIRTH = {
  datetime: '1990-05-05T08:30:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact' as const,
};

describe('scalars', () => {
  it('mine fills only what is empty; theirs takes every non-empty value; both show what differs', () => {
    const m = mine({ relationship: 'friend', summary: '', gender: 'male' });
    const i = theirs({
      relationship: 'colleague',
      summary: 'Notes.',
      gender: 'female',
      birth: BIRTH,
    });
    const a = run(m, i);
    expect(a.patch).toEqual({ summary: 'Notes.', birth: BIRTH });
    expect(a.diffs.map((d) => d.field).sort()).toEqual([
      'birth',
      'gender',
      'relationship',
      'summary',
    ]);
    expect(a.diffs.find((d) => d.field === 'relationship')).toEqual({
      field: 'relationship',
      mine: 'friend',
      theirs: 'colleague',
    });
    const b = run(m, i, { prefer: 'theirs' });
    expect(b.patch).toEqual({
      relationship: 'colleague',
      summary: 'Notes.',
      gender: 'female',
      birth: BIRTH,
    });
    expect(b.changed).toBe(true);
  });

  it('an empty incoming value never erases, and nothing differing means nothing changes', () => {
    const m = mine({ relationship: 'friend', summary: 'Mine.', gender: 'male', birth: BIRTH });
    for (const prefer of ['mine', 'theirs'] as const) {
      const r = run(m, theirs(), { prefer });
      expect(r.patch).toEqual({});
      expect(r.changed).toBe(false);
      expect(r.diffs).toEqual([]);
    }
    expect(run(m, theirs({ birth: { ...BIRTH } }), { prefer: 'theirs' }).changed).toBe(false);
  });

  it('cuts each value of a diff to 200 characters', () => {
    const r = run(mine({ summary: 'a'.repeat(500) }), theirs({ summary: 'b'.repeat(500) }));
    const d = r.diffs.find((x) => x.field === 'summary');
    expect(d?.mine).toHaveLength(200);
    expect(d?.theirs).toHaveLength(200);
  });

  it('privacy class moves only between private and public figure, only on theirs, and never for a client', () => {
    expect(run(mine(), theirs({ privacy_class: 'public_figure' })).patch).toEqual({});
    expect(
      run(mine(), theirs({ privacy_class: 'public_figure' }), { prefer: 'theirs' }).patch,
    ).toEqual({ privacy_class: 'public_figure' });
    expect(run(mine(), theirs({ privacy_class: 'client' }), { prefer: 'theirs' }).patch).toEqual(
      {},
    );
    expect(
      run(
        mine({ is_client: true, privacy_class: 'client' }),
        theirs({ privacy_class: 'private' }),
        { prefer: 'theirs' },
      ).patch,
    ).toEqual({});
  });
});

describe('the name and the aliases', () => {
  it('the name that loses becomes an alias, whoever loses', () => {
    const a = run(mine(), theirs({ name: 'Ro Pike' }));
    expect(a.patch).toEqual({});
    expect(a.next.aliases).toEqual(['Ro Pike']);
    const b = run(mine(), theirs({ name: 'Ro Pike' }), { prefer: 'theirs' });
    expect(b.patch).toEqual({ name: 'Ro Pike' });
    expect(b.next.aliases).toEqual(['Rowan Pike']);
    expect(b.aliasesChanged).toBe(true);
    expect(b.diffs).toContainEqual({ field: 'name', mine: 'Rowan Pike', theirs: 'Ro Pike' });
  });

  it('a spelling that only differs in case or width is the same name', () => {
    const r = run(mine(), theirs({ name: 'ROWAN  pike' }));
    expect(r.changed).toBe(false);
    expect(r.next.aliases).toEqual([]);
  });

  it('a placeholder stub contributes nothing: not its name, not an alias, not a scalar', () => {
    const stub = theirs({
      role: 'placeholder',
      name: 'Person A',
      aliases: ['Stray'],
      summary: 'S',
      relationship: 'r',
    });
    for (const prefer of ['mine', 'theirs'] as const) {
      const r = run(mine(), stub, { prefer });
      expect(r.changed).toBe(false);
      expect(r.next).toEqual(mine());
      expect(r.diffs).toEqual([]);
      expect(r.issues).toEqual([]);
    }
  });

  it('a union of aliases without repeats; the name itself and a pseudonym are never an alias', () => {
    const r = run(
      mine({ aliases: ['Ro'] }),
      theirs({ aliases: ['ro', 'RP', 'Rowan Pike', 'Person A'] }),
      {
        pseudonymKeys: new Set([foldName('Person A'), foldName('Person B')]),
      },
    );
    expect(r.next.aliases).toEqual(['Ro', 'RP']);
    expect(r.counts.aliases_added).toBe(1);
    expect(r.issues).toContainEqual({
      code: 'NAME_IS_PSEUDONYM',
      severity: 'warning',
      params: { count: 1 },
    });
  });

  it('a name that is some entry’s pseudonym is not taken even on theirs: the old name stays and the incoming one is not an alias', () => {
    const r = run(mine(), theirs({ name: 'Person B' }), {
      prefer: 'theirs',
      pseudonymKeys: new Set([foldName('Person B')]),
    });
    expect(r.patch).toEqual({});
    expect(r.next.name).toBe('Rowan Pike');
    expect(r.next.aliases).toEqual([]);
    expect(r.issues.map((i) => i.code)).toContain('NAME_IS_PSEUDONYM');
  });

  it('stops at 50 aliases and says how many did not fit, the unusable ones included', () => {
    const have = Array.from({ length: 48 }, (_, k) => `alias ${k}`);
    const r = run(
      mine({ aliases: have }),
      theirs({ aliases: ['new one', 'new two', 'new three'], invalidAliases: 2 }),
    );
    expect(r.next.aliases).toHaveLength(50);
    expect(r.counts.aliases_added).toBe(2);
    expect(r.issues).toContainEqual({
      code: 'ALIASES_TRUNCATED',
      severity: 'warning',
      params: { count: 3 },
    });
  });
});

describe('stories', () => {
  const A = '0192f3b2-0000-7a10-8f3d-00000000000a';
  const B = '0192f3b2-0000-7a10-8f3d-00000000000b';

  it('an id that is one of the target’s: theirs overwrites, mine keeps', () => {
    const m = mine({ stories: [story(A, 'old text')] });
    const i = theirs({ stories: [story(A, 'new text')] });
    const keep = run(m, i);
    expect(keep.storyEdits).toEqual([]);
    expect(keep.storyAdds).toEqual([]);
    const over = run(m, i, { prefer: 'theirs' });
    expect(over.storyEdits).toEqual([{ id: A, date: '2025-01-01', text: 'new text', tags: [] }]);
    expect(over.next.stories[0]?.text).toBe('new text');
  });

  it('any other id is a new story under a new id, never an overwrite', () => {
    const m = mine({ stories: [story(A, 'mine')] });
    const r = run(m, theirs({ stories: [story(B, 'theirs')] }), { prefer: 'theirs' });
    expect(r.storyAdds).toHaveLength(1);
    expect(r.storyAdds[0]?.id).not.toBe(B);
    expect(r.storyAdds[0]?.text).toBe('theirs');
    expect(r.storyEdits).toEqual([]);
    expect(r.next.stories.map((s) => s.text)).toEqual(['mine', 'theirs']);
    expect(r.counts.stories_added).toBe(1);
  });

  it('a story the target already tells under another id is not added again, and a trashed story is not brought back', () => {
    const m = mine({ stories: [story(A, 'same words'), { ...story(B, 'gone'), deleted_at: AT }] });
    const r = run(
      m,
      theirs({
        stories: [story('0192f3b2-0000-7a10-8f3d-00000000000c', 'same words'), story(B, 'changed')],
      }),
      { prefer: 'theirs' },
    );
    expect(r.storyAdds).toEqual([]);
    expect(r.storyEdits).toEqual([]);
  });
});

describe('links', () => {
  const X = '0192f3b2-0000-7a10-8f3d-0000000000a1';
  const Y = '0192f3b2-0000-7a10-8f3d-0000000000a2';

  it('a union by target and relation; the note by prefer; a link to the target itself is dropped and counted', () => {
    const m = mine({ links: [{ target_id: X, relation: 'friend', note: null }] });
    const links = [
      { target_id: X, relation: 'friend', note: 'since school' },
      { target_id: X, relation: 'boss', note: null },
      { target_id: T, relation: 'self', note: null },
    ];
    const a = run(m, theirs(), { links });
    expect(a.linkAdds).toEqual([{ target_id: X, relation: 'boss', note: null, position: 1 }]);
    // mine fills an empty note
    expect(a.linkNotes).toEqual([{ target_id: X, relation: 'friend', note: 'since school' }]);
    expect(a.counts.links_dropped).toBe(1);
    expect(a.issues).toContainEqual({
      code: 'LINKS_DROPPED',
      severity: 'warning',
      params: { count: 1 },
    });
    const keeps = run(
      mine({ links: [{ target_id: X, relation: 'friend', note: 'mine' }] }),
      theirs(),
      { links: [{ target_id: X, relation: 'friend', note: 'theirs' }] },
    );
    expect(keeps.linkNotes).toEqual([]);
    const takes = run(
      mine({ links: [{ target_id: X, relation: 'friend', note: 'mine' }] }),
      theirs(),
      { prefer: 'theirs', links: [{ target_id: X, relation: 'friend', note: 'theirs' }] },
    );
    expect(takes.linkNotes).toEqual([{ target_id: X, relation: 'friend', note: 'theirs' }]);
    expect(
      run(m, theirs(), { links: [{ target_id: Y, relation: 'x', note: null }] }).next.links.map(
        (l) => l.target_id,
      ),
    ).toEqual([X, Y]);
  });
});

describe('what a merge never touches', () => {
  it('no pseudonym, client flag, client data or consent in the patch; a client file into a non-client says so', () => {
    const r = run(
      mine(),
      theirs({
        is_client: true,
        client: {
          contact: 'enc:v1:x',
          preferred_language: null,
          intake_notes: 'private notes',
          referral_source: null,
          purge_after_months: null,
        },
        consent: { llm_export: true },
      }),
      { prefer: 'theirs' },
    );
    expect(Object.keys(r.patch)).toEqual([]);
    expect(JSON.stringify(r)).not.toContain('private notes');
    expect(r.issues).toContainEqual({ code: 'CLIENT_NOT_MERGED', severity: 'warning' });
    expect(run(mine({ is_client: true }), theirs({ is_client: true })).issues).toEqual([]);
  });

  it('two entries merged into one target see each other: the second one finds the first one’s alias already there', () => {
    const first = run(mine(), theirs({ name: 'Ro Pike', aliases: ['RP'] }));
    const second = run(
      first.next,
      theirs({
        id: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d70',
        name: 'Ro Pike',
        aliases: ['RP', 'Rowan'],
      }),
    );
    expect(first.next.aliases).toEqual(['Ro Pike', 'RP']);
    expect(second.next.aliases).toEqual(['Ro Pike', 'RP', 'Rowan']);
    expect(second.counts.aliases_added).toBe(1);
  });
});

describe('property facts (MM.7.1)', () => {
  const home = (o: Partial<TransferEntity> = {}) => theirs({ type: 'property', ...o });

  it('fills an empty side, key by key, and shows what differs under its own diff key', () => {
    const r = run(
      mine({ property: { facing_degrees: 123.456 } }),
      home({ property: { facing_degrees: 200, period: 8 } }),
    );
    // mine keeps its facing and takes the period it lacked
    expect(r.patch).toEqual({ property: { facing_degrees: 123.456, period: 8 } });
    expect(r.diffs.find((d) => d.field === 'property')).toEqual({
      field: 'property',
      mine: 'facing 123.456',
      theirs: 'facing 200, period 8',
    });
    const t = run(
      mine({ property: { facing_degrees: 123.456 } }),
      home({ property: { facing_degrees: 200, period: 8 } }),
      { prefer: 'theirs' },
    );
    expect(t.patch).toEqual({ property: { facing_degrees: 200, period: 8 } });
  });

  it('a missing value on either side never overrides, and the same facts change nothing', () => {
    const facts = { facing_degrees: 90, period: 9 };
    expect(
      run(mine({ property: facts }), home({ property: null }), { prefer: 'theirs' }).changed,
    ).toBe(false);
    expect(
      run(mine({ property: facts }), home({ property: {} }), { prefer: 'theirs' }).patch,
    ).toEqual({});
    const same = run(mine({ property: facts }), home({ property: { ...facts } }), {
      prefer: 'theirs',
    });
    expect(same.patch).toEqual({});
    expect(same.diffs).toEqual([]);
    expect(run(mine({ property: null }), home({ property: facts })).patch).toEqual({
      property: facts,
    });
  });
});

describe('spellings (MM.3c.1)', () => {
  const typed = (latin?: string, hebrew?: string) => ({
    ...(latin === undefined ? {} : { latin }),
    ...(hebrew === undefined ? {} : { hebrew }),
  });

  it('fills an empty side, key by key, and shows what differs under its own diff key', () => {
    const r = run(
      mine({ spellings: typed('Rowan Pike') }),
      theirs({ spellings: typed('Rowan P.', 'רואן') }),
    );
    // mine keeps its Latin spelling and takes the Hebrew one it lacked
    expect(r.patch).toEqual({ spellings: typed('Rowan Pike', 'רואן') });
    expect(r.diffs.find((d) => d.field === 'spellings')).toEqual({
      field: 'spellings',
      mine: 'latin Rowan Pike',
      theirs: 'latin Rowan P., hebrew רואן',
    });
    const t = run(
      mine({ spellings: typed('Rowan Pike') }),
      theirs({ spellings: typed('Rowan P.', 'רואן') }),
      { prefer: 'theirs' },
    );
    expect(t.patch).toEqual({ spellings: typed('Rowan P.', 'רואן') });
  });

  it('a missing value on either side never overrides, and the same spellings change nothing', () => {
    const both = typed('Rowan Pike', 'רואן');
    expect(
      run(mine({ spellings: both }), theirs({ spellings: null }), { prefer: 'theirs' }).changed,
    ).toBe(false);
    expect(
      run(mine({ spellings: both }), theirs({ spellings: {} }), { prefer: 'theirs' }).patch,
    ).toEqual({});
    const same = run(mine({ spellings: both }), theirs({ spellings: { ...both } }), {
      prefer: 'theirs',
    });
    expect(same.patch).toEqual({});
    expect(same.diffs).toEqual([]);
    expect(run(mine({ spellings: null }), theirs({ spellings: both })).patch).toEqual({
      spellings: both,
    });
  });

  it('a placeholder contributes none', () => {
    const r = run(mine(), theirs({ role: 'placeholder', spellings: typed('Someone Else') }));
    expect(r.patch).toEqual({});
    expect(r.changed).toBe(false);
  });
});
