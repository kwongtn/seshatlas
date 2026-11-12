// MRE (Reverse engineer) Candidates screen words (docs/handoffs/mre-contracts.md section 9). Mechanics only (P2): how many windows are
// left, how wide, which answers held, what was found to disagree. Nothing here says what a time, a pillar or an event implies.
export default {
  'rectify.cand.title': 'Candidates',
  'rectify.cand.lead':
    'The stretches of time that fit all the answers given, from the last search. They are not ranked by likelihood.',
  'rectify.cand.loadFailed': 'This case could not be loaded.',
  'rectify.cand.none.title': 'No search result yet',
  'rectify.cand.none.body':
    'A result appears here once a search has run. The run panel above says where it runs and what it costs.',
  'rectify.cand.older':
    'These windows come from earlier answers or settings. Choosing and adopting wait for a new search.',
  'rectify.cand.goQuestions': 'Go to Questions',

  // Headline
  'rectify.cand.windows.title': 'Windows left',
  'rectify.cand.headline':
    '{n, plural, one {# window} other {# windows}}; narrowest {narrow}, widest {wide}.',
  'rectify.cand.empty': 'No window fits all the answers given.',
  'rectify.cand.trimmed':
    'The list holds the first {listed} of {total} windows; the narrowest and the widest are among these.',
  'rectify.cand.dur.d': '{n} d',
  'rectify.cand.dur.h': '{n} h',
  'rectify.cand.dur.m': '{n} min',
  'rectify.cand.dur.s': '{n} s',
  'rectify.cand.dur.ms': '{n} ms',

  // Too little input
  'rectify.cand.low.title': 'The search is not bounded yet',
  'rectify.cand.low.missing': 'Not given: {list}.',
  'rectify.cand.low.range': 'a date range',
  'rectify.cand.low.place': 'a place',
  'rectify.cand.low.gender': 'a gender',
  'rectify.cand.low.bounding': 'Answers that would bound it, cheapest first:',
  'rectify.cand.low.setup': 'Go to Set-up',

  // Conflicts
  'rectify.cand.conflicts.title': 'Answers that disagree',
  'rectify.cand.conflicts.lead':
    'Each set below cannot all be true together. Ignoring an answer keeps it and skips it in the search.',
  'rectify.cand.conflicts.review': 'Review all answers',
  'rectify.cand.conflict.title': 'Set {n}',
  'rectify.cand.conflict.ignore': 'Ignore',
  'rectify.cand.conflict.ignoreOf': 'Ignore the answer: {answer}',
  'rectify.cand.conflict.useAgain': 'Use again',
  'rectify.cand.conflict.useAgainOf': 'Use again: {answer}',
  'rectify.cand.conflict.ignored': 'Ignored',
  'rectify.cand.conflict.causes': 'Causes the search could test: {list}.',
  'rectify.cand.cause.memory': 'a remembered answer',
  'rectify.cand.cause.civil_time_rule': 'the clock rule',
  'rectify.cand.cause.school': 'a pillar convention',

  // The list
  'rectify.cand.list.title': 'Windows',
  'rectify.cand.list.more': 'Show more ({shown} of {total} shown)',
  'rectify.cand.row.head': '{date}, {width} wide',
  'rectify.cand.row.selected': 'Selected',
  'rectify.cand.row.clocks': 'Local clock of this window',
  'rectify.cand.row.schools': 'Conventions that fit: {names}.',
  'rectify.cand.row.genders': 'Fits as: {names}.',
  'rectify.cand.row.held': '{n, plural, one {# answer held} other {# answers held}}',
  'rectify.cand.row.select': 'Select this window',
  'rectify.cand.row.adopt': 'Adopt this window',
  'rectify.cand.row.compare': 'Compare',
  'rectify.cand.civil.tz': 'Time-zone rule',
  'rectify.cand.civil.lmt': 'Local mean time',
  'rectify.cand.civil.offset': 'Fixed offset {utc}',
  'rectify.cand.clock': '{from} to {to}',
  'rectify.cand.gender.female': 'female',
  'rectify.cand.gender.male': 'male',

  // Selection and adopt
  'rectify.cand.selection.line': 'Selected window: {from} to {to}',
  'rectify.cand.selection.clear': 'Clear the selection',
  'rectify.cand.adopted.title': 'Adopted',

  // Compare
  'rectify.cand.compare.title': 'Compare windows',
  'rectify.cand.compare.pick': 'Tick Compare on two or three windows, up to {max}.',

  // Settle, unused, soft
  'rectify.cand.settle.title': 'What would settle it',
  'rectify.cand.settle.lead':
    'Records that, if found, cut the feasible time the most. The search cannot ask for them; the Questions step takes the answer.',
  'rectify.cand.unused.title': 'Answers not used by this search',
  'rectify.cand.unused.row': '{name}: {reason} It needs {need}.',
  'rectify.cand.soft.title': 'Soft evidence',

  // Order by support (MRE.6 B3). A count of rules held out of rules tried, never a probability; the same windows in either order.
  'rectify.cand.sort.label': 'Order of the windows',
  'rectify.cand.sort.support': 'By support',
  'rectify.cand.sort.time': 'By time',
  'rectify.cand.support.headline':
    '{n, plural, one {# window} other {# windows}}. Highest support: {label}, rules held {held} of {tried} tried; windows of the same width shifted in steps of 20 minutes held between {low} and {high}.',
  'rectify.cand.support.headlineAlone':
    '{n, plural, one {# window} other {# windows}}. Highest support: {label}, rules held {held} of {tried} tried; no shifted window of the same width could be counted.',
  'rectify.cand.support.same':
    '{n, plural, one {# window} other {# windows}}. The {counted} windows with a count held the same share of the rules tried, so no window has the highest support and the order by support is the order by time.',
  'rectify.cand.support.tied':
    '{n, plural, one {# other window held the same share.} other {# other windows held the same share.}}',
  'rectify.cand.support.heldOf': '{held} of {tried}',
  'rectify.cand.support.above':
    'Above the control: the shifted windows held a smaller share of the rules in all {counted} cases.',
  'rectify.cand.support.notAbove':
    'Not above the control: the shifted windows held the same rules at least as often in {asOften} of {counted} cases.',
  'rectify.cand.support.badge': 'Highest support',
  'rectify.cand.support.held': 'Rules held: {held} of {tried} tried',
  'rectify.cand.support.noneTried': 'No rule was tried for this window.',
  'rectify.cand.support.older':
    'These counts were made for earlier settings or answers; the order can change after the next count.',

  // Rules for one window: the pack, the source and the outcome, worded from pack data (P2).
  'rectify.cand.rules.title': 'Rules for this window',
  'rectify.cand.rules.event': '{label}: {date}',
  'rectify.cand.rules.item': '{technique}, {rule}',
  'rectify.cand.rules.line': 'Rule of pack “{pack}” (source {source}): {state}',
  'rectify.cand.rules.held': 'held',
  'rectify.cand.rules.notHeld': 'not held',
  'rectify.cand.rules.some': 'held in {held} of {tried} variants',
  'rectify.cand.rules.counted': 'counted',
  'rectify.cand.rules.countedNote':
    'This result was made before it listed the rules that held. It holds one count for this window, {held} of {tried}, so each line says counted.',
  'rectify.cand.rules.noneTried': 'No rule was tried for this window, so there is no line to list.',

  // No count yet: why, and where dated events are entered.
  'rectify.cand.events.none':
    'No dated event has been entered. Dated events let the windows be ordered by support, a count of the rules of the pack that held.',
  'rectify.cand.events.link': 'Open Life events',
  'rectify.cand.events.off':
    'Soft techniques are off for this case. With them on, dated events let the windows be ordered by support.',
} as const;
