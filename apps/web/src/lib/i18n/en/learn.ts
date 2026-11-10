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
} satisfies Record<string, string>;
