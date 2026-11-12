// MRE (Reverse engineer) Life events step (brief B1, docs/handoffs/mre-contracts.md sections 9, 11.2 and 16). Mechanics only (P2): what an
// entry is compared with, what is stored and where, what a field is called. No sentence here says what an event means, none speaks to the
// reader and none predicts. The wording of each kind of event is pack data, not a catalog string.
export default {
  'rectify.ev.title': 'Life events',
  'rectify.ev.lead':
    'Dated events from the life of the person the case is about can be entered here, several of each kind. Every kind and every entry is optional.',
  'rectify.ev.loadFailed': 'This case could not be opened.',
  'rectify.ev.noPack':
    'No rectification question pack is installed, so there are no kinds of event to list. A pack is chosen under Method packs in Settings.',
  'rectify.ev.noKinds':
    'The pack in use has no event questions, so there is nothing to enter here.',

  // What the step does, and what is kept.
  'rectify.ev.how.title': 'How entries are used',
  'rectify.ev.how.arithmetic':
    'Each dated event is compared with the pack’s rules for each candidate window, and the count of rules that hold is shown. Events only re-order the windows and never remove one. The techniques are not validated.',
  'rectify.ev.how.guess': 'An entry marked as a guess is kept in the case but is not compared.',
  'rectify.ev.how.private':
    'Life events are sensitive. They stay on this server, in its database. They appear in no export, bundle, clipboard copy or MCP tool, and deleting the case permanently deletes them.',
  'rectify.ev.how.leave':
    'Skip, I don’t know and Prefer not to say have the same effect: nothing is compared for that kind.',
  'rectify.ev.softOff':
    'Soft techniques are off for this case, so entries are saved but not compared yet. They are switched on in Set-up.',
  'rectify.ev.softOffLink': 'Open Set-up',

  // The running line, in a polite live region.
  'rectify.ev.count': '{n, plural, one {# event entered} other {# events entered}}',
  'rectify.ev.removed': 'Entry removed.',
  'rectify.ev.undo': 'Undo',

  // One kind of event.
  'rectify.ev.add': 'Add an entry',
  'rectify.ev.addNamed': 'Add an entry: {what}',
  'rectify.ev.edit': 'Edit',
  'rectify.ev.editNamed': 'Edit entry {n}: {what}',
  'rectify.ev.remove': 'Remove',
  'rectify.ev.removeNamed': 'Remove entry {n}: {what}',
  'rectify.ev.full':
    '{n, plural, one {At most # entry for this kind.} other {At most # entries for this kind.}}',
  'rectify.ev.entry': '{date} · {exact} · {sure}',
  'rectify.ev.leaveNamed':
    '{state, select, skipped {Skip} unknown {I don’t know} declined {Prefer not to say} other {{state}}}: {what}',
  'rectify.ev.leave.skipped': 'Skip',
  'rectify.ev.leave.unknown': 'I don’t know',
  'rectify.ev.leave.declined': 'Prefer not to say',
  'rectify.ev.left':
    '{state, select, skipped {Skipped.} unknown {Marked “I don’t know”.} declined {Marked “Prefer not to say”.} other {{state}}} Nothing is compared for this kind.',
  'rectify.ev.reopen': 'Enter dates after all',
  'rectify.ev.reopenNamed': 'Enter dates after all: {what}',

  // The form of one entry.
  'rectify.ev.form.new': 'New entry',
  'rectify.ev.form.edit': 'Entry {n}',
  'rectify.ev.field.precision': 'How exact is the date',
  'rectify.ev.precision':
    '{id, select, year {To the year} month {To the month} day {To the day} unsure {Not sure} other {{id}}}',
  'rectify.ev.precisionHint':
    'Year, month and day compare the date to that length. Not sure compares it to the year, whatever else is typed.',
  'rectify.ev.field.year': 'Year',
  'rectify.ev.field.month': 'Month (1 to 12)',
  'rectify.ev.field.day': 'Day',
  'rectify.ev.field.confidence': 'How sure is the date',
  'rectify.ev.confidence':
    '{id, select, certain {Certain} think_so {I think so} guess {A guess} other {{id}}}',
  'rectify.ev.confidenceHint': 'A guess is kept in the case but is not compared.',
  'rectify.ev.field.note': 'Note',
  'rectify.ev.noteHint': 'Optional, up to 200 characters. No names are needed.',
  'rectify.ev.save': 'Save entry',
  'rectify.ev.cancel': 'Cancel',
  'rectify.ev.invalid':
    'This date is incomplete or cannot exist. The year is from 1850 to 2100. Check the fields above.',

  // A link from the Questions step.
  'rectify.ev.link': 'Add life events',
} as const;
