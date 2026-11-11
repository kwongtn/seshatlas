// MRE (Reverse engineer) Set-up screen words (docs/handoffs/mre-contracts.md section 9). Mechanics only (P2): what is searched, where a
// number came from, what a choice costs. Nothing here says what a date, a place or a convention means for a person.
export default {
  'rectify.setup.title': 'Set-up',
  'rectify.setup.lead':
    'Everything on this page is optional. Each setting changes what is searched, and nothing is looked up on its own.',
  'rectify.setup.loadFailed': 'This case could not be loaded.',

  // Date range
  'rectify.setup.range.title': 'Date range',
  'rectify.setup.range.lead':
    'The days to search. Without a range nothing bounds the search; the Candidates screen then offers the whole span measured here, {from} to {to}.',
  'rectify.setup.range.calendar': 'Enter the range as',
  'rectify.setup.range.solar': 'Solar dates',
  'rectify.setup.range.lunar': 'Lunar dates (农历)',
  'rectify.setup.range.from': 'From',
  'rectify.setup.range.to': 'To',
  'rectify.setup.range.start': 'Start of the range',
  'rectify.setup.range.end': 'End of the range',
  'rectify.setup.range.lunarYear': 'Lunar year',
  'rectify.setup.range.lunarYearHint': '{from} to {to}',
  'rectify.setup.range.lunarYearBad': 'A whole year from {from} to {to}.',
  'rectify.setup.range.lunarMonth': 'Month',
  'rectify.setup.range.lunarDay': 'Day',
  'rectify.setup.range.leap': 'Leap month',
  'rectify.setup.range.solarIs': 'Solar date: {date}',
  'rectify.setup.range.checking': 'Converting…',
  'rectify.setup.range.missing': 'The lunar calendar has no such day.',
  'rectify.setup.range.failed': 'The date could not be converted. Change it or try again.',
  'rectify.setup.range.outside': 'Dates must be from {from} to {to}.',
  'rectify.setup.range.order': 'The end must not be before the start.',
  'rectify.setup.range.whole': 'Use the whole span, {from} to {to}',
  'rectify.setup.range.clear': 'Remove the range',
  'rectify.setup.range.none': 'No range is set.',
  'rectify.setup.range.inUse':
    'Searching {from} to {to} (solar dates): {days, plural, one {# day} other {# days}}, about {years} years.',
  'rectify.setup.range.over20':
    'This range is over {years} years. A longer range takes longer to search; the estimate is shown before anything runs.',
  'rectify.setup.range.over60':
    'This range is over {years} years. The four pillars repeat about every 60 years, so one set of pillars can fit two different days. A search this long asks for a confirmation first, whatever the estimate says.',

  // Places
  'rectify.setup.places.title': 'Places',
  'rectify.setup.places.lead':
    'Up to {n} places where the birth may have happened. They are typed in: nothing is looked up from a name. A place matters only for answers about the sun and the angles, and for local mean time.',
  'rectify.setup.places.none':
    'No place is set. Clocks are then read as UTC+8, and questions about the sun and the angles are left out.',
  'rectify.setup.places.item': 'Place {n}',
  'rectify.setup.places.name': 'Name',
  'rectify.setup.places.lat': 'Latitude',
  'rectify.setup.places.latHint': 'Degrees, north is positive.',
  'rectify.setup.places.lon': 'Longitude',
  'rectify.setup.places.lonHint': 'Degrees, east is positive.',
  'rectify.setup.places.tz': 'Time zone',
  'rectify.setup.places.tzHint': 'The zone the place had at the time.',
  'rectify.setup.places.add': 'Add a place',
  'rectify.setup.places.remove': 'Remove place {n}',
  'rectify.setup.places.removeShort': 'Remove',
  'rectify.setup.places.max': 'That is the most places a case can hold ({n}).',
  'rectify.setup.places.pending':
    'Not saved yet. Places are saved together once every place has a latitude, a longitude and a time zone.',
  'rectify.setup.places.errLat': 'A number from -90 to 90.',
  'rectify.setup.places.errLon': 'A number from -180 to 180.',
  'rectify.setup.places.errTz': 'Choose a time zone from the list.',

  // Gender
  'rectify.setup.gender.title': 'Gender',
  'rectify.setup.gender.female': 'Female',
  'rectify.setup.gender.male': 'Male',
  'rectify.setup.gender.unknown': 'Not known',
  'rectify.setup.gender.hint':
    'It only changes the 起运 step of the four pillars. If it is not known, both are tried.',

  // Clock rules
  'rectify.setup.civil.title': 'Clock rules to try',
  'rectify.setup.civil.lead':
    'The clock people read in the past may not match today’s time-zone data. Each rule that is ticked is searched, and every window says which one it assumes.',
  'rectify.setup.civil.tz': 'The time-zone rule of the place on that date',
  'rectify.setup.civil.lmt': 'Local mean time (longitude × 4 minutes)',
  'rectify.setup.civil.lmtNeedsPlace':
    'This needs a place. Until one is set it is left out of the search.',
  'rectify.setup.civil.minutes': 'Fixed offset {n}, minutes east of UTC',
  'rectify.setup.civil.minutesHint': 'That is {utc}.',
  'rectify.setup.civil.errMinutes': 'A whole number from -840 to 840.',
  'rectify.setup.civil.addOffset': 'Add a fixed offset',
  'rectify.setup.civil.removeOffset': 'Remove fixed offset {n}',
  'rectify.setup.civil.removeShort': 'Remove',
  'rectify.setup.civil.last': 'At least one rule stays ticked.',

  // Pillar conventions
  'rectify.setup.schools.title': 'Pillar conventions to try',
  'rectify.setup.schools.lead':
    'Schools differ on a few points of the four pillars. Each convention that is ticked is searched, and every window says which one fits.',
  'rectify.setup.schools.zi.next': 'late 子时 (23:00 to 24:00) belongs to the next day',
  'rectify.setup.schools.zi.same': 'late 子时 belongs to the same day',
  'rectify.setup.schools.solar.true': 'true solar time',
  'rectify.setup.schools.solar.clock': 'clock time',
  'rectify.setup.schools.year.lichun': 'the year turns at 立春',
  'rectify.setup.schools.year.newYear': 'the year turns at 正月初一',
  'rectify.setup.schools.conventions': '{zi}; {solar}; {year}',
  'rectify.setup.schools.custom': 'Set on this case, not from the pack',
  'rectify.setup.schools.noPack':
    'No rectification pack is installed, so there are no presets to choose from. The conventions already set on this case are listed.',
  'rectify.setup.schools.packFailed':
    'The pack could not be loaded, so its presets are not shown. The conventions already set on this case are listed.',
  'rectify.setup.schools.last': 'At least one convention stays ticked.',
  'rectify.setup.schools.max': 'At most {n} conventions.',
  'rectify.setup.schools.source': 'Presets from the pack {name}.',

  // Where searches run
  'rectify.setup.runner.title': 'Where searches run',
  'rectify.setup.runner.label': 'Order',
  'rectify.setup.runner.hint':
    'The first one that can do the work is used. Work that only the server can do is listed as unavailable when the server is switched off.',
  'rectify.setup.runner.browser-server': 'This browser first, then the server',
  'rectify.setup.runner.server-browser': 'The server first, then this browser',
  'rectify.setup.runner.browser': 'This browser only',
  'rectify.setup.runner.server': 'The server only',
  'rectify.setup.runner.offOperator':
    'Server compute is switched off by the operator of this server.',
  'rectify.setup.runner.offPerson': 'Server compute is switched off in Settings.',
} as const;
