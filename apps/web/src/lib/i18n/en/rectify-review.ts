// MRE (Reverse engineer) Review screen words (docs/handoffs/mre-contracts.md section 9). Mechanics only (P2): what was answered, what each
// answer did to the last search, where a number came from. Nothing here says what a date, a sign, an event or a pillar means. Wording is
// impersonal on purpose (no second person, nothing predictive): the case may be about the owner or about someone else.
export default {
  'rectify.review.title': 'Review',
  'rectify.review.lead':
    'Every answer of this case, by group. An answer can be changed, cleared, skipped or ignored here, and a change can be undone for up to five steps. The audit beside each answer says what it did in the last search.',
  'rectify.review.loadFailed': 'This case could not be loaded.',
  'rectify.review.empty.title': 'No answers yet',
  'rectify.review.empty.body': 'Answers appear here as they are given on the Questions screen.',
  'rectify.review.empty.go': 'Go to Questions',
  'rectify.review.said':
    '{what, select, cleared {Cleared} skipped {Skipped} ignored {Now ignored} unignored {No longer ignored} undone {Change undone} saved {Answer changed} other {Done}}: {question}',

  // Groups: the category of the question in the pack. "Answers" is used while the pack is not loaded.
  'rectify.review.cat.documents': 'Documents',
  'rectify.review.cat.date': 'Date',
  'rectify.review.cat.time_of_day': 'Time of day',
  'rectify.review.cat.place': 'Place',
  'rectify.review.cat.chart_facts': 'Chart facts',
  'rectify.review.cat.circumstances': 'Circumstances',
  'rectify.review.cat.family': 'Family',
  'rectify.review.cat.events': 'Dated events',
  'rectify.review.cat.personality': 'Personality',
  'rectify.review.cat.unknown': 'Not in this pack',
  'rectify.review.cat.other': 'Answers',
  'rectify.review.cat.unknownNote':
    'The pack in use has no question with these ids. The answers are kept as they are.',

  // The state of an answer that has no value, and the ignore flag.
  'rectify.review.state.skipped': 'Skipped',
  'rectify.review.state.unknown': 'Marked as not known',
  'rectify.review.state.declined': 'Declined to say',
  'rectify.review.state.cleared': 'Cleared',
  'rectify.review.state.ignored': 'Ignored',

  // Actions. The button name for assistive technology is "{action}: {question}".
  'rectify.review.action.edit': 'Edit',
  'rectify.review.action.answer': 'Answer',
  'rectify.review.action.clear': 'Clear',
  'rectify.review.action.skip': 'Skip',
  'rectify.review.action.ignore': 'Ignore',
  'rectify.review.action.unignore': 'Stop ignoring',
  'rectify.review.action.undo': 'Undo',
  'rectify.review.action.name': '{action}: {question}',

  // What an answer holds, in words.
  'rectify.review.v.sep': ', ',
  'rectify.review.v.span': '{from} to {to}',
  'rectify.review.v.branch': '{animal} ({char})',
  'rectify.review.v.lunarY':
    'Lunar year {year}, month {month}{leap, select, yes { (leap month)} other {}}, day {day}',
  'rectify.review.v.lunar':
    'Lunar month {month}{leap, select, yes { (leap month)} other {}}, day {day}',
  'rectify.review.v.yun':
    '{years, plural, one {# year} other {# years}}, {months, plural, one {# month} other {# months}}, {days, plural, one {# day} other {# days}}',
  'rectify.review.v.age': '{years, plural, one {# year} other {# years}} old on {date}',
  'rectify.review.v.event': '{category}, {date}',
  'rectify.review.v.eventNote': '{category}, {date}. Note: {note}',
  'rectify.review.opt':
    '{o, select, dark {Dark} light {Light} dawn_or_dusk {Dawn or dusk} other {{o}}}',
  'rectify.review.sign':
    '{n, select, 0 {Aries} 1 {Taurus} 2 {Gemini} 3 {Cancer} 4 {Leo} 5 {Virgo} 6 {Libra} 7 {Scorpio} 8 {Sagittarius} 9 {Capricorn} 10 {Aquarius} 11 {Pisces} other {{n}}}',
  'rectify.review.weekday':
    '{n, select, 0 {Sunday} 1 {Monday} 2 {Tuesday} 3 {Wednesday} 4 {Thursday} 5 {Friday} 6 {Saturday} other {{n}}}',
  'rectify.review.animal':
    '{n, select, 0 {Rat} 1 {Ox} 2 {Tiger} 3 {Rabbit} 4 {Dragon} 5 {Snake} 6 {Horse} 7 {Goat} 8 {Monkey} 9 {Rooster} 10 {Dog} 11 {Pig} other {{n}}}',
  'rectify.review.event':
    '{c, select, marriage {Marriage} divorce {Divorce} child_birth {Birth of a child} bereavement {Bereavement} relocation {Relocation} education {Education} career_start {Start of a career} career_change {Change of career} illness_or_accident {Illness or accident} windfall_or_loss {Windfall or loss} other {{c}}}',
  'rectify.review.prec':
    '{p, select, exact {Exact} 5min {Within 5 minutes} 15min {Within 15 minutes} 60min {Within 1 hour} day {To the day} month {To the month} year {To the year} other {{p}}}',
  'rectify.review.conf':
    '{c, select, certain {Certain} think_so {Think so} guess {Guess} other {{c}}}',
  'rectify.review.meta.precision': 'Precision: {p}',
  'rectify.review.meta.confidence': 'Confidence: {c}',

  // The editor of one answer.
  'rectify.review.edit.title': 'Change this answer',
  'rectify.review.edit.kind': 'Enter as',
  'rectify.review.edit.kindName':
    '{kind, select, date_range {A range of dates} year_range {A range of years} age_now {An age now} other {{kind}}}',
  'rectify.review.edit.option': 'Option',
  'rectify.review.edit.ganzhi': 'Stem and branch',
  'rectify.review.edit.branches': 'Hour branches',
  'rectify.review.edit.branch': 'Branch',
  'rectify.review.edit.sign': 'Sign',
  'rectify.review.edit.weekday': 'Weekday',
  'rectify.review.edit.lunarYear': 'Lunar year (optional)',
  'rectify.review.edit.lunarMonth': 'Month',
  'rectify.review.edit.lunarDay': 'Day',
  'rectify.review.edit.lunarLeap': 'Leap month',
  'rectify.review.edit.yunYears': 'Years',
  'rectify.review.edit.yunMonths': 'Months',
  'rectify.review.edit.yunDays': 'Days',
  'rectify.review.edit.from': 'From',
  'rectify.review.edit.to': 'To',
  'rectify.review.edit.toOptional': 'To (optional)',
  'rectify.review.edit.fromYear': 'From year',
  'rectify.review.edit.toYear': 'To year',
  'rectify.review.edit.age': 'Age in years',
  'rectify.review.edit.asOf': 'On the day',
  'rectify.review.edit.eventKind': 'Kind of event',
  'rectify.review.edit.eventDate': 'Date',
  'rectify.review.edit.eventDateHint':
    'The year, the year and month, or the full day: YYYY, YYYY-MM or YYYY-MM-DD.',
  'rectify.review.edit.eventNote': 'Note (optional)',
  'rectify.review.edit.text': 'Text',
  'rectify.review.edit.precision': 'Precision',
  'rectify.review.edit.notStated': 'Not stated',
  'rectify.review.edit.confidence': 'Confidence',
  'rectify.review.edit.save': 'Save',
  'rectify.review.edit.cancel': 'Cancel',
  'rectify.review.edit.invalid': 'Some values are missing or outside their range.',
  'rectify.review.edit.order': 'The end must not be before the start.',

  // The audit beside an answer: what it did in the last search.
  'rectify.review.audit.title': 'Audit',
  'rectify.review.audit.pruned':
    'Used to narrow the search: the feasible time went from {from} to {to}.',
  'rectify.review.audit.ranked': 'Used only to order the windows. It removed no time.',
  'rectify.review.audit.ignored':
    'Ignored by choice. The value is kept, and the search leaves it out.',
  'rectify.review.audit.noValue': 'No value was given, so this answer has no effect.',
  'rectify.review.audit.notYet': 'No search has finished yet.',
  'rectify.review.audit.notIn': 'Not in the last search.',
  'rectify.review.audit.guess':
    'Marked as a guess. A guess does not remove time, so it was not used to narrow the search.',
  'rectify.review.audit.noPlace': 'Needs a place, and none is set. It was not used.',
  'rectify.review.audit.polar':
    'The Ascendant is not defined above {lat} degrees of latitude, so this answer was not used.',
  'rectify.review.audit.valueRefused':
    'The value is not one this question can use, so it was not used.',
  'rectify.review.audit.noRule':
    'No ticked technique has a rule for this kind of event, so nothing was counted.',
  'rectify.review.audit.missingCap':
    'Needs a part that this search did not have, so it was not used.',
  'rectify.review.audit.unavailable':
    'Needs {cap}, which no search that can run here provides. It was left out, not replaced.',
  'rectify.review.audit.other': 'Not used (reason: {code}).',
  'rectify.review.cap':
    '{c, select, kernel.pillars {the pillar and calendar part} kernel.sun {the sunrise and sunset part} kernel.angles {the Ascendant and Midheaven part} civil.tz {the civil time zone data} chart.ziwei {the 紫微 chart part} ephemeris.astronomy {the astronomy-engine ephemeris} ephemeris.swiss {the Swiss Ephemeris} other {{c}}}',

  // The last search: where it ran and which parts it used.
  'rectify.review.last.title': 'Last search',
  'rectify.review.last.ran':
    'It ran {r, select, browser-worker {in this browser} server {on the server} other {{r}}}.',
  'rectify.review.last.used': 'Parts used: {list}.',
  'rectify.review.last.usedNone': 'No calendar, sun, angle or ephemeris part was needed.',
  'rectify.review.last.old': 'The answers have changed since this search.',

  // The live diff: the feasible time before and after the last change.
  'rectify.review.diff.title': 'Effect of the last change',
  'rectify.review.diff.standing': 'All answers together',
  'rectify.review.diff.same': 'The last change left the feasible time as it was.',
  'rectify.review.diff.updating': 'Searching again after the change…',
  'rectify.review.diff.soon': 'The search starts by itself in a moment.',
  'rectify.review.diff.button': 'Show the effect of this change',
  'rectify.review.diff.buttonHint':
    'The estimate for this search is above. It starts only when this button is pressed.',
  'rectify.review.diff.confirm':
    'This search is large. Start it from the run panel above, which asks for a confirmation first.',
  'rectify.review.diff.blocked': 'No search can start yet. The run panel above says why.',
  'rectify.review.diff.failed':
    'The last search did not finish. The answers can still be changed here.',
  'rectify.review.diff.previous': 'Result of the earlier search',
  'rectify.review.diff.none': 'Nothing has been computed yet.',

  // Measures in the audit sentences.
  'rectify.review.m.windows': '{n, plural, one {# window} other {# windows}}',
  'rectify.review.m.days': '{n, plural, one {# day} other {# days}}',
  'rectify.review.m.hours': '{hours} h a day',
  'rectify.review.m.all': '{windows}, {days}, {hours}',
} as const;
