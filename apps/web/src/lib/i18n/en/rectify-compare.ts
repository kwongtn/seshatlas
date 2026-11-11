// MRE (Reverse engineer) compare view: two or three candidate windows side by side, drawn as the charts the app already has (brief C1,
// docs/handoffs/mre-contracts.md sections 9 and 11.2). Mechanics only (P2): which birth each window was drawn as, which numbers differ, and
// where a chart could not be had. Nothing here says what a pillar, a palace or an angle means for the person.
export default {
  'rectify.compare.title': 'Compare windows',
  'rectify.compare.lead':
    'Each window is drawn as one birth: its middle minute, as an approximate birth. A window is a span of possible times, so the middle is only where the charts are drawn. Drawing a window stores nothing.',
  'rectify.compare.settings':
    'The charts follow the chart settings (school, house system). The search used the schools of this case, so a chart can differ from a school the search tried.',
  'rectify.compare.empty': 'Choose two or three windows to compare.',
  'rectify.compare.capped': 'Only the first {max} windows are compared.',
  'rectify.compare.loading': 'Drawing the charts of the windows…',
  'rectify.compare.done': 'The charts of the windows are ready.',
  'rectify.compare.na': 'Not available',
  'rectify.compare.retry': 'Try again',

  // The column heads.
  'rectify.compare.window': 'Window {n}',
  'rectify.compare.range': '{from} to {to}',

  // The birth each window is drawn as.
  'rectify.compare.drawn.title': 'Drawn as',
  'rectify.compare.drawn.when': 'Date and time',
  'rectify.compare.drawn.tz': 'Time zone',
  'rectify.compare.drawn.place': 'Place',
  'rectify.compare.drawn.noPlace': 'None',
  'rectify.compare.drawn.gender': 'Gender',
  'rectify.compare.gender.female': 'Female',
  'rectify.compare.gender.male': 'Male',
  'rectify.compare.noZone':
    'This window fits only a clock without a standard time-zone name (local mean time), so it cannot be drawn.',

  // The sections.
  'rectify.compare.pillars.title': 'Four pillars',
  'rectify.compare.pillars.none': 'No hour pillar',
  'rectify.compare.ziwei.title': '紫微 chart summary',
  'rectify.compare.ziwei.life': '命宫 life palace',
  'rectify.compare.ziwei.body': '身宫 body palace',
  'rectify.compare.ziwei.palace': '{name}, {branch}: {stars}',
  'rectify.compare.ziwei.noStars': 'no 主星',
  'rectify.compare.angles.title': 'Ascendant and Midheaven at the ends of the window',
  'rectify.compare.angles.ascStart': 'ASC at the start',
  'rectify.compare.angles.ascEnd': 'ASC at the end (not included)',
  'rectify.compare.angles.mcStart': 'MC at the start',
  'rectify.compare.angles.mcEnd': 'MC at the end (not included)',
  'rectify.compare.angles.note':
    'Tropical longitudes, as the search reads them. The chart pictures use the chart settings, so a sidereal setting shows other numbers there.',
  'rectify.compare.angles.noPlace': 'These need a place. Add one in Set-up.',
  'rectify.compare.angles.polar': 'Not defined at this latitude',

  // Why a chart could not be had.
  'rectify.compare.fail.title': 'Charts that could not be drawn',
  'rectify.compare.fail.row': '{chart}, {window}: {reason}',
  'rectify.compare.chart.bazi': '八字',
  'rectify.compare.chart.ziwei': '紫微',
  'rectify.compare.chart.western': 'Western',
  'rectify.compare.fail.offline': 'The server could not be reached.',
  'rectify.compare.fail.rate_limited':
    'The server asks for a wait of {n, plural, one {# second} other {# seconds}}.',
  'rectify.compare.fail.typed': 'The server refused these values ({code}).',
  'rectify.compare.fail.server': 'The server could not answer ({status}).',
  'rectify.compare.fail.chart': 'The sky came back but no chart could be made from it.',

  // The pictures: the chart page's own, one window at a time.
  'rectify.compare.pictures.title': 'Chart pictures',
  'rectify.compare.pictures.ziwei': '紫微 chart of window {n}',
  'rectify.compare.pictures.western': 'Western chart of window {n}',

  // Where the terms are explained.
  'rectify.compare.learn.title': 'Explained in the Learn section',
  'rectify.compare.learn.bazi': 'The 八字 lab',
  'rectify.compare.learn.ziwei': 'The 紫微 lab',
  'rectify.compare.learn.western': 'The Western lab',
} as const;
