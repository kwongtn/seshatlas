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
  // The Western lab on a phone: the readout is the second tab (M8.5 L8b).
  'learn.west.tabs.label': 'Chart or readout',
  'learn.west.tabs.chart': 'Chart and controls',
  'learn.west.tabs.readout': 'Readout',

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
  'learn.west.note.zoneClash':
    'The browser and the server disagree about the UTC offset of {zone} at this moment: the browser says {browser}, the server says {server}. The instant above was worked out with the browser’s offset; the sky is the server’s for that instant.',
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

  // The 紫微 time stack (M8.5 L6a, ADR-0097). Mechanics only: names, indexes, 干支, which star flies where. Nothing says what a palace, a star or a layer means for a person.
  'learn.zw.title': '紫微 time stack',
  'learn.zw.lead':
    'Step through the layers of a 紫微 chart (大限, 小限, 流年, 流月, 流日, 流时) and see how the palaces are re-labelled and where each 四化 arrow goes. This shows how the calculation works. It says nothing about what any of it means for a person.',
  'learn.zw.sandbox':
    'Sandbox: an invented person born in an invented place ({place}). Nothing here is a real person. What is typed here is sent only to this app’s own server, to be calculated, and is stored nowhere.',
  'learn.zw.sample.name': 'Sample person',
  'learn.zw.sample.place': 'Sampleton',
  'learn.zw.sample.note':
    'A fixed, fictional person born in {place}. Change any field to try another birth. A missing field blocks the view; nothing is guessed.',
  'learn.zw.h.birth': 'Birth',
  'learn.zw.h.clock': 'Scene clock',
  'learn.zw.h.step': 'Step size',
  'learn.zw.h.layers': 'Layer',
  'learn.zw.h.units': 'Units',
  'learn.zw.h.chart': 'Palaces',
  'learn.zw.h.table': 'The same facts as a table',
  'learn.zw.h.notes': 'Notes',

  'learn.zw.birth.legend': 'Birth of the {name}',
  'learn.zw.birth.date': 'Birth date',
  'learn.zw.birth.dateRange': 'Enter a date from {from} to {to}.',
  'learn.zw.birth.shichen': 'Birth double-hour (时辰)',
  'learn.zw.birth.unknown': 'Not known',
  'learn.zw.birth.gender': 'Gender used for the calculation',
  'learn.zw.birth.female': 'Female',
  'learn.zw.birth.male': 'Male',
  'learn.zw.birth.zone': 'Time zone of the birth clock',
  'learn.zw.birth.lat': 'Birth place: latitude',
  'learn.zw.birth.lon': 'Birth place: longitude',
  'learn.zw.birth.placeHint': 'Used only when the true solar time option is on.',
  'learn.zw.asof.label': 'Clock the layers are read on',
  'learn.zw.asof.viewer': 'This device’s clock ({zone})',
  'learn.zw.asof.birth': 'Clock of the birth zone ({zone})',
  'learn.zw.live.note':
    'The stack opens at day steps and follows the clock from the double-hour step down, until a control is taken hold of. Freeze keeps this moment in the link.',
  'learn.zw.fine.clockOnly':
    'These two layers read the civil clock only: no sunrise, sunset or latitude enters, and the true solar time option is not applied to them.',
  'learn.zw.fine.finer': '流秒 is finer than any recorded birth minute.',

  // The layer bar. The Chinese name leads; the gloss in words is literal.
  'learn.zw.bar.label': 'Layer of the chart',
  'learn.zw.bar.help':
    'Left and Right choose the previous or next layer. Home and End go to the first and the last.',
  'learn.zw.layer.decadal': '大限 (decade)',
  'learn.zw.layer.age': '小限 (age)',
  'learn.zw.layer.yearly': '流年 (year)',
  'learn.zw.layer.monthly': '流月 (month)',
  'learn.zw.layer.daily': '流日 (day)',
  'learn.zw.layer.hourly': '流时 (double-hour)',
  'learn.zw.layer.liu_fen': '流分 (10-minute slice)',
  'learn.zw.layer.liu_miao': '流秒 (50-second slice)',
  'learn.zw.layer.liu_fen.name': '流分',
  'learn.zw.layer.liu_miao.name': '流秒',

  // The scrubbers.
  'learn.zw.scrub.group': 'Unit scrubbers',
  'learn.zw.scrub.decadal': '大限 (by age range)',
  'learn.zw.scrub.yearly': '流年 (by lunar year)',
  'learn.zw.scrub.monthly': '流月 (by lunar month)',
  'learn.zw.scrub.daily': '流日 (by day)',
  'learn.zw.scrub.hourly': '流时 (by double-hour)',
  'learn.zw.step.decadal': '1 decade',
  'learn.zw.step.yearly': '1 year',
  'learn.zw.step.monthly': '1 month',
  'learn.zw.step.daily': '1 day',
  'learn.zw.step.hourly': '1 double-hour',
  'learn.zw.step.slice': '1 slice',
  'learn.zw.page': 'the unit one list up',
  'learn.zw.keys':
    'Left and Right move one unit. Page Up and Page Down move the unit one list up (the next or previous year while stepping months). Home and End go to the ends of the list. Play steps forward and stops at the end.',
  'learn.zw.speed': 'Play speed',
  'learn.zw.unit.childhood': '童限, age {age}, {ganzhi}',
  'learn.zw.unit.decadal': '大限, ages {from} to {to}, {ganzhi}',
  'learn.zw.unit.yearly': 'Year {year}, age {age}, {ganzhi}',
  'learn.zw.unit.monthly': 'Month {month}, {ganzhi}{part}',
  'learn.zw.unit.monthlyLeap': 'Leap month {month}, {ganzhi}{part}',
  'learn.zw.unit.first': ' (first part, days {from} to {to})',
  'learn.zw.unit.second': ' (second part, days {from} to {to})',
  'learn.zw.unit.daily': 'Day {day}, {date}, {ganzhi}',
  'learn.zw.unit.hourly': 'Double-hour {branch}, {ganzhi}',
  'learn.zw.unit.hourlyLate': 'Late double-hour {branch}, {ganzhi}',
  'learn.zw.unit.slice': 'Slice {n} of {count}, {branch}, from {from} to {to}',

  // The picture and its twin.
  'learn.zw.none': 'none',
  'learn.zw.mark':
    '{role}, {ganzhi} (natal {natal}). Stars: {stars}. Flowing stars: {flowing}. 四化: {hua}.',
  'learn.zw.fig.caption': 'Palaces of the layer chosen',
  'learn.zw.fig.note':
    'Calculation only: the picture shows which role, star and 四化 each palace holds in this layer. It does not say what any of it means.',
  'learn.zw.table.head': 'Layer {layer}: {name}, {ganzhi}. Its 命宫 is the palace {palace}.',
  'learn.zw.table.palaces': 'Palaces in the layer',
  'learn.zw.table.arrows': 'The four 四化 arrows, in order',
  'learn.zw.table.origin': '(命宫 of the layer)',
  'learn.zw.table.place': '{ganzhi} ({role})',
  'learn.zw.table.absent': 'the chart has no such star',
  'learn.zw.table.self': 'the same palace ({place})',
  'learn.zw.col.role': 'Role in this layer',
  'learn.zw.col.palace': 'Palace',
  'learn.zw.col.natal': 'Natal role',
  'learn.zw.col.stars': 'Stars',
  'learn.zw.col.flowing': 'Flowing stars (流耀)',
  'learn.zw.col.hua': '四化 landing here',
  'learn.zw.col.n': 'No.',
  'learn.zw.col.kind': '四化',
  'learn.zw.col.star': 'Star',
  'learn.zw.col.from': 'From',
  'learn.zw.col.to': 'To',
  'learn.zw.outside': '{layer} does not exist at this moment.',
  'learn.zw.outside.before': 'The clock is before the birth: the stack starts at the first unit.',
  'learn.zw.outside.after':
    'The clock is after the last year of the chart: the stack starts at the last unit.',
  'learn.zw.loading': 'Loading the layers.',

  // Errors and options.
  'learn.zw.err.offline':
    'The server could not be reached. The stack needs it to calculate; nothing is stored here.',
  'learn.zw.err.rate': 'Too many requests. Waiting {seconds} seconds.',
  'learn.zw.err.retry': 'Try again',
  'learn.zw.err.other': 'The server could not answer ({code}).',
  'learn.zw.err.BIRTH_TIME_UNKNOWN': 'A 紫微 chart needs the birth double-hour. None is guessed.',
  'learn.zw.err.DATE_OUT_OF_RANGE': 'The calculation cannot read this date.',
  'learn.zw.err.GENDER_REQUIRED': 'A gender is needed for the calculation.',
  'learn.zw.err.LONGITUDE_REQUIRED':
    'The true solar time option is on: enter the birth place (latitude and longitude).',
  'learn.zw.err.OPTION_INVALID': 'The request was not understood.',
  'learn.zw.options.label': 'Options in use',
  'learn.zw.options.line':
    'school {school}; 四化 table {table}; brightness table {brightness}; chart-data pack {pack}; layers read on the clock of {zone}',
  'learn.zw.options.builtIn': 'built in',
  'learn.zw.options.libraryTable': 'the library’s own',
  'learn.zw.options.libraryBrightness': 'the library’s own',
  'learn.zw.options.fixLeap':
    'The leap-month option follows the calculation library: it changes the natal chart and the month list, while the 流月 moves at the 16th of a leap month either way.',

  // The sentence of a stop or a live change (one per stop; at most one a minute while live).
  'learn.zw.say.layer': '{layer}: {ganzhi}; its 命宫 is the palace {palace}. 四化 stars: {hua}.',
  'learn.zw.say.loading': 'The layers are loading.',
  'learn.zw.say.outside': '{layer} does not exist at this moment.',
  // SHOULD rows: the strip of what changed, the sidereal time, the Moon's range when only the date is known.
  'learn.west.strip': 'Since the last stop: {text}.',
  'learn.west.strip.none':
    'Since the last stop: no body changed sign or house, and no aspect formed or was lost.',
  'learn.west.ramc':
    'Local sidereal time {time}; right ascension of the Midheaven (RAMC) {angle} degrees. The houses turn with it.',
  'learn.west.moonBand':
    'With only the date known, the Moon moves from {from} to {to} over the day ({span} degrees).',

  // The 八字 time stack (M8.5 L6b, ADR-0098). Mechanics only: names, 干支, 十神, spans. Nothing says what a pillar, a 十神 or a cycle means for a person.
  'learn.bz.title': '八字 time stack',
  'learn.bz.lead':
    'Step through the layers of a 八字 chart (大运, 流年, 流月, 流日, 流时) and see which pillar each layer adds under the four natal pillars, with its 十神. This shows how the calculation works. It says nothing about what any of it means for a person.',
  'learn.bz.sandbox':
    'Sandbox: an invented person born in an invented place ({place}). Nothing here is a real person. What is typed here is sent only to this app’s own server, to be calculated, and is stored nowhere.',
  'learn.bz.sample.name': 'Sample person',
  'learn.bz.sample.place': 'Sampleton',
  'learn.bz.sample.note':
    'A fixed, fictional person born in {place}. Change any field to try another birth. A missing gender blocks the view; a missing birth time is said in words and never guessed.',
  'learn.bz.h.birth': 'Birth',
  'learn.bz.h.clock': 'Scene clock',
  'learn.bz.h.step': 'Step size',
  'learn.bz.h.layers': 'Layer',
  'learn.bz.h.units': 'Units',
  'learn.bz.h.chart': 'Pillars',
  'learn.bz.h.table': 'The same facts as tables',
  'learn.bz.h.notes': 'Notes',

  'learn.bz.birth.legend': 'Birth of the {name}',
  'learn.bz.birth.date': 'Birth date',
  'learn.bz.birth.dateRange': 'Enter a date from {from} to {to}.',
  'learn.bz.birth.time': 'Birth time (optional)',
  'learn.bz.birth.timeHint':
    'Leave empty when not known: the hour pillar is then not shown and the start of the first 大运 is approximate.',
  'learn.bz.birth.unknown': 'Not known',
  'learn.bz.birth.gender': 'Gender used for the calculation',
  'learn.bz.birth.female': 'Female',
  'learn.bz.birth.male': 'Male',
  'learn.bz.birth.zone': 'Time zone of the birth clock',
  'learn.bz.birth.lat': 'Birth place: latitude',
  'learn.bz.birth.lon': 'Birth place: longitude',
  'learn.bz.birth.placeHint':
    'Used only when the true solar time option is on, and then only for the birth pillars.',
  'learn.bz.asof.label': 'Clock the layers are read on',
  'learn.bz.asof.viewer': 'This device’s clock ({zone})',
  'learn.bz.asof.birth': 'Clock of the birth zone ({zone})',
  'learn.bz.live.note':
    'The stack opens at day steps and follows the clock from the double-hour step, until a control is taken hold of. Freeze keeps this moment in the link.',
  'learn.bz.fine.none':
    '八字 stops at the hour pillar (流时): this app defines no 流分 or 流秒 for it.',

  // The layer bar. The Chinese name leads; the gloss in words is literal.
  'learn.bz.bar.label': 'Layer of the chart',
  'learn.bz.bar.help':
    'Left and Right choose the previous or next layer. Home and End go to the first and the last. A layer adds its pillar under the natal four; the layers above it stay.',
  'learn.bz.layer.dayun': '大运 (10-year cycle)',
  'learn.bz.layer.xiaoyun': '小运 (by age)',
  'learn.bz.layer.liunian': '流年 (year)',
  'learn.bz.layer.liuyue': '流月 (month)',
  'learn.bz.layer.liuri': '流日 (day)',
  'learn.bz.layer.liushi': '流时 (double-hour)',
  'learn.bz.col.xiaoyun': '小运 (age)',
  'learn.bz.col.liunian': '流年 (year)',
  'learn.bz.col.liuyue': '流月 (month)',
  'learn.bz.col.liuri': '流日 (day)',
  'learn.bz.col.liushi': '流时 (hour)',

  // The scrubbers.
  'learn.bz.scrub.group': 'Unit scrubbers',
  'learn.bz.scrub.dayun': '大运 (by cycle)',
  'learn.bz.scrub.liunian': '流年 (by year)',
  'learn.bz.scrub.liuyue': '流月 (by 节 month)',
  'learn.bz.scrub.liuri': '流日 (by day)',
  'learn.bz.scrub.liushi': '流时 (by double-hour)',
  'learn.bz.step.dayun': '1 cycle',
  'learn.bz.step.liunian': '1 year',
  'learn.bz.step.liuyue': '1 month',
  'learn.bz.step.liuri': '1 day',
  'learn.bz.step.liushi': '1 double-hour',
  'learn.bz.page': 'the unit one list up',
  'learn.bz.keys':
    'Left and Right move one unit. Page Up and Page Down move the unit one list up (the next or previous year while stepping months). Home and End go to the ends of the list. Play steps forward and stops at the end. The edges of every unit are the ones the calculation gives: a 节 month is not 30 days, and the year turns at 立春.',
  'learn.bz.speed': 'Play speed',
  'learn.bz.unit.before': 'Before the first 大运, from the birth on {date}',
  'learn.bz.unit.beforeKey': 'before',
  'learn.bz.unit.dayun': '大运 {n}, ages {from} to {to}, {ganzhi}',
  'learn.bz.unit.liunian': 'Year {year}, age {age}, {ganzhi}',
  'learn.bz.unit.liuyue': 'Month {ganzhi}, from {from}',
  'learn.bz.unit.liuri': 'Day {date}, {ganzhi}',
  'learn.bz.unit.liushi': 'Double-hour {ganzhi}, {from} to {to}',

  // The pictures and their twin.
  'learn.bz.fig.natalCaption': 'Natal pillars and the 大运 strip',
  'learn.bz.fig.flowCaption': 'Flowing pillars of the layer chosen',
  'learn.bz.fig.natalTitle': 'Natal four pillars and 大运',
  'learn.bz.fig.natalDesc':
    'The natal pillars with their ten gods and hidden stems, and the 大运 strip with the cycle that holds this moment marked.',
  'learn.bz.fig.flowTitle': 'Flowing pillars',
  'learn.bz.fig.flowDesc':
    'The flowing pillars of the layer chosen, with their ten gods and hidden stems.',
  'learn.bz.fig.note':
    'Calculation only: the picture shows which pillar and 十神 each position holds. It does not say what any of it means.',
  'learn.bz.table.flow': 'Flowing pillars of the layer chosen',
  'learn.bz.table.spans':
    'A pillar holds from the first moment to just before the second. The edges are the ones the calculation library gives, on the clock of the zone the layers are read on.',
  'learn.bz.table.dayunOnly':
    'The 大运 layer adds no flowing pillar: the strip marks the cycle that holds this moment.',
  'learn.bz.row.from': 'From',
  'learn.bz.row.to': 'Until (not included)',
  'learn.bz.noTime':
    'No birth time: the hour pillar is not shown, and the start of the first 大运 is approximate (read at 12:00 on the birth date). Nothing is guessed.',
  'learn.bz.vary': 'Pillars that depend on the missing time: {pillars}.',
  'learn.bz.noXiaoyun':
    'There is no 小运 at this moment (it needs a birth time, and a year from the birth year on).',
  'learn.bz.yun':
    '起运: counted {direction}, from age {age}. The first 大运 comes {years} years, {months} months, {days} days and {hours} hours after the birth (on {date}).',
  'learn.bz.yun.forward': 'forward',
  'learn.bz.yun.backward': 'backward',
  'learn.bz.yun.approximate': 'Approximate: no birth time is known.',
  'learn.bz.yun.run':
    'Per the calendar library, a 大运 is a run of whole 流年, from one 立春 to another, so it changes at a 立春 and not on the day of the 起运.',
  'learn.bz.cycleSpan': 'The 大运 holding this moment runs from {from} until {to} (not included).',
  'learn.bz.outside.before': 'This moment is before the first 大运 starts: the strip marks none.',
  'learn.bz.outside.after': 'This moment is after the last 大运 in the list: the strip marks none.',
  'learn.bz.loading': 'Loading the layers.',

  // Errors and options.
  'learn.bz.err.offline':
    'The server could not be reached. The stack needs it to calculate; nothing is stored here.',
  'learn.bz.err.rate': 'Too many requests. Waiting {seconds} seconds.',
  'learn.bz.err.retry': 'Try again',
  'learn.bz.err.other': 'The server could not answer ({code}).',
  'learn.bz.err.GENDER_REQUIRED': 'A gender is needed for the calculation. None is guessed.',
  'learn.bz.err.GENDER_UNSUPPORTED': 'The calculation reads only a female or a male gender.',
  'learn.bz.err.DATE_OUT_OF_RANGE': 'The calculation cannot read this date.',
  'learn.bz.err.BIRTH_REQUIRED': 'A birth date is needed for the calculation.',
  'learn.bz.err.LONGITUDE_REQUIRED':
    'The true solar time option is on: enter the birth place (latitude and longitude).',
  'learn.bz.err.OPTION_INVALID': 'The request was not understood.',
  'learn.bz.options.label': 'Options in use',
  'learn.bz.options.line':
    'school {school}; chart-data pack {pack}; 起运 counted {method}; a month starts {jie}; the late 子 hour counts as the next day: {lateZi}; 纳音 shown: {nayin}; 十二长生 shown: {stages}; layers read on the clock of {zone}.',
  'learn.bz.options.builtIn': 'built in',
  'learn.bz.options.solar':
    'True solar time: {state}. It applies to the birth pillars only; the flowing layers read the civil clock of {zone}.',
  'learn.bz.options.yunNote':
    'The 大运 changes with the 流年 (the calendar library’s rule), not on the anniversary of the 起运.',

  // The sentence of a stop or a live change (one per stop; at most one a minute while live).
  'learn.bz.say.stack': '{layer}: 大运 {cycle}. Flowing pillars: {columns}.',
  'learn.bz.say.column': '{name} {ganzhi}, 十神 {god}',
  'learn.bz.say.cycle': '{n}, {ganzhi}, 十神 {god}',
  'learn.bz.say.noCycle': 'none at this moment',
  'learn.bz.say.none': 'none',
  'learn.bz.say.loading': 'The layers are loading.',

  // The section shell (M8.5 L8a, ADR-0099): the words on top of every learn page, the lab switcher, the person flow, the offline
  // message and the index. Mechanics and facts about this page only; nothing here says what a chart means (P2).
  'learn.shell.nav.label': 'Labs',
  'learn.shell.nav.index': 'Overview',
  'learn.shell.skip': 'Skip to the page heading',
  'learn.shell.intro':
    'A sandbox for moving values and watching a chart change. Nothing here is saved, and nothing leaves this device except the calculations that this app’s own server does. It explains how a chart is worked out. It never says what anything means.',
  'learn.shell.sample':
    'The sandbox starts from a fictional person and an invented place, called Sampleton. Nobody real.',
  'learn.shell.elsewhere':
    'The charts of recorded people, and the settings that shape them, are elsewhere:',
  'learn.shell.index.title': 'Learn',
  'learn.shell.index.lead':
    'Three labs, one set of controls. Pick one, move a value and watch the chart change.',
  'learn.shell.lab.western':
    'Move the date, the time, the time zone, the place or the house system and watch the wheel, the positions and the aspects change.',
  'learn.shell.lab.ziwei':
    'Step through the layers of a 紫微 chart and watch the palaces re-label and the 四化 arrows move.',
  'learn.shell.lab.bazi':
    'Step through the layers of a 八字 chart and see which pillar each layer adds under the four natal pillars.',

  // The person flow: one explicit button, a banner that names whose data is on screen, and a way back.
  'learn.shell.person.region': 'Whose chart is shown',
  'learn.shell.person.sandbox': 'Showing the sandbox person (fictional).',
  'learn.shell.person.use': 'Use a person’s chart',
  'learn.shell.person.dialog.title': 'Use a person’s chart',
  'learn.shell.person.dialog.text':
    'This reads the birth date, time, place and gender stored for a person into this tab’s memory, so the labs can draw their chart. Nothing is saved or changed. The birth is sent only to this app’s own server, to be calculated. Leaving this section, or closing the tab, forgets it.',
  'learn.shell.person.pick': 'Person',
  'learn.shell.person.pick.hint': 'Search by name or alias.',
  'learn.shell.person.loading': 'Reading the stored birth…',
  'learn.shell.person.err.no_birth':
    'This person has no birth stored, so there is nothing to draw.',
  'learn.shell.person.err.bad_zone':
    'The time zone stored for this birth is not one this browser knows.',
  'learn.shell.person.err.unreadable': 'The stored birth could not be read.',
  'learn.shell.person.err.offline': 'The server could not be reached.',
  'learn.shell.person.err.failed': 'The person could not be read.',
  'learn.shell.person.banner':
    'Showing the birth data of {name}, read from the records. It is held in this tab’s memory only: not saved, not in the address, and sent only to this app’s own server to be calculated.',
  'learn.shell.person.hidden': 'the loaded person',
  'learn.shell.person.hide': 'Hide the name',
  'learn.shell.person.hide.hint':
    'Replaces the name in this banner and in the page title, for sharing the screen.',
  'learn.shell.person.back': 'Back to the sandbox person',
  'learn.shell.person.note.approximate':
    'The birth time is recorded as approximate. The labs use it as stored.',
  'learn.shell.person.note.noTime':
    'No birth time is recorded. The labs show what the date alone allows and guess nothing.',
  'learn.shell.person.note.noPlace':
    'No birth place with coordinates is recorded: houses and angles are not drawn.',
  'learn.shell.person.note.noGender':
    'No gender of female or male is recorded: the 紫微 and 八字 charts need one, and none is guessed.',
  'learn.shell.person.note.otherGender':
    'The recorded gender is not female or male, which are the only two the 紫微 and 八字 calculations read. None is guessed.',
  'learn.shell.person.labNote':
    'The chart is drawn for the person named in the banner above, from the stored birth. Changing a control here changes this page only: nothing is saved and the record is not touched.',
  'learn.shell.person.birthLegend': 'Birth of the loaded person',
  'learn.shell.person.birthNote':
    'Read from the stored birth. Change any field to try another birth; the record is not touched.',
  'learn.shell.person.placeLabel': 'the birth place',
} satisfies Record<string, string>;
