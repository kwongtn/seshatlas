// MRE (Reverse engineer) Questions screen (brief U4, docs/handoffs/mre-contracts.md section 9). Mechanics only (P2): which question is
// asked, why in arithmetic, what a field is called, what is missing. No sentence here says what an event, a house or a palace means,
// and none speaks to the reader or predicts. The question wording itself is pack data, not a catalog string.
export default {
  'rectify.q.title': 'Questions',
  'rectify.q.lead':
    'One question at a time, starting with the one that narrows the search most. Every question is optional. Skip, I don’t know and Prefer not to say have the same effect: the question is left out of the search.',
  'rectify.q.loadFailed': 'This case could not be opened.',
  'rectify.q.noPack':
    'No rectification question pack is installed, so there are no questions. A pack is chosen under Method packs in Settings.',
  'rectify.q.working': 'Working out the next question…',
  'rectify.q.engineless':
    'The search has no suggestion at the moment, so the questions follow the order of the pack. Answers are saved all the same.',
  'rectify.q.earlier':
    'These suggestions come from an earlier set of answers. They update after the next search.',
  'rectify.q.count':
    '{n, plural, one {# question suggested now} other {# questions suggested now}}',
  'rectify.q.none':
    'No question is suggested now. Each remaining question either narrows the search by a negligible amount or needs something that is not set yet.',
  'rectify.q.trimmed': 'More questions wait for a smaller date range.',
  'rectify.q.others': 'Other questions suggested now',
  'rectify.q.records.title': 'What would settle it',
  'rectify.q.records.lead':
    'If a written record of the birth exists, what it says can be entered here, with how exact it is.',
  'rectify.q.haveRecord': 'I have a document',

  // One question.
  'rectify.q.category':
    '{id, select, documents {Records} date {Date} time_of_day {Time of day} place {Place} chart_facts {Chart facts} circumstances {Circumstances of the birth} family {Family} events {Events} personality {Personality} other {{id}}}',
  'rectify.q.why.title': 'Why this is asked',
  'rectify.q.gain': 'Feasible time now: {from}. Expected after an answer: about {to}.',
  'rectify.q.measure':
    '{windows, plural, one {# window} other {# windows}}, {days, plural, one {# day} other {# days}}, {hours} h a day',
  'rectify.q.more': 'More about this question',
  'rectify.q.kind': 'What is known',
  'rectify.q.kindName':
    '{id, select, date_range {A date range} year_range {A range of years} age_now {Age now} other {{id}}}',
  'rectify.q.choose': 'Choose…',
  'rectify.q.precisionLabel': 'How exact is it',
  'rectify.q.precision':
    '{id, select, exact {To the minute} 5min {Within 5 minutes} 15min {Within 15 minutes} 60min {Within an hour} day {To the day} month {To the month} year {To the year} other {{id}}}',
  'rectify.q.confidenceLabel': 'How sure is the answer',
  'rectify.q.confidence':
    '{id, select, certain {Certain} think_so {I think so} guess {A guess} other {{id}}}',
  'rectify.q.confidenceHint':
    'Certain keeps only the stated value and its rounding. I think so keeps a wider margin. A guess only ranks; it never removes time.',
  'rectify.q.invalid':
    'This answer is incomplete or outside the allowed values. Check the fields above.',
  'rectify.q.save': 'Save answer',
  'rectify.q.leave.skipped': 'Skip',
  'rectify.q.leave.unknown': 'I don’t know',
  'rectify.q.leave.declined': 'Prefer not to say',
  'rectify.q.leaveHint':
    'The three have the same effect on the search: the question is left out. What was chosen is kept in the case and can be changed in Review.',

  // The fields of an answer.
  'rectify.q.field.choice': 'Answer',
  'rectify.q.field.ganzhi': 'Stem and branch',
  'rectify.q.field.branches': 'Hours that may apply',
  'rectify.q.field.branch': 'Animal (year branch)',
  'rectify.q.field.sign': 'Sign',
  'rectify.q.field.weekday': 'Weekday',
  'rectify.q.field.lunarYear': 'Lunar year',
  'rectify.q.field.lunarMonth': 'Lunar month',
  'rectify.q.field.lunarDay': 'Lunar day',
  'rectify.q.field.leap': 'Leap month',
  'rectify.q.field.years': 'Years',
  'rectify.q.field.months': 'Months',
  'rectify.q.field.days': 'Days',
  'rectify.q.field.clockFrom': 'Clock time',
  'rectify.q.field.clockTo': 'Until',
  'rectify.q.field.dateFrom': 'From',
  'rectify.q.field.dateTo': 'To',
  'rectify.q.field.yearFrom': 'From year',
  'rectify.q.field.yearTo': 'To year',
  'rectify.q.field.age': 'Age now, in years',
  'rectify.q.field.eventKind': 'Kind of event',
  'rectify.q.field.eventYear': 'Year',
  'rectify.q.field.eventMonth': 'Month',
  'rectify.q.field.eventDay': 'Day',
  'rectify.q.field.note': 'Note',
  'rectify.q.field.text': 'Text',
  'rectify.q.option':
    '{id, select, dark {Dark outside} light {Light outside} dawn_or_dusk {Dawn or dusk} other {{id}}}',
  'rectify.q.eventKind':
    '{id, select, marriage {Marriage} divorce {Divorce} child_birth {Birth of a child} bereavement {Bereavement} relocation {Move to another place} education {Education} career_start {Start of work} career_change {Change of work} illness_or_accident {Illness or accident} windfall_or_loss {Windfall or loss} other {{id}}}',
  'rectify.q.sign':
    '{id, select, aries {Aries} taurus {Taurus} gemini {Gemini} cancer {Cancer} leo {Leo} virgo {Virgo} libra {Libra} scorpio {Scorpio} sagittarius {Sagittarius} capricorn {Capricorn} aquarius {Aquarius} pisces {Pisces} other {{id}}}',
  'rectify.q.animal':
    '{id, select, rat {Rat} ox {Ox} tiger {Tiger} rabbit {Rabbit} dragon {Dragon} snake {Snake} horse {Horse} goat {Goat} monkey {Monkey} rooster {Rooster} dog {Dog} pig {Pig} other {{id}}}',

  // What is missing when there are no windows (the five states of plan 6.2).
  'rectify.q.low.title': 'What is missing',
  'rectify.q.low.ok': 'The answers so far give a range to search in.',
  'rectify.q.low.nothing': 'Nothing narrows the search yet, so there is no feasible time to count.',
  'rectify.q.low.time_axis_only':
    'Only the time of day is limited so far, to about {hours} h of 24 h. No date is limited, so no windows are listed.',
  'rectify.q.low.date_axis_only':
    'Only the date is limited so far, and not to a range. No windows are listed.',
  'rectify.q.low.no_range':
    'The answers so far need a date range to search in, and none is set. No windows are listed.',
  'rectify.q.low.missingLabel': 'Not set',
  'rectify.q.low.missing.range': 'A date range',
  'rectify.q.low.missing.place': 'A birth place',
  'rectify.q.low.missing.gender': 'Gender',
  'rectify.q.low.bounding': 'An answer to one of these questions bounds the search:',
  'rectify.q.low.setup': 'Set a date range in Set-up',
} as const;
