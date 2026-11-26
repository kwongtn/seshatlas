// Entity transfer import (ET.2, ADR-0117 section 4.3): what a merge does, as a pure function. The incoming entry I is folded
// into this account's entry T. It is additive and non-destructive: `prefer` only decides a conflict, and nothing of
// `pseudonym`, `is_client`, `client` or consent ever changes. The result says what to write; the plan keeps one working
// state per target, so two entries merged into one target see each other's changes.
import type {
  EntityBirth,
  EntityProperty,
  Spellings,
  TransferImportDiff,
  TransferImportIssue,
} from '@seshatlas/core';
import { foldName } from '../mentions.js';
import type { TransferEntity } from './zip-read.js';

export const MAX_ALIASES = 50;

export interface StoryState {
  id: string;
  date: string;
  text: string;
  tags: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface LinkState {
  target_id: string;
  relation: string;
  note: string | null;
}

/** The part of the target a merge reads and may change. */
export interface MergeState {
  id: string;
  name: string;
  relationship: string | null;
  summary: string;
  gender: 'female' | 'male' | 'other' | null;
  /** MM.3c.1: merged key by key like `property`, so a spelling missing on either side never overrides one that is there. */
  spellings: Spellings | null;
  birth: EntityBirth | null;
  /** MM.7.1: numbers only; merged key by key, so a value missing on either side never overrides. */
  property: EntityProperty | null;
  privacy_class: 'private' | 'client' | 'public_figure';
  is_client: boolean;
  aliases: string[];
  stories: StoryState[];
  links: LinkState[];
}

export interface MergeInput {
  incoming: TransferEntity;
  prefer: 'mine' | 'theirs';
  /** The incoming links with their targets already mapped to entries of this account (links to nothing are not here). */
  links: LinkState[];
  linksDropped: number;
  /** Folded pseudonyms of every entry of this account (trashed ones too): a name or alias must not equal one. */
  pseudonymKeys: ReadonlySet<string>;
  newId: () => string;
}

export interface MergeResult {
  next: MergeState;
  /** Columns of the entity row that change (the name included). */
  patch: Partial<
    Pick<
      MergeState,
      | 'name'
      | 'relationship'
      | 'summary'
      | 'gender'
      | 'spellings'
      | 'birth'
      | 'property'
      | 'privacy_class'
    >
  >;
  aliasesChanged: boolean;
  storyAdds: StoryState[];
  storyEdits: Pick<StoryState, 'id' | 'date' | 'text' | 'tags'>[];
  linkAdds: (LinkState & { position: number })[];
  linkNotes: LinkState[];
  /** Something about the target changes: its `updated_at` becomes now. */
  changed: boolean;
  diffs: TransferImportDiff[];
  counts: {
    stories_added: number;
    aliases_added: number;
    links_added: number;
    links_dropped: number;
  };
  issues: TransferImportIssue[];
}

const cut = (s: string) => Array.from(s).slice(0, 200).join('');
const birthText = (b: EntityBirth) => `${b.datetime} (${b.tz}, ${b.time_known})`;
const sameBirth = (a: EntityBirth | null, b: EntityBirth | null) =>
  JSON.stringify(a && birthKey(a)) === JSON.stringify(b && birthKey(b));
const birthKey = (b: EntityBirth) => [
  b.datetime,
  b.tz,
  b.time_known,
  b.calendar ?? null,
  b.source ?? null,
  b.reliability ?? null,
  b.location ?? null,
];
const propertyText = (p: EntityProperty) =>
  [
    ...(p.facing_degrees === undefined ? [] : [`facing ${p.facing_degrees}`]),
    ...(p.period === undefined ? [] : [`period ${p.period}`]),
  ].join(', ');
const spellingsText = (s: Spellings) =>
  [
    ...(s.latin === undefined ? [] : [`latin ${s.latin}`]),
    ...(s.hebrew === undefined ? [] : [`hebrew ${s.hebrew}`]),
  ].join(', ');
const sameTags = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((t, i) => t === b[i]);

/** The scalar rule: `mine` fills only an empty value, `theirs` takes every non-empty one. */
function pick<T>(mine: T, theirs: T, prefer: 'mine' | 'theirs', empty: (v: T) => boolean): T {
  if (empty(theirs)) return mine;
  return prefer === 'theirs' || empty(mine) ? theirs : mine;
}

const isEmpty = (v: string | null) => v === null || v === '';

export function mergeInto(state: MergeState, input: MergeInput): MergeResult {
  const { incoming: inc, prefer } = input;
  const issues: TransferImportIssue[] = [];
  const none = {
    next: state,
    patch: {},
    aliasesChanged: false,
    storyAdds: [],
    storyEdits: [],
    linkAdds: [],
    linkNotes: [],
    changed: false,
    diffs: [],
    counts: { stories_added: 0, aliases_added: 0, links_added: 0, links_dropped: 0 },
    issues,
  } satisfies MergeResult;
  // A placeholder stub contributes the mapping and nothing else: never its name, never an alias.
  if (inc.role === 'placeholder') return none;

  if (inc.is_client && !state.is_client)
    issues.push({ code: 'CLIENT_NOT_MERGED', severity: 'warning' });

  const diffs: TransferImportDiff[] = [];
  const patch: MergeResult['patch'] = {};
  const next: MergeState = { ...state };
  const diff = (field: TransferImportDiff['field'], mine: string | null, theirs: string | null) =>
    diffs.push({
      field,
      mine: mine === null ? null : cut(mine),
      theirs: theirs === null ? null : cut(theirs),
    });

  // relationship, summary, gender: the scalar rule
  if (!isEmpty(inc.relationship) && inc.relationship !== state.relationship)
    diff('relationship', state.relationship, inc.relationship);
  const relationship = pick(state.relationship, inc.relationship, prefer, isEmpty);
  if (relationship !== state.relationship) patch.relationship = next.relationship = relationship;

  if (!isEmpty(inc.summary) && inc.summary !== state.summary)
    diff('summary', state.summary, inc.summary);
  const summary = pick(state.summary, inc.summary, prefer, isEmpty);
  if (summary !== state.summary) patch.summary = next.summary = summary;

  if (inc.gender !== null && inc.gender !== state.gender) diff('gender', state.gender, inc.gender);
  const gender = pick(state.gender, inc.gender, prefer, (g) => g === null);
  if (gender !== state.gender) patch.gender = next.gender = gender;

  // spellings: each of the two by the scalar rule, so a spelling typed on one side only is added and never removed
  const spoken = inc.spellings ?? {};
  const typed = state.spellings ?? {};
  if (spellingsText(spoken) !== '' && spellingsText(spoken) !== spellingsText(typed))
    diff('spellings', spellingsText(typed) || null, spellingsText(spoken));
  const latin = pick(typed.latin, spoken.latin, prefer, (v) => v === undefined);
  const hebrew = pick(typed.hebrew, spoken.hebrew, prefer, (v) => v === undefined);
  if (latin !== typed.latin || hebrew !== typed.hebrew)
    patch.spellings = next.spellings = {
      ...(latin === undefined ? {} : { latin }),
      ...(hebrew === undefined ? {} : { hebrew }),
    };

  if (inc.birth && !sameBirth(inc.birth, state.birth))
    diff('birth', state.birth && birthText(state.birth), birthText(inc.birth));
  const birth = pick(state.birth, inc.birth, prefer, (b) => b === null);
  if (!sameBirth(birth, state.birth)) patch.birth = next.birth = birth;

  // property (a target and an incoming entry of the same type, so both are `property` entries): each fact by the scalar rule
  const sent = inc.property ?? {};
  const held = state.property ?? {};
  if (propertyText(sent) !== '' && propertyText(sent) !== propertyText(held))
    diff('property', propertyText(held) || null, propertyText(sent));
  const facing = pick(held.facing_degrees, sent.facing_degrees, prefer, (v) => v === undefined);
  const period = pick(held.period, sent.period, prefer, (v) => v === undefined);
  if (facing !== held.facing_degrees || period !== held.period)
    patch.property = next.property = {
      ...(facing === undefined ? {} : { facing_degrees: facing }),
      ...(period === undefined ? {} : { period }),
    };

  // The privacy class never moves from or to `client`, and a client's own class is never touched.
  if (
    prefer === 'theirs' &&
    inc.privacy_class !== state.privacy_class &&
    inc.privacy_class !== 'client' &&
    state.privacy_class !== 'client' &&
    !state.is_client
  ) {
    diff('privacy_class', state.privacy_class, inc.privacy_class);
    patch.privacy_class = next.privacy_class = inc.privacy_class;
  } else if (inc.privacy_class !== state.privacy_class && inc.privacy_class !== 'client')
    diff('privacy_class', state.privacy_class, inc.privacy_class);

  // The name: the scalar rule, and the one that loses becomes an alias. A name that is another entry's pseudonym is never taken.
  let dropped = 0;
  const allowed = (n: string) => {
    if (input.pseudonymKeys.has(foldName(n))) {
      dropped++;
      return undefined;
    }
    return n;
  };
  let lost: string | undefined;
  if (foldName(inc.name) !== foldName(state.name)) {
    diff('name', state.name, inc.name);
    if (prefer === 'theirs' && !input.pseudonymKeys.has(foldName(inc.name))) {
      patch.name = next.name = inc.name;
      lost = state.name;
    } else lost = inc.name;
  }

  // Aliases: the union, case-folded, capped at 50; the name's own spelling and a pseudonym are never an alias.
  const aliases = [...state.aliases];
  const seen = new Set([foldName(next.name), ...aliases.map(foldName)]);
  let truncated = inc.invalidAliases;
  let added = 0;
  for (const a of [...(lost === undefined ? [] : [lost]), ...inc.aliases]) {
    const key = foldName(a);
    if (seen.has(key)) continue;
    if (allowed(a) === undefined) continue;
    if (aliases.length >= MAX_ALIASES) {
      truncated++;
      continue;
    }
    seen.add(key);
    aliases.push(a);
    added++;
  }
  const aliasesChanged = added > 0;
  if (aliasesChanged) next.aliases = aliases;
  if (dropped > 0)
    issues.push({ code: 'NAME_IS_PSEUDONYM', severity: 'warning', params: { count: dropped } });
  if (truncated > 0)
    issues.push({ code: 'ALIASES_TRUNCATED', severity: 'warning', params: { count: truncated } });

  // Stories: only among the target's own. Anything else is added under a new id, and what the target already says is not repeated.
  const own = new Map(state.stories.map((s) => [s.id, s]));
  const stories = [...state.stories];
  const storyAdds: StoryState[] = [];
  const storyEdits: MergeResult['storyEdits'] = [];
  for (const st of inc.stories) {
    const mine = own.get(st.id);
    const tags = st.tags ?? [];
    if (mine) {
      if (
        prefer === 'theirs' &&
        mine.deleted_at === null &&
        (mine.date !== st.date || mine.text !== st.text || !sameTags(mine.tags, tags))
      ) {
        const edit = { id: mine.id, date: st.date, text: st.text, tags };
        storyEdits.push(edit);
        stories[stories.findIndex((s) => s.id === mine.id)] = { ...mine, ...edit };
      }
    } else if (
      stories.some((s) => s.deleted_at === null && s.date === st.date && s.text === st.text)
    ) {
      // already there under another id (an earlier import of the same file)
    } else {
      const add = {
        id: input.newId(),
        date: st.date,
        text: st.text,
        tags,
        created_at: st.created_at,
        updated_at: st.updated_at,
        deleted_at: null,
      };
      storyAdds.push(add);
      stories.push(add);
    }
  }
  if (storyAdds.length || storyEdits.length) next.stories = stories;

  // Links: the union by (target, relation); the note by `prefer`. The targets are already this account's entries.
  const links = [...state.links];
  const linkAdds: MergeResult['linkAdds'] = [];
  const linkNotes: LinkState[] = [];
  let linksDropped = input.linksDropped;
  for (const l of input.links) {
    if (l.target_id === state.id) {
      linksDropped++;
      continue;
    }
    const at = links.findIndex((x) => x.target_id === l.target_id && x.relation === l.relation);
    const have = links[at];
    if (have) {
      const note = pick(have.note, l.note, prefer, isEmpty);
      if (note !== have.note) {
        links[at] = { ...have, note };
        linkNotes.push(links[at] as LinkState);
      }
    } else {
      linkAdds.push({ ...l, position: links.length });
      links.push(l);
    }
  }
  if (linkAdds.length || linkNotes.length) next.links = links;
  if (linksDropped > 0)
    issues.push({ code: 'LINKS_DROPPED', severity: 'warning', params: { count: linksDropped } });

  return {
    next,
    patch,
    aliasesChanged,
    storyAdds,
    storyEdits,
    linkAdds,
    linkNotes,
    changed:
      Object.keys(patch).length > 0 ||
      aliasesChanged ||
      storyAdds.length > 0 ||
      storyEdits.length > 0 ||
      linkAdds.length > 0 ||
      linkNotes.length > 0,
    diffs,
    counts: {
      stories_added: storyAdds.length,
      aliases_added: added,
      links_added: linkAdds.length,
      links_dropped: linksDropped,
    },
    issues,
  };
}
