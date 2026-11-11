// MRE (Reverse engineer) shared area: the words the screens of the section share (docs/handoffs/mre-contracts.md section 9).
// U0a writes the saved status, the meter, the caveat and `rectify.compute.*` (U8 only uses those); U0b appends the tabs and the run words.
// Mechanics only (P2): where an answer was saved, how much time is left, what a result assumes, where a search runs.
export default {
  // Autosave status (SavedStatus). "Saving" is shown but not announced; "Saved" and the failure are.
  'rectify.saved.saving': 'Saving…',
  'rectify.saved.saved': 'Saved',
  'rectify.saved.failed': 'Not saved. What you typed is still on this page.',
  'rectify.saved.retry': 'Try again',

  // The remaining-uncertainty meter (Meter).
  'rectify.meter.title': 'Feasible time',
  'rectify.meter.before': 'Before',
  'rectify.meter.after': 'Now',
  'rectify.meter.windows': '{n, plural, one {# window} other {# windows}}',
  'rectify.meter.days': '{n, plural, one {# day} other {# days}}',
  'rectify.meter.hours': '{hours} h a day',
  'rectify.meter.none': 'Nothing has been computed yet.',
  'rectify.meter.empty': 'No time is left that fits all these answers.',
  'rectify.meter.left': 'About {percent}% of the time is left.',
  'rectify.meter.leftTiny': 'Less than 1% of the time is left.',
  'rectify.meter.summary':
    'From {fromWindows}, {fromDays}, {fromHours}, to {toWindows}, {toDays}, {toHours}.',
  'rectify.meter.summaryOnly': '{windows}, {days}, {hours}.',

  // What a result is and is not (CaveatNote).
  'rectify.caveat.title': 'What this can and cannot do',
  'rectify.caveat.windows':
    'It narrows the possible birth times from the facts you give and lists windows of time, never one certain minute.',
  'rectify.caveat.more': 'More about the limits',
  'rectify.caveat.place':
    'It cannot find where someone was born. The place is something you enter, and it only narrows the search.',
  'rectify.caveat.memory':
    'A result is only as reliable as the answers. A wrong answer can remove the true time, so answers that cannot all be true together are named.',
  'rectify.caveat.civil':
    'Clock rules of the past differ by place and year. You can try several, and each window says which one it assumes.',

  // The compute switch (U8 mounts it in Settings). Honest about what stays on the server.
  'rectify.compute.title': 'Heavy searches',
  'rectify.compute.switch': 'Run heavy searches on the server',
  'rectify.compute.hint':
    'Searches run in this browser first. With this on, the server also does the work the browser cannot do, such as anything that needs the Swiss ephemeris. With it off, those parts are listed as unavailable.',
  'rectify.compute.available': 'Server compute is available.',
  'rectify.compute.unavailable': 'Server compute is not available here.',
  'rectify.compute.locked':
    'The operator of this server has turned server compute off. Your choice is kept, but it has no effect until the operator turns it on.',
  'rectify.compute.limit.seconds':
    'Each search may run up to {n, plural, one {# second} other {# seconds}} on the server.',
  'rectify.compute.limit.perDay':
    'Up to {n, plural, one {# server search} other {# server searches}} a day.',
  'rectify.compute.limit.concurrent':
    'At most {n, plural, one {# search} other {# searches}} at once.',
  'rectify.compute.privacy':
    'A search in the browser sends nothing about itself to the server’s compute path or its logs. The saved case, with your answers and notes, lives on the server either way.',
  // Settings: the questions come from a method pack, chosen in Method packs (U8, ComputeSection).
  'rectify.packs.pointer':
    'The questions come from the rectification pack. Choose the pack in use under Method packs.',
} as const;
