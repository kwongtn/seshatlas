// MRE (Reverse engineer) Adopt: the dialog that writes a chosen time into a person's birth data, its Restore, and the reliability
// grade on the person page (docs/handoffs/mre-contracts.md section 9, brief U7). Mechanics only (P2): what is written, where it
// goes, what it replaces. Nothing here says what a time or a grade means for the person.
export default {
  'rectify.adopt.title': 'Adopt this window',
  'rectify.adopt.intro':
    'This writes one birth time into the birth data of {name}. Nothing is written until you press the button at the bottom.',
  'rectify.adopt.loading': 'Reading the birth data of the person…',
  'rectify.adopt.loadFailed': 'The person could not be read. Close this and try again.',
  'rectify.adopt.noPerson':
    'This case is not linked to a person, so there is nothing to write to. Link a person to the case first.',

  // The time
  'rectify.adopt.window': 'The window',
  'rectify.adopt.windowValue': 'From {from} up to {to} (not included), in {tz}',
  'rectify.adopt.when': 'The time to write',
  'rectify.adopt.date': 'Date',
  'rectify.adopt.time': 'Time',
  'rectify.adopt.timeNote': 'A time inside the window, not a measured time.',
  'rectify.adopt.timeInvalid': 'Enter a date and a time.',
  'rectify.adopt.timeOutside':
    'Pick a time inside the window: from {from} up to {to} (not included).',

  // Zone and place
  'rectify.adopt.placeTitle': 'Time zone and place',
  'rectify.adopt.noPlace': 'This case has no place, so no zone or place is written.',
  'rectify.adopt.placePick': 'Place of this case',
  'rectify.adopt.placeUnnamed': 'Place {n}',
  'rectify.adopt.writeTz': 'Also write the time zone {tz}',
  'rectify.adopt.writeTzHint': 'Without the tick the time zone of the person stays as it is.',
  'rectify.adopt.writeLocation': 'Also write the place',
  'rectify.adopt.writeLocationHint':
    'Its name and coordinates. Without the tick the place of the person stays as it is.',

  // What will be written, and what it replaces
  'rectify.adopt.writes': 'What will be written',
  'rectify.adopt.w.datetime': 'Birth time: {when}',
  'rectify.adopt.w.tz.place': 'Time zone: {tz} (from the place you ticked)',
  'rectify.adopt.w.tz.kept': 'Time zone: {tz} (the one the person already has)',
  'rectify.adopt.w.tz.owner':
    'Time zone: {tz} (your own zone from Settings, because the person has no birth data yet)',
  'rectify.adopt.w.location.place': 'Place: {place}',
  'rectify.adopt.w.location.kept': 'Place: unchanged ({place})',
  'rectify.adopt.w.location.none': 'Place: none written',
  'rectify.adopt.w.timeKnown': 'How well the time is known: approximate (never exact)',
  'rectify.adopt.w.reliability': 'Reliability grade: C',
  'rectify.adopt.w.source': 'Source: {source}',
  'rectify.adopt.current': 'What is there now',
  'rectify.adopt.currentNone': 'The person has no birth data. Nothing is replaced.',
  'rectify.adopt.currentValue': '{when}, time known: {known}',
  'rectify.adopt.currentGrade': 'grade {grade}',
  'rectify.adopt.kept': 'The previous value is kept with this case. You can restore it.',
  'rectify.adopt.tk.exact': 'exact',
  'rectify.adopt.tk.approximate': 'approximate',
  'rectify.adopt.tk.date_only': 'date only',
  'rectify.adopt.tk.unknown': 'unknown',

  // A documented value
  'rectify.adopt.documented':
    'The birth data of this person is documented, so adopting replaces a documented value.',
  'rectify.adopt.documentedExact': 'The time is marked exact.',
  'rectify.adopt.documentedGrade': 'The data is graded {grade}.',
  'rectify.adopt.codeLead': 'To go on, type this code:',
  'rectify.adopt.confirm': 'Type the code to replace the documented value',
  'rectify.adopt.mismatch': 'That is not the code.',
  'rectify.adopt.submit': 'Adopt this time',
  'rectify.adopt.submitReplace': 'Replace the documented value',

  // The result and Restore
  'rectify.adopt.done': 'Adopted. The birth time of {name} is now {when}, approximate, grade C.',
  'rectify.adopt.doneSource': 'Source written: {source}',
  'rectify.adopt.restore.button': 'Restore the previous value',
  'rectify.adopt.restore.confirm':
    'This puts back the birth data the person had before the adoption. It also overwrites any change made to the birth data since.',
  'rectify.adopt.restore.yes': 'Restore',
  'rectify.adopt.restore.no': 'Keep the adopted time',
  'rectify.adopt.restore.done':
    'Restored. The birth data of the person is back as it was before the adoption.',
  'rectify.adopt.restore.value': 'Birth data now: {when}.',
  'rectify.adopt.restore.empty': 'The person has no birth data again.',
  'rectify.adopt.restore.nothing': 'There is no adoption to restore.',

  // The reliability grade on the person page and in the birth form (read only there)
  'rectify.adopt.grade.title': 'Reliability grade',
  'rectify.adopt.grade.AA': 'documented (certificate, hospital or family record)',
  'rectify.adopt.grade.A': 'from the person or a relative, from memory',
  'rectify.adopt.grade.B': 'from a biography or an unsourced quote',
  'rectify.adopt.grade.C': 'caution; this is also the grade of a time found by Reverse engineer',
  'rectify.adopt.grade.DD': 'conflicting sources',
  'rectify.adopt.grade.X': 'time unknown',
  'rectify.adopt.grade.XX': 'date doubtful',
  'rectify.adopt.grade.rectified':
    'Written by Reverse engineer: a time chosen inside a window, not a measured time.',
  'rectify.adopt.grade.kept': 'Editing the birth data keeps this grade and the source above.',
} as const;
