// MRE (Reverse engineer) Start screen words (U1, docs/handoffs/mre-contracts.md section 9). Mechanics only (P2): what the tool does and
// does not do, what a saved case holds, where its numbers came from. Nothing here says what a fact about a birth means.
export default {
  'rectify.start.intro':
    'Birth-time rectification works backwards. You give the facts you have, such as a printed 八字 or 紫微 chart, a document, a day, a rough time or a place, and it removes every time that cannot fit them. What is left is shown as windows of time. It cannot find where someone was born: the place is something you enter, and it only narrows the search. It cannot give one certain minute either. A 八字 or 紫微 chart tells apart spans of two hours and a Western Ascendant about one to four hours; finer than that needs more exact facts, and a minute is certain only from a document such as a birth certificate. Every answer is optional.',

  // The new case form.
  'rectify.start.new.title': 'New case',
  'rectify.start.new.lead':
    'A case needs only a title. Everything else is optional and can be added later.',
  'rectify.start.new.titleLabel': 'Title',
  'rectify.start.new.titleHint': 'A short name to find the case by.',
  'rectify.start.new.titleRequired': 'Give the case a title.',
  'rectify.start.new.person': 'Person (optional)',
  'rectify.start.new.personHint':
    'Link the case to someone you keep a record of. Their record is not changed unless you adopt a time later and confirm it.',
  'rectify.start.new.personChosen': 'Linked person',
  'rectify.start.new.submit': 'Create case',

  // The list.
  'rectify.start.list.title': 'Saved cases',
  'rectify.start.list.view': 'Show',
  'rectify.start.list.viewLive': 'Cases',
  'rectify.start.list.viewTrash': 'Trash',
  'rectify.start.list.results': 'Cases',
  'rectify.start.list.trashResults': 'Cases in the trash',
  'rectify.start.list.count': '{count, plural, one {# case} other {# cases}}',
  'rectify.start.list.emptyTitle': 'No cases yet',
  'rectify.start.list.emptyBody': 'Create a case above to start. It is saved as you go.',
  'rectify.start.list.trashEmpty': 'The trash is empty',
  'rectify.start.list.trashEmptyBody':
    'A case you move to the trash waits here, and can be restored.',
  'rectify.start.list.trashNote': 'A case in the trash can be restored.',

  // One row.
  'rectify.start.row.answers': '{n, plural, one {# answer} other {# answers}}',
  'rectify.start.row.updated': 'Updated {when}',
  'rectify.start.row.deleted': 'Moved to the trash {when}',
  'rectify.start.row.person': 'For {name}',
  'rectify.start.row.trash': 'Move to trash',
  'rectify.start.row.trashNamed': 'Move {title} to the trash',
  'rectify.start.row.restoreNamed': 'Restore {title}',
  'rectify.start.row.trashed': 'Case moved to the trash',
  'rectify.start.row.restored': 'Case restored',
  'rectify.start.status.adopted': 'Adopted',
  'rectify.start.status.archived': 'Archived',

  // What the saved summary says, and where it came from.
  'rectify.start.stale': 'Out of date',
  'rectify.start.stale.engine': 'The search engine was updated after this was computed.',
  'rectify.start.stale.pack': 'The question pack changed after this was computed.',
  'rectify.start.summary.none': 'Not computed yet.',
  'rectify.start.summary.empty': 'No time fits all the answers.',
  'rectify.start.summary.windows': '{n, plural, one {# window} other {# windows}}',
  'rectify.start.summary.days': '{n, plural, one {# day} other {# days}}',
  'rectify.start.summary.hours': '{hours} h a day',
  'rectify.start.summary.narrowest': 'narrowest {width}',
  'rectify.start.summary.line': '{windows}, {days}, {hours}.',
  'rectify.start.summary.lineNarrow': '{windows}, {days}, {hours}, {narrowest}.',
  'rectify.start.summary.conflicts':
    '{n, plural, one {# conflict between answers.} other {# conflicts between answers.}}',
  'rectify.start.summary.browser': 'Computed {when} in a browser.',
  'rectify.start.summary.server': 'Computed {when} on the server.',
  'rectify.start.width.minutes': '{n} min',
  'rectify.start.width.hours': '{n} h',
  'rectify.start.width.days': '{n, plural, one {# day} other {# days}}',
} as const;
