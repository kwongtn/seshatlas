// The learners' section's controls kit (M8.5 L4). A lazy area: fetched only where the section is used, never by the first load.
// These words say how a control works and why it is off. They never say what a position, a layer or a relation means (P2).
export default {
  // The axis slider: a native range, a typed twin, step buttons.
  'learn.slider.label': '{name}, in {unit}, from {min} to {max}',
  'learn.slider.labelPlain': '{name}, from {min} to {max}',
  'learn.slider.twin': '{name}: type a value',
  'learn.slider.minus': 'Decrease {name} by {step}',
  'learn.slider.plus': 'Increase {name} by {step}',
  'learn.slider.help':
    'Arrow keys change the value by {step}. Page Up and Page Down change it by {page}. Home and End go to the ends of the range.',
  'learn.slider.play': 'Play',
  'learn.slider.pause': 'Pause',
  'learn.slider.playFor': 'Play {name}',
  'learn.slider.pauseFor': 'Pause {name}',
  'learn.slider.errorRead': 'That could not be read. Enter a value from {min} to {max}.',
  'learn.slider.errorRange': 'Enter a value from {min} to {max}.',

  // Step units.
  'learn.unit.decade': 'Decade',
  'learn.unit.year': 'Year',
  'learn.unit.month': 'Month',
  'learn.unit.day': 'Day',
  'learn.unit.shichen': 'Double-hour (时辰)',
  'learn.unit.slice10m': '10-minute slice (流分)',
  'learn.unit.slice50s': '50-second slice (流秒)',

  // The granularity selector and the extension toggle (plan 5.3, 5.4).
  'learn.gran.label': 'Step size',
  'learn.gran.extension': 'Show 流分 and 流秒',
  'learn.gran.extensionNote':
    'Not in common use: an extension by analogy, with no classical source. It shows how the rule repeats; it is not a claim that it is valid or invalid.',
  'learn.gran.unitOff': '{unit}: {reason}',

  // Why a control, a unit or a view is off. Each says what is missing or what the rule is.
  'learn.reason.needsFacts': 'This view needs: {facts}.',
  'learn.reason.needsHouseInputs':
    'Houses and angles need a birth date, a birth time, a birth place and a time zone.',
  'learn.reason.needsTime': 'Needs a birth time.',
  'learn.reason.needsPlaceAndTime': 'Needs a birth place and a birth time.',
  'learn.reason.zoneNeedsTime': 'A time zone matters only once a birth time is known.',
  'learn.reason.planetsGeocentric':
    'Planets are measured from the centre of the Earth, so the place changes nothing here.',
  'learn.reason.birthTimeUnknown':
    'A 紫微 chart needs the birth double-hour (时辰). None is guessed: enter a birth time or choose a double-hour.',
  'learn.reason.baziNoSlices':
    '八字 stops at the hour pillar: this app defines nothing finer for it.',
  'learn.fact.date': 'a birth date',
  'learn.fact.time': 'a birth time',
  'learn.fact.place': 'a birth place',
  'learn.fact.zone': 'a time zone',
  'learn.fact.gender': 'a gender',
  'learn.fact.shichen': 'a birth double-hour (时辰)',

  // The live clock.
  'learn.live.group': 'Scene clock',
  'learn.live.clock': 'Scene time',
  'learn.live.following': 'Following the clock',
  'learn.live.manual': 'Set by hand',
  'learn.live.paused': 'Paused',
  'learn.live.followNow': 'Follow now',
  'learn.live.pause': 'Pause',
  'learn.live.freeze': 'Freeze this moment',
  'learn.live.freezeHint':
    'Turns the live time into a fixed time, so a shared link opens at this moment.',
  'learn.live.read': 'Read the current state',

  // Reduced motion.
  'learn.motion.reduce': 'Reduce motion',
  'learn.motion.hint':
    'Changes apply at once, with no sweeps or fades. This switch overrides the system setting in either direction.',

  // The Western lab (M8.5 L5, ADR-0095). Mechanics only: where a body is, which control moved it, how the numbers were read. No word of meaning.
  'learn.west.title': 'Western lab',
  'learn.west.lead':
    'Move the date, the time, the time zone, the place or the house system and watch the chart change. Every number is calculated by the Swiss Ephemeris on the server; the browser only reads between its nodes.',
  'learn.west.sandbox':
    'A sandbox: {place} is an invented place and the chart belongs to nobody. Nothing done here is saved.',
  'learn.west.keys':
    'Each slider has a typed field and step buttons. Arrow keys move one step, Page Up and Page Down a larger step (named at each control), Home and End the ends of the range.',
  'learn.west.h.clocks': 'Clocks',
  'learn.west.h.controls': 'Controls',
  'learn.west.h.chart': 'Chart',
  'learn.west.h.readout': 'Readout',
  'learn.west.h.notes': 'Notes on this chart',

  // Clocks.
  'learn.west.clock.place': '{time} at {place}, {zone} ({offset})',
  'learn.west.clock.placeWhatIf': '{time} at {place}, fixed offset {offset}',
  'learn.west.clock.viewer': "{time} on this device's clock, {zone} ({offset})",
  'learn.west.clock.utc': 'The instant: {utc} UTC',
  'learn.west.clock.gap':
    'That clock reading does not exist here: the clock skipped it. The first minute after the gap is used.',
  'learn.west.clock.overlap': 'The clock showed that reading twice. The earlier one is used.',
  'learn.west.live.note':
    'The chart follows the clock on the minute. Taking hold of any control keeps it where it is put; Follow now returns.',

  // Controls.
  'learn.west.date': 'Date',
  'learn.west.date.unit': 'days',
  'learn.west.date.step': '1 day',
  'learn.west.date.page': '30 days',
  'learn.west.date.range':
    'The years 1000 to 3000 are computed. The first and the last day are left out so that every time zone stays inside the range.',
  'learn.west.date.clamped':
    'The date was moved to the nearest day that is computed (the years 1000 to 3000).',
  'learn.west.time': "Time of day on the place's clock",
  'learn.west.time.unit': 'minutes',
  'learn.west.time.step': '1 minute',
  'learn.west.time.page': '1 hour',
  'learn.west.time.value': "{time} on the place's clock",
  'learn.west.known': 'The birth time is known',
  'learn.west.known.off':
    "With only the date, the chart is read at 12:00 on the place's clock and has no place: planets only, no houses or angles.",
  'learn.west.zone': 'Time zone of the place',
  'learn.west.zone.explain':
    'Changing the time zone keeps the clock reading and moves the instant: the same time on the wall is a different moment of the sky.',
  'learn.west.whatIf': 'What-if UTC offset',
  'learn.west.whatIf.hint':
    "A teaching mode, not a place: a fixed offset replaces the zone's rules. The clock reading stays and the instant moves.",
  'learn.west.offset': 'UTC offset',
  'learn.west.offset.unit': 'hours',
  'learn.west.offset.step': '15 minutes',
  'learn.west.offset.page': '1 hour',
  'learn.west.offset.value': 'UTC offset {offset}',
  'learn.west.lat': 'Latitude',
  'learn.west.lat.unit': 'degrees, north positive',
  'learn.west.lat.step': '0.1 degree',
  'learn.west.lat.page': '1 degree',
  'learn.west.lat.value': '{degrees} degrees {side}',
  'learn.west.lat.polar':
    'Beyond {limit} degrees north or south, Placidus and Koch are not defined and Porphyry is shown. The shaded part of the scale is that range.',
  'learn.west.lat.shade': 'Polar range, beyond {limit} degrees',
  'learn.west.lon': 'Longitude',
  'learn.west.lon.unit': 'degrees, east positive',
  'learn.west.lon.step': '0.1 degree',
  'learn.west.lon.page': '1 degree',
  'learn.west.lon.value': '{degrees} degrees {side}',
  'learn.west.lon.explain':
    'A degree of longitude is 4 minutes of time. It moves the sidereal time, so the Ascendant and the houses move; the planets do not.',
  'learn.west.side.north': 'north',
  'learn.west.side.south': 'south',
  'learn.west.side.east': 'east',
  'learn.west.side.west': 'west',
  'learn.west.system': 'House system',
  'learn.west.ghost': 'Show the committed chart (ghost)',
  'learn.west.ghost.hint':
    'The dashed grey chart is the one committed when the lab opened. A thin arc runs from each of its positions to the live one.',
  'learn.west.commit': 'Commit this chart as the ghost',

  // The wheel.
  'learn.west.scrub': 'Drawing while a control moves. The labelled chart returns when it stops.',
  'learn.west.loading': 'Fetching the sky for this moment from the server.',
  'learn.west.empty': 'No chart yet: the sky of this moment has not arrived.',
  'learn.west.tag.interpolated': 'interpolated',
  'learn.west.tag.exact': 'exact',
  'learn.west.tag.note':
    'Interpolated: read between server nodes while a control moves or the clock runs. Exact: one request for this instant replaced the interpolated numbers.',
  'learn.west.tag.label': 'Source of the numbers: {tag}',

  // Errors and limits, in words.
  'learn.west.err.offline':
    'This lab needs the server: it could not be reached. The chart on screen is the last one that was calculated.',
  'learn.west.err.rate': 'The server asked for a pause. Trying again in {seconds} s.',
  'learn.west.err.retry': 'Try again',
  'learn.west.err.DATE_OUT_OF_RANGE': 'The sky is computed for the years 1000 to 3000 only.',
  'learn.west.err.WINDOW_TOO_LARGE':
    'The server refused a window that large. A shorter span or fewer bodies is needed.',
  'learn.west.err.OPTION_INVALID': 'The server did not accept one of the chart options in use.',
  'learn.west.err.EPHEMERIS_UNAVAILABLE':
    "The server's ephemeris is not available for the zodiac in use.",
  'learn.west.err.PLACE_REQUIRED': 'The houses need a place.',
  'learn.west.err.UNAUTHENTICATED': 'The session has ended: sign in again.',
  'learn.west.err.other': 'The server could not give the sky for this moment ({code}).',
  'learn.west.failure': 'The chart code refused this moment ({name}).',

  // Notes on the chart.
  'learn.west.note.polar': '{asked} is not defined at this latitude: {used} is shown.',
  'learn.west.note.houseBreak':
    'The Ascendant or the house system jumps near this moment. The lab does not interpolate across a jump; the houses return when the controls stop and the exact numbers arrive.',
  'learn.west.note.break':
    '{name}: a change of data set sits here. The lab does not interpolate across it; the position returns when the controls stop.',
  'learn.west.note.unavailable': '{name}: {reason}',
  'learn.west.reason.needs_data_files': "the server's data files do not cover this date",
  'learn.west.reason.out_of_range': 'outside the dates this body is computed for',
  'learn.west.reason.unsupported': 'this server does not compute it',
  'learn.west.reason.error': 'the server could not compute it',
  'learn.west.reason.location_required': 'no place is set',
  'learn.west.reason.place_withheld': 'the place is withheld',
  'learn.west.reason.ephemeris_not_loaded': 'the ephemeris did not load',
  'learn.west.reason.break': 'a change of data set sits here; not interpolated across it',
  'learn.west.options.label': 'Options in use',
  'learn.west.options.line':
    'House system {system}; zodiac {zodiac}; true or mean node: {node}; Lilith: {lilith}; extra bodies: {extra}; data pack: {pack}; ephemeris: {backend} ({data}).',
  'learn.west.options.builtIn': 'built in',
  'learn.west.options.none': 'none',
  'learn.west.options.packNote':
    "The lab reads aspects, orbs and names from the built-in data; the active pack's own lists are not loaded here.",
  'learn.west.options.dropped': 'Not drawn here (not in the built-in list): {ids}.',

  // The readout.
  'learn.west.table.positions': 'Positions',
  'learn.west.table.aspects': 'Aspects',
  'learn.west.table.lost': 'Aspects lost at the last stop',
  'learn.west.col.body': 'Body',
  'learn.west.col.place': 'Sign and degree',
  'learn.west.col.house': 'House',
  'learn.west.col.speed': 'Speed, degrees per day',
  'learn.west.col.moved': 'Moved since the committed chart',
  'learn.west.col.pair': 'Pair',
  'learn.west.col.aspect': 'Aspect',
  'learn.west.col.orb': 'Orb',
  'learn.west.col.tightness': 'Tightness',
  'learn.west.col.motion': 'Applying or separating',
  'learn.west.col.status': 'Since the last stop',
  'learn.west.cell.retro': '{speed}, retrograde',
  'learn.west.cell.direct': '{speed}, direct',
  'learn.west.cell.sign': '{sign} {dms}',
  'learn.west.tight': '{band}: orb {orb} of at most {limit}',
  'learn.west.tight.open': '{band}: orb {orb}',
  'learn.west.band.tight': 'tight',
  'learn.west.band.medium': 'medium',
  'learn.west.band.wide': 'wide',
  'learn.west.motion.applying': 'applying',
  'learn.west.motion.separating': 'separating',
  'learn.west.motion.exact': 'exact',
  'learn.west.motion.unknown': 'not known',
  'learn.west.status.formed': 'formed',
  'learn.west.status.lost': 'lost',
  'learn.west.changed': 'changed',
  'learn.west.moved.exact': '{sign}{degrees} deg {minutes} min {seconds} sec',
  'learn.west.moved.rounded': '{sign}{degrees} deg {minutes} min',
  'learn.west.moved.none': 'no change',
  'learn.west.moved.refOnly': 'only in the committed chart',
  'learn.west.moved.liveOnly': 'only in this chart',

  // The sentence of a stop, from the facts of the change (one per stop; never per frame).
  'learn.west.say.asc': 'Ascendant {degrees} deg {sign} {minutes} min',
  'learn.west.say.house': '{body} now in house {house}',
  'learn.west.say.sign': '{body} now in {sign}',
  'learn.west.say.aspects':
    '{formed, plural, one {# aspect} other {# aspects}} formed, {lost} lost',
  'learn.west.say.more': 'and {count} more',
} satisfies Record<string, string>;
