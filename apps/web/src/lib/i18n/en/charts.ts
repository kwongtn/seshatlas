// Birth charts (M6, SPEC §12.4-12.6): 紫微斗数, 八字 and the western natal chart, the chart settings and the
// planet tables of the reading page. They are calculations; no text here interprets anything (P1, P2).
// Star, palace and stem-branch names come from the calculation itself and are never translated here.
export default {
  'charts.title': 'Birth charts',
  'charts.lead':
    'Worked out from the birth data above by fixed rules. These are calculations: Seshatlas does not interpret them.',
  'charts.tabs': 'Chart type',
  'charts.tab.ziwei': '紫微斗数 · Zi Wei Dou Shu',
  'charts.tab.bazi': '八字 · Four Pillars',
  'charts.tab.western': 'Western natal',
  'charts.tab.mesoamerican': 'Mesoamerican calendars',
  'charts.tab.hebrew': 'Hebrew date',
  'charts.tab.humanDesign': 'Human Design',
  'charts.tab.vedic': 'Vedic',
  'charts.tab.fengShui': 'Feng Shui',
  'charts.tab.numerology': 'Numerology',
  'charts.tab.gematria': 'Gematria',
  'charts.tab.kp': 'KP (Krishnamurti Paddhati)',
  'charts.tabBlocked': '{name} (not shown)',
  'charts.asOf': 'Read as of',
  'charts.asOfHint':
    'The periods and transits are read at noon of this date{tz, select, none {} other { in {tz}}}, between 1900 and 2100.',
  'charts.asOfToday': 'Today',
  'charts.asOfInvalid': 'Choose a date between 1900-01-01 and 2100-12-31.',
  'charts.working': 'Working out the chart…',
  'charts.updated': 'Chart read as of {date}.',
  'charts.approx':
    'The birth time is approximate, so the double hour and anything that depends on it may be wrong.',
  'charts.born': 'Born (local time)',
  'charts.genderUsed': 'Gender used',
  'charts.options': 'Options used',
  'charts.yes': 'on',
  'charts.no': 'off',
  'charts.opt.lateZi': 'Late 子 hour (晚子时) counts as the next day',
  'charts.scroll': 'Scroll sideways to see the whole table.',
  'charts.notShown': 'Not shown yet',
  'charts.reason':
    '{reason, select, birth_missing {No birth data is recorded. Add the birth date and time (exact or approximate) to see this chart.} birth_time_unknown {The birth time is not known. Add the birth time (exact or approximate) to see this chart; Seshatlas never guesses one.} gender_missing {This chart needs the gender. Add it to see this chart.} gender_unsupported {This chart is calculated for female or male. Choose which one to use when the gender is “other”, in the chart settings.} longitude_missing {True solar time needs the longitude of the birth place. Add the place with its coordinates, or switch true solar time off in the chart settings.} date_out_of_range {This date cannot be charted: the calendar skipped 5 to 14 October 1582.} orb_invalid {An aspect orb in the chart settings is outside 0 to 30 degrees. Correct it to see this chart.} latitude_missing {Houses need the latitude of the birth place. Add the place with its coordinates to see them.} school_unknown {The school chosen in the chart settings is not in the chart-data pack in use. Choose another school or another pack.} option_invalid {A chart option in the settings is not valid. Open the chart settings and choose it again.} ephemeris_unavailable {These chart settings need the Swiss Ephemeris, which is not running on this server. Seshatlas does not draw a different chart under the same name: choose the tropical zodiac, or see the ephemeris status in the chart settings.} chart_data_invalid {The chart-data pack in use is not valid. Choose another pack in Settings, Packs.} other {This chart cannot be calculated.}}',
  'charts.reason.mesoamerican':
    '{reason, select, birth_missing {No date of birth is recorded. Add the date of birth to see this chart; no time of day is needed.} date_out_of_range {This date cannot be calculated: the Mesoamerican calendars are worked out for the dates {from} to {to}, and Seshatlas does not guess outside them. Check the date of birth.} other {This chart cannot be calculated.}}',
  'charts.reason.hebrew':
    '{reason, select, birth_missing {No date of birth is recorded. Add the date of birth to see the Hebrew date; the time of day is needed only when the day begins at sunset.} birth_time_unknown {The Hebrew day is set to begin at sunset, so the time of birth is needed (exact or approximate). Seshatlas never guesses one.} longitude_missing {The Hebrew day is set to begin at sunset, which needs the birth place with its coordinates.} date_out_of_range {This date cannot be calculated: the Hebrew date is worked out for the dates {from} to {to}, and the sunset rule and the 72 names only for the years {skyFrom} to {skyTo}. Seshatlas does not guess outside them. Check the date of birth.} sunset_unavailable {There is no sunset on this day or the day before at the birth place (polar day or night), so the Hebrew date cannot be taken from the sunset. Seshatlas does not use midnight in its place.} ephemeris_unavailable {The 72 names need the position of the Sun at the time of birth, and the ephemeris could not give it. See the ephemeris status in the chart settings.} other {This chart cannot be calculated.}}',
  'charts.reason.hd':
    '{reason, select, birth_time_unknown {The time of birth is not known. The design moment and the Moon need it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.} date_out_of_range {This date cannot be calculated: the Human Design chart is worked out for the years {from} to {to}, for the birth and for the design moment, which falls before the birth. Seshatlas does not guess outside them. Check the date of birth.} ephemeris_unavailable {This chart needs the Swiss Ephemeris, because the lunar nodes are two of its 13 bodies, and it is not running on this server. Seshatlas does not draw it with another ephemeris or without the nodes. See the ephemeris status in the chart settings.} other {This chart cannot be calculated.}}',
  'charts.reason.vedic':
    '{reason, select, birth_time_unknown {The time of birth is not known. The Moon, the Ascendant and the dasha depend on it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.} date_out_of_range {This date cannot be calculated: the Vedic chart is worked out for the years {from} to {to}. Seshatlas does not guess outside them. Check the date of birth.} ephemeris_unavailable {This chart needs the Swiss Ephemeris, because the sidereal zodiac and the lunar nodes (Rahu and Ketu) need it, and it is not running on this server. Seshatlas does not draw it with another ephemeris or without the nodes. See the ephemeris status in the chart settings.} other {This chart cannot be calculated.}}',
  'charts.reason.fs':
    '{reason, select, birth_missing {No date of birth is recorded. Add the date of birth to see the Kua number; no time of day is needed.} birth_time_unknown {The date of birth is the day the year changes at 立春, and the time of day is not known, so the year cannot be told. Add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.} date_out_of_range {This date cannot be calculated: the Feng Shui chart is worked out for the dates {from} to {to}. Seshatlas does not guess outside them. Check the date.} facing_missing {No facing is recorded for this property. Add the facing in degrees, as measured with a compass, to see the Flying Stars.} period_missing {This property has a facing, but no period and no date to read one from. Type the period, or the date the property began, to see the Flying Stars.} other {This chart cannot be calculated.}}',
  'charts.reason.num':
    '{reason, select, birth_missing {Add a date of birth or type a spelling on the entry to see this chart. No time of day and no place are needed.} spelling_unsupported {The spelling holds a letter that has no value in the table. Check the spelling on the entry.} date_out_of_range {This date cannot be calculated: the numerology numbers are worked out for the dates {from} to {to}. Seshatlas does not guess outside them. Check the date of birth.} other {This chart cannot be calculated.}}',
  'charts.reason.gem':
    '{reason, select, spelling_missing {Type a spelling in Hebrew letters on the entry to see this chart. No date of birth is needed.} other {This chart cannot be calculated.}}',
  'charts.reason.kp':
    '{reason, select, birth_time_unknown {The time of birth is not known. The Moon and the cusps depend on it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.} date_out_of_range {This date cannot be calculated: the KP chart is worked out for the years {from} to {to}. Seshatlas does not guess outside them. Check the date of birth.} ephemeris_unavailable {This chart needs the Swiss Ephemeris, because the sidereal zodiac, the lunar nodes (Rahu and Ketu) and the houses need it, and it is not running on this server. Seshatlas does not draw it with another ephemeris or without the nodes. See the ephemeris status in the chart settings.} other {This chart cannot be calculated.}}',
  'charts.fix.birth': 'Edit the birth data',
  'charts.fix.gender': 'Edit the gender',
  'charts.fix.place': 'Edit the birth place',
  'charts.fix.hd.time': 'Add a time of birth: the design moment needs it',
  'charts.fix.vd.time': 'Add a time of birth: the chart needs it',
  'charts.fix.vd.place': 'Add a birth place for the Ascendant, the houses and the sunrise',
  'charts.fix.fs.facing': 'Add the facing of the property',
  'charts.fix.fs.period': 'Type the period of the property',
  'charts.fix.fs.began': 'Type the date the property began',
  'charts.fix.fs.time': 'Add a time of birth: this date is the day the year changes',
  'charts.fix.num.birth': 'Add a date of birth',
  'charts.fix.num.spelling': 'Type a spelling on the entry',
  'charts.fix.num.check': 'Check the spelling on the entry',
  'charts.fix.gem.spelling': 'Type a spelling in Hebrew letters on the entry',
  'charts.fix.kp.time': 'Add a time of birth: the chart needs it',
  'charts.fix.kp.place': 'Add a birth place for the house cusps',
  'charts.fix.hebrew.time': 'Add the time of birth',
  'charts.fix.hebrew.place': 'Add the birth place',
  'charts.fix.hebrew.midnight': 'Use the calendar day (midnight) rule in Settings',
  'charts.fix.settings': 'Open the chart settings',
  'charts.trashed':
    'This person is in the trash. The charts are shown again after you restore them.',
  'charts.failed': 'The chart could not be loaded.',

  // 紫微斗数
  'charts.zw.summary': 'Chart summary',
  'charts.zw.soul': '命主 · soul star',
  'charts.zw.body': '身主 · body star',
  'charts.zw.five': '五行局 · five-element class',
  'charts.zw.lunar': '农历 · lunar date',
  'charts.zw.ganzhi': '干支 · stems and branches',
  'charts.zw.view': 'Show the palaces as',
  'charts.zw.viewTable': 'Table',
  'charts.zw.viewGrid': 'Picture and table',
  'charts.zw.palaces': '十二宫 · the twelve palaces',
  'charts.zw.bodyMark': '{name} (身宫 body palace)',
  'charts.zw.originMark': '{name} (来因宫 origin palace)',
  'charts.zw.legend': 'Transformation labels in English: A = 化禄, B = 化权, C = 化科, D = 化忌.',
  'charts.zw.periods': 'Periods read as of {date}',
  'charts.zw.decadal': '大限 · decadal period',
  'charts.zw.minor': '小限 · minor period',
  'charts.zw.yearly': '流年 · yearly',
  'charts.zw.monthly': '流月 · monthly',
  'charts.zw.daily': '流日 · daily',
  'charts.zw.landsIn': '落入本命 · falls in natal palace',
  'charts.zw.ages': '年龄范围 · ages',
  'charts.zw.nominal': 'Nominal age {age}',
  'charts.zw.none': '–',
  'charts.col.palace': '宫位 · palace',
  'charts.col.ganzhi': '干支 · stem and branch',
  'charts.col.major': '主星 · major stars',
  'charts.col.minor': '辅星 · minor stars',
  'charts.col.adjective': '杂曜 · other stars',
  'charts.col.mutagen': '四化 · transformations',
  'charts.col.bright': '亮度 · brightness',
  'charts.col.decadal': '大限 · decade age range',
  'charts.col.stage': '长生十二神 · life stage',
  'charts.col.gods': '神煞 · gods (博士, 将前, 岁前)',
  'charts.col.period': 'Period',

  // 八字
  'charts.bz.pillars': '四柱 · the four pillars',
  'charts.bz.year': '年柱 · year',
  'charts.bz.month': '月柱 · month',
  'charts.bz.day': '日柱 · day',
  'charts.bz.hour': '时柱 · hour',
  'charts.bz.ganzhi': '干支 · stem and branch',
  'charts.bz.tenGod': '十神 · ten god (stem)',
  'charts.bz.hidden': '藏干 · hidden stems',
  'charts.bz.nayin': '纳音 · sound element',
  'charts.bz.stage': '十二长生 · twelve stages',
  'charts.packFallback':
    '{reason, select, not_installed {The pack you chose ({wanted}) is not installed} other {The pack you chose ({wanted}) is switched off}}, so this chart was made with {used}.',
  'charts.bz.element': '五行 · element (stem / branch)',
  'charts.bz.dayMaster': '日主 · day master',
  'charts.bz.dayMasterValue': '{stem} {element}, {yinyang}',
  'charts.bz.counts': '五行 · element counts',
  'charts.bz.element1': 'Element',
  'charts.bz.visible': 'Eight characters',
  'charts.bz.withHidden': 'With hidden stems',
  'charts.bz.luck': '大运 · luck cycles',
  'charts.bz.direction':
    '{forward, select, true {Run forward (顺行).} other {Run backward (逆行).}} The first cycle starts at nominal age {age}, from {date}.',
  'charts.bz.cycle': '大运 · cycle',
  'charts.bz.ages': '虚岁 · nominal age',
  'charts.bz.years': 'Years',
  'charts.bz.current': 'current',
  'charts.bz.yearly': '流年 · yearly',
  'charts.bz.yearlyValue': '{year} {ganzhi}, {tenGod}, nominal age {age}',
  'charts.bz.before': 'Before the first cycle',

  // 八字 pictures (BaziPillars.svelte, BaziSky.svelte): drawings of the same numbers as the tables, which stay the record.
  'charts.bzp.title': '四柱图 · pillars picture',
  'charts.bzp.caption':
    'Pillars picture: a drawing of the same numbers as the tables below. The ten god is above each stem, the hidden stems are under each branch, and each luck cycle shows its nominal age and years. The tables are the full record.',
  'charts.bzs.title': '天体图 · sky at birth',
  'charts.bzs.caption':
    'Sky at birth, in the Chinese south-up layout: 午 (summer solstice) at the top, 子 (winter solstice) at the bottom, 卯 (spring equinox) on the left and 酉 (autumn equinox) on the right, so the longitude increases clockwise. Outer ring: the 24 solar terms. Inner ring: the 12 month branches. The table below is the full record.',
  'charts.bzs.sun': '{sun} {lon}°, {branch} month, between {from} and {to}.',
  'charts.bzs.table': 'Positions in the sky at birth (tropical zodiac)',
  'charts.bzs.lon': 'Longitude (tropical)',
  'charts.bzs.branch': '月支 · month branch',
  'charts.bzs.term': '节气 · latest solar term',
  'charts.bzs.sidereal':
    'The western chart is sidereal. Here its longitudes are moved to the tropical zodiac by adding {degrees}° (the ayanamsa at birth).',
  'charts.bzs.differs':
    'The Sun is in the {sector} sector, but the month pillar’s branch is {pillar}. They can differ when the jie boundary is the whole day (see the options used), or within moments of a boundary.',
  'charts.bzs.noWestern':
    'The sky at birth comes from the western chart, which is not available for this person. See the Western tab.',
  'charts.bzs.noAyanamsa':
    'The western chart is sidereal and does not give its ayanamsa at birth, so its positions cannot be put on the tropical zodiac.',

  // 八字 pictures as core scenes (ADR-0070): the scene's own words, and the order of the pillars.
  'charts.bz.fig.title': 'Four Pillars (BaZi) chart',
  'charts.bz.fig.desc':
    'Four Pillars chart: the year, month, day and hour pillars with their ten gods and hidden stems, the ten luck cycles and the five element counts.',
  'charts.bz.fig.skyTitle': 'Sky at birth (BaZi ring)',
  'charts.bz.fig.skyDesc':
    'Sky at birth: the Sun, the Moon and the five planets on a ring of the twelve month branches and the 24 solar terms, south at the top.',
  'charts.bz.fig.note': 'A calculation, not an interpretation.',
  'charts.bz.fig.rowTenGod': 'Ten god',
  'charts.bz.fig.rowStem': 'Stem',
  'charts.bz.fig.rowBranch': 'Branch',
  'charts.bz.fig.rowHidden': 'Hidden',
  'charts.bz.fig.rowNayin': 'Nayin',
  'charts.bz.fig.rowStage': 'Stage',
  'charts.bz.fig.forward': 'forward',
  'charts.bz.fig.backward': 'backward',
  'charts.bz.fig.startAge': 'start age',
  'charts.bz.fig.age': 'Age',
  'charts.bz.fig.elements': 'Five elements: count (with hidden stems)',
  'charts.bz.fig.trueSolar': 'True solar time is used.',
  'charts.bz.fig.lateZi': 'The late 子 hour counts as the next day.',
  'charts.bz.fig.jieDay': 'The month changes at the start of the 节 day.',
  'charts.bz.fig.yunMinute': 'The luck start is counted to the minute.',
  'charts.bz.fig.sunLine': '{sun}: {branch} sector, {from} to {to}',
  'charts.bz.fig.sidereal': 'Sidereal moved to tropical (ayanamsa {degrees}°)',
  'charts.bz.fig.differs': 'Sun sector {sector}; month pillar {pillar}.',
  'charts.bz.order': 'Order of the pillars',
  'charts.bz.order.ltr': '年月日时 · year first',
  'charts.bz.order.rtl': '时日月年 · hour first',

  // Western
  'charts.we.natal': 'Natal planets',
  'charts.we.transit': 'Planets on {date}',
  'charts.we.sky': 'Planets · western sky',
  'charts.we.aspects': 'Aspects in the natal chart',
  'charts.we.transitAspects': 'Transiting planets against the natal chart',
  'charts.we.house': 'House',
  'charts.we.natalHouse': 'Natal house',
  'charts.we.housesCaption': 'Houses ({system})',
  'charts.we.cuspSign': 'Cusp sign',
  'charts.we.cuspDegree': 'Cusp degrees in the sign',
  'charts.we.angles': 'Angles',
  'charts.we.detailsToggle': 'Show written details',
  'charts.we.usedAs': '{system} (calculated as {used})',
  'charts.we.siderealShift': '{ayanamsa}, {degrees}° subtracted at birth',
  'charts.we.pack': 'Data pack',
  'charts.we.packBuiltIn': 'built in',
  'charts.we.ephemeris': 'Ephemeris',
  'charts.we.orbsByBody': 'set per body by the preset',
  'charts.we.left': 'Left out of this chart',
  'charts.we.leftItem':
    '{name}: {reason, select, needs_data_files {needs the optional Swiss Ephemeris data file seas_18.se1 (see the chart settings)} unsupported {the ephemeris in use cannot calculate it} ephemeris_not_loaded {the Swiss Ephemeris is not running} location_required {needs the birth place} operand_not_shown {a body or angle it is counted from is not shown in this chart} out_of_range {the date is outside the range of the ephemeris} other {could not be calculated}}',
  'charts.we.houseState':
    '{reason, select, latitude_missing {Houses and angles need the latitude of the birth place. Add the place with its coordinates to see them.} longitude_missing {Houses and angles need the longitude of the birth place. Add the place with its coordinates to see them.} location_required {Houses and angles need the birth place with its coordinates. Add it to see them.} ephemeris_not_loaded {Houses need the Swiss Ephemeris, which is not running on this server. The planets are shown without houses. See the ephemeris status in the chart settings.} unsupported {The ephemeris in use cannot calculate houses, so the planets are shown without them. See the ephemeris status in the chart settings.} needs_data_files {Houses need data files that are not installed. See the ephemeris status in the chart settings.} out_of_range {The birth date is outside the range the ephemeris covers, so there are no houses.} other {Houses could not be calculated for this chart.}}',
  'charts.we.polar':
    'The birth place is inside the polar circle, where {system} houses cannot be calculated. Porphyry houses are shown instead.',
  'charts.we.degraded':
    'The Swiss Ephemeris is not in use on this server, so these positions come from the built-in astronomy library: planets only, no houses, no sidereal zodiac.',
  'charts.we.orbs': 'Orbs used',
  'charts.we.natalMissing': 'The natal chart needs a known birth time.',
  'charts.we.noAspects': 'No aspects within the orbs.',
  'charts.we.noPositions': 'This snapshot holds no planet positions.',
  'charts.we.first': 'Body',
  'charts.we.second': 'Body',
  'charts.we.transiting': 'Transiting',
  'charts.we.natalBody': 'Natal',
  'charts.we.aspect': 'Aspect',
  'charts.we.orb': 'Orb',
  'charts.we.body': 'Body',
  'charts.we.sign': 'Sign',
  'charts.we.degree': 'Degrees in the sign',
  'charts.we.motion': 'Motion',
  'charts.we.retrograde': 'retrograde',
  'charts.we.direct': 'direct',
  'charts.we.deg': '{degree}°',
  // Western extra blocks (MM.4b): the lots, the aspect patterns and the declination parallels. Names only; nothing says what they mean.
  'charts.we.lots': 'Arabic lots',
  'charts.we.lotsCaption': 'Where each lot falls',
  'charts.we.lotSet': 'Lot set: {name}',
  'charts.we.lotSect': 'Day or night: {chart, select, day {day} other {night}} (rule: {rule})',
  'charts.we.lot': 'Lot',
  'charts.we.formula': 'Formula',
  'charts.we.noLots': 'No lot could be calculated.',
  'charts.we.lots.state':
    '{reason, select, place_withheld {The lots are not shown because the birth place is not part of this export: every lot is counted from the Ascendant.} location_required {The lots need the birth place (latitude and longitude) and the time of birth, because every lot is counted from the Ascendant. Add the place to see them.} ephemeris_not_loaded {The lots need the Swiss Ephemeris, which is not running on this server.} unsupported {The ephemeris in use cannot calculate what the lots need.} operand_not_shown {A body or angle that the lots are counted from (the Sun, the Moon or the Ascendant) is not shown in this chart, because the pack in use hides it, so the lots are not calculated.} other {The lots could not be calculated for this chart.}}',
  'charts.we.patterns': 'Aspect patterns',
  'charts.we.patternsCaption': 'Patterns found',
  'charts.we.pattern': 'Pattern',
  'charts.we.members': 'Bodies',
  'charts.we.formedBy': 'Formed by',
  'charts.we.sameSign': 'All in {sign}',
  'charts.we.noPatterns': 'No pattern was found among the bodies and aspects of this chart.',
  'charts.we.notSearched': 'Not searched',
  'charts.we.notSearchedItem':
    '{name}: {count, plural, one {the aspect {aspects} is not in use} other {the aspects {aspects} are not in use}}, so it was not searched for.',
  'charts.we.patterns.state':
    '{reason, select, ephemeris_not_loaded {The patterns need the Swiss Ephemeris, which is not running on this server.} unsupported {The ephemeris in use cannot calculate the bodies the patterns are searched among.} operand_not_shown {A body the patterns are searched among is not shown in this chart, because the pack in use hides it, so the patterns are not searched.} other {The patterns could not be searched for in this chart.}}',
  'charts.we.parallels': 'Declination parallels',
  'charts.we.parallelsOrb': 'Orb for a parallel or a contraparallel: {degree}°',
  'charts.we.obliquity': 'Mean obliquity of the ecliptic on the day of birth: {degree}°',
  'charts.we.declinations': 'Declinations',
  'charts.we.declination': 'Declination (+ north, - south)',
  'charts.we.oob': 'Out of bounds',
  'charts.we.yes': 'Yes',
  'charts.we.oobNote':
    'Out of bounds means that the declination is larger than the mean obliquity above. The Sun is not tested.',
  'charts.we.pairs': 'Bodies in parallel or contraparallel',
  'charts.we.kind': 'Kind',
  'charts.we.kind.parallel': 'Parallel',
  'charts.we.kind.contraparallel': 'Contraparallel',
  'charts.we.noPairs': 'No two bodies are in parallel or contraparallel within the orb.',
  'charts.we.parallels.state':
    '{reason, select, ephemeris_not_loaded {The declinations need the Swiss Ephemeris, which is not running on this server.} unsupported {The ephemeris in use cannot calculate the declinations.} operand_not_shown {A body the declinations are taken for is not shown in this chart, because the pack in use hides it.} other {The declinations could not be calculated for this chart.}}',
  'charts.we.restsOn': 'Rests on: {source}',
  'charts.we.blockLeft': 'Left out of this block',
  // Fixed stars (MM.4b): names and numbers only; nothing says what a star means.
  'charts.we.stars': 'Fixed stars',
  'charts.we.starsCaption': 'Bodies in conjunction with a star',
  'charts.we.starSet': 'Star set: {name}',
  'charts.we.starOrbs': 'Orb by magnitude class (row {row}): {orbs}',
  'charts.we.star': 'Star',
  'charts.we.latitude': 'Latitude',
  'charts.we.magnitude': 'Magnitude (V)',
  'charts.we.magClass': 'Magnitude class',
  'charts.we.difference': 'Difference (body minus star)',
  'charts.we.noStars': 'No body is in conjunction with a star of this set within the orbs.',
  'charts.we.stars.state':
    '{reason, select, needs_data_files {The fixed-star file is not installed: put sefstars.txt in the ephemeris/ folder inside this server’s data folder, then restart the server.} unsupported {The fixed stars are calculated only with the Swiss Ephemeris and the tropical zodiac; this chart uses another ephemeris or a sidereal zodiac.} ephemeris_not_loaded {The fixed stars need the Swiss Ephemeris, which is not running on this server.} other {The fixed stars could not be calculated for this chart.}}',
  'charts.body.sun': 'Sun',
  'charts.body.moon': 'Moon',
  'charts.body.mercury': 'Mercury',
  'charts.body.venus': 'Venus',
  'charts.body.mars': 'Mars',
  'charts.body.jupiter': 'Jupiter',
  'charts.body.saturn': 'Saturn',
  'charts.body.uranus': 'Uranus',
  'charts.body.neptune': 'Neptune',
  'charts.body.pluto': 'Pluto',
  'charts.body.earth': 'Earth',
  'charts.body.north_node': 'North Node',
  'charts.body.south_node': 'South Node',
  'charts.body.rahu': 'Rahu',
  'charts.body.ketu': 'Ketu',
  'charts.aspect.conjunction': 'Conjunction',
  'charts.aspect.sextile': 'Sextile',
  'charts.aspect.square': 'Square',
  'charts.aspect.trine': 'Trine',
  'charts.aspect.opposition': 'Opposition',

  // The language of the charts (ADR-0058)
  'charts.lang.label': 'Chart language',
  'charts.lang.auto': 'Same as interface',
  'charts.lang.changed': 'Chart language: {language}.',
  'charts.lang.failed': 'The chart language was not saved. Nothing changed.',
  'charts.lang.note.ziwei':
    'English star and palace names are a free translation by the chart library; the Chinese names are the standard ones.',
  'charts.lang.note.bazi':
    '八字 terms are Chinese by nature, so they stay in Chinese here; English adds a gloss to the ten gods and the elements.',
  'charts.lang.note.western':
    'The chart-data pack in use has no names in this language for some bodies or aspects; those show in English.',
  'charts.lang.setTitle': 'Language',
  'charts.lang.setLabel': 'Language of the charts',
  'charts.lang.setHint':
    'Used for the words of the charts (star and palace names, planets and signs, 八字 terms, table headings and notes) and as the default of “Copy as Markdown” and of the chart variables in prompts. It does not change the interface; you can also change it on the entry page. In an English interface, “Same as interface” keeps the 紫微 names Chinese, because the English names are a free translation.',

  // Copy as Markdown
  'charts.copy.button': 'Copy as Markdown',
  'charts.copy.lang': 'Language of the copied text',
  'charts.copy.langAuto': 'Same as chart language',
  'charts.copy.confirmTitle': 'Copy this chart as text?',
  'charts.copy.confirmBody':
    'The text holds the birth data and the calculated chart of {name}. It goes to your clipboard and leaves Seshatlas from there. Seshatlas records the copy under “What has left the system about this entry”: when, which chart, the date it was read at, the language and the redaction profile. The record does not hold the text.',
  'charts.copy.refused':
    'Nothing was copied. The server did not allow this chart to leave: check the consent for this entry and the redaction settings.',
  'charts.copy.recordFailed':
    'Nothing was copied, because the record of the copy could not be saved. Try again.',
  'charts.copy.confirm': 'Copy',
  'charts.copy.done': 'Copied as Markdown.',
  'charts.copy.failed':
    'Your browser did not allow copying. The text is below: select it and copy it yourself.',
  'charts.copy.text': 'Chart text',
  'charts.copy.consent':
    '{name} has not allowed exports, so the chart cannot be copied. Record consent first.',
  'charts.copy.consentLink': 'Open the consent form',
  'charts.copy.birth':
    '{name} appears under a pseudonym in exports and “Keep full birth dates and times” is off, so birth data stays in the app. Change either to copy the chart.',
  'charts.copy.exportsLink': 'In exports',
  'charts.copy.privacyLink': 'Privacy settings',

  // Chart settings
  'charts.set.title': 'Charts',
  'charts.set.lead':
    'How 紫微斗数, 八字 and the western chart are calculated. Changing an option recalculates the charts the next time you open them; nothing is deleted, and each chart shows the options it used.',
  'charts.set.ziwei': '紫微斗数 · Zi Wei Dou Shu',
  'charts.set.western': 'Western chart',
  'charts.set.default': '{label} (default)',
  'charts.set.defaultOn': 'Default: on.',
  'charts.set.defaultOff': 'Default: off.',
  'charts.set.algorithm': 'School of star placement',
  'charts.set.algorithmHint':
    'The default follows the common school. Zhongzhou (中州派) is another school that places some stars by its own rules, so the two charts can differ.',
  'charts.set.algorithm.default': 'Common school',
  'charts.set.algorithm.zhongzhou': 'Zhongzhou school (中州派)',
  'charts.set.fixLeap': 'Leap months (闰月)',
  'charts.set.fixLeapHint':
    'On: a birth in a leap lunar month counts in the earlier month in its first half and in the later month in its second half. Off: the leap month keeps its own month number.',
  'charts.set.trueSolar': 'True solar time (真太阳时)',
  'charts.set.trueSolarHint':
    'On: the birth clock time is shifted by the longitude of the birth place before the double hour is chosen. It needs a birth place with coordinates.',
  'charts.set.yearDivide': 'Where the birth year turns',
  'charts.set.yearDivideHint':
    'Decides which year a birth just before the new year belongs to: schools change the year at the lunar new year or at 立春.',
  'charts.set.horoscopeDivide': 'Where the year of a period turns',
  'charts.set.horoscopeDivideHint':
    'The same choice for the periods (流年, 流月): they change at the lunar new year or at 立春.',
  'charts.set.divide.normal': '正月初一 · lunar new year',
  'charts.set.divide.exact': '立春 · start of spring',
  'charts.set.ageDivide': 'When the nominal age goes up',
  'charts.set.ageDivideHint': 'Used for the ages of the periods (大限, 小限).',
  'charts.set.age.normal': 'With the natural year',
  'charts.set.age.birthday': 'On the birthday',
  'charts.set.genderOther': 'Chart to calculate when the gender is “other”',
  'charts.set.genderOtherHint':
    'The methods define only a female and a male chart. Choose which one to calculate for someone whose gender is “other”; it applies to 八字 too. Without a choice no chart is calculated for them.',
  'charts.set.genderOther.none': 'Calculate none',
  'charts.set.genderOther.female': 'Female chart',
  'charts.set.genderOther.male': 'Male chart',
  'charts.set.language': 'Language of star and palace names',
  'charts.set.language.auto':
    'Automatic: Traditional with the Traditional Chinese interface, else Simplified',
  'charts.set.language.zh-CN': '简体中文',
  'charts.set.language.zh-TW': '繁體中文',
  'charts.set.language.en': 'English (free translation)',
  'charts.set.lateZi':
    'The late 子 hour (晚子时) is set in Calendar and sky, and applies to 紫微 and 八字.',
  'charts.set.lateZiLink': 'Open Calendar and sky',
  'charts.set.orbs': 'Aspect orbs',
  'charts.set.orbsHint':
    'How many degrees from the exact angle still count as an aspect, from 0 to 30. Wider orbs find more aspects.',
  'charts.set.orb': '{aspect} orb, degrees',
  'charts.set.orbDefault': 'Default: {value}.',
  'charts.set.orbInvalid': 'Enter a number from 0 to 30.',
  'charts.set.unset': 'Not set (the school decides, else the default)',
  'charts.set.on': 'On',
  'charts.set.off': 'Off',
  'charts.set.explicitNote':
    'An option you set here wins over the school. Leave it on “Not set” to let the school decide.',
  'charts.set.school': 'School',
  'charts.set.schoolHint':
    'A school is a ready-made set of star tables and conventions in the chart-data pack you use. Any option you set below overrides it.',
  'charts.set.schoolDefault': 'Pack default: {name}',
  'charts.set.schoolDefaultNone': 'Pack default',
  'charts.set.schoolGone': '{id} (not in the pack in use)',
  'charts.set.schoolNone':
    'The pack in use offers no schools, so the tables and conventions of the pack apply as they are.',
  'charts.set.schoolSource': 'Source: {source}',
  'charts.set.packInUse': 'Chart-data pack in use: {name} ({ref}).',
  'charts.set.packChoose': 'Choose another pack',
  'charts.set.mesoamerican': 'Mesoamerican calendars',
  'charts.set.mmEnabled': 'Show the Mesoamerican calendars',
  'charts.set.mmEnabledHint':
    "Adds a tab with the Long Count, Tzolk'in, Haab, Calendar Round and related counts of a date of birth; only the date is read. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.",
  'charts.set.mmSchoolHint':
    'A school is a ready-made set of conventions in the chart-data pack you use: the correlation, the Aztec day alignment and the year-bearer set. Any option you set below overrides it.',
  'charts.set.mmCorrelation': 'Correlation (day number)',
  'charts.set.mmCorrelationHint':
    'The constant that ties the Long Count to the calendar. The pack in use lists the values it holds; the source of the one you choose is shown here.',
  'charts.set.mmAlignment': 'Aztec day alignment',
  'charts.set.mmAlignmentHint':
    'Which Aztec day a calendar date gets. The pack in use lists the alignments it holds; the source of the one you choose is shown here.',
  'charts.set.mmKiche': "Show the K'iche' name beside the Maya name of a day sign",
  'charts.set.mmKicheHint': 'Display only: it changes no calculation.',
  'charts.set.mmGlyphs': 'Day-sign glyphs',
  'charts.set.mmGlyphsHint':
    'Your own sets go in the data folder, in a folder named glyph-sets: see the Glyph sets guide. Display only: it changes no calculation.',
  'charts.set.mmGlyphBuiltin': 'Built-in set (Wikimedia Commons, public domain)',
  'charts.set.mmGlyphNone': 'No glyphs',
  'charts.set.mmGlyphLocal': '{name} ({licence})',
  'charts.set.mmGlyphGone': 'Not found (the set was removed)',
  'charts.set.humanDesign': 'Human Design',
  'charts.set.hdEnabled': 'Show Human Design',
  'charts.set.hdEnabledHint':
    'Adds a tab of ids and numbers worked out from the date and time of birth: where 13 bodies stood on a wheel of 64 gates at birth and at the design moment, and what follows from them. It is a calculation: nothing in it is described or interpreted. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.',
  'charts.set.hdSchoolHint':
    'A school is a ready-made set of conventions in the chart-data pack you use: how a type and an authority are decided from the defined channels. Any option you set below overrides it.',
  'charts.set.hdNode': 'Lunar node used',
  'charts.set.hdNodeHint':
    'Which lunar node gives the North Node row: the true node (the default) or the mean node. The South Node row is always the opposite point.',
  'charts.set.vedic': 'Vedic',
  'charts.set.vdEnabled': 'Show Vedic',
  'charts.set.vdEnabledHint':
    'Adds a tab of names and numbers worked out from the date and time of birth: the nine grahas in the sidereal zodiac with their rashi, nakshatra and pada, the houses, a dasha and the panchang of the moment of birth. It is a calculation: nothing in it is described or interpreted. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.',
  'charts.set.vdSchoolHint':
    'A school is a ready-made set of conventions in the chart-data pack you use: which dasha is used, how a dignity name is decided and the order of the last fixed karanas. Any option you set below overrides it.',
  'charts.set.vdAyanamsa': 'Ayanamsa',
  'charts.set.vdAyanamsaHint':
    'The reference that fixes where the sidereal zodiac starts. The choices differ, so positions, and sometimes rashi and nakshatras, change from one to another.',
  'charts.set.vdNode': 'Lunar nodes (Rahu and Ketu)',
  'charts.set.vdNodeHint':
    'The mean node moves smoothly; the true node follows the Moon’s actual orbit. Ketu is always opposite Rahu.',
  'charts.set.vdHouse': 'House system',
  'charts.set.vdHouseHint':
    'Whole Sign takes each house as one whole rashi, from the rashi of the Ascendant; Equal takes twelve arcs of 30 degrees from the degree of the Ascendant. No other system is offered. The houses need the birth place.',
  'charts.set.vdDashaSystem': 'Dasha system',
  'charts.set.vdDashaSystemHint':
    'Which table of periods is used. The pack in use lists the ones it holds; the source of the one you choose is shown here.',
  'charts.set.vdDashaLevels': 'Dasha levels',
  'charts.set.vdDashaLevelsHint':
    'How many levels of periods the chart holds, 1 to 5. The list in the chart stops at level 3; levels 4 and 5 appear only in the chain of periods running at the read-as-of date.',
  'charts.set.vdLevelRare': '{n} (not in common use)',
  'charts.set.vdYearLength': 'Year length',
  'charts.set.vdYearLengthHint':
    'How many days one dasha year has when the periods are turned into dates. The pack in use lists the rows it holds; the source of the one you choose is shown here.',
  'charts.set.vdDayBegins': 'Day begins',
  'charts.set.vdDayBeginsHint':
    'Where the Hindu day, and so the weekday, begins: at sunrise, which needs the birth place, or at civil midnight. Without a place, the weekday that begins at sunrise is not shown; Seshatlas never puts the civil weekday in its place.',
  'charts.set.vd.sunrise': 'Sunrise at the birth place',
  'charts.set.vd.midnight': 'Midnight (the calendar day)',
  'charts.set.vdVargas': 'Divisional charts',
  'charts.set.vdVargasHint':
    'Adds a table of the rashi that each graha and the Ascendant fall in when each rashi is cut into equal parts or ranges (the Navamsa and the others), under the names of the pack in use. Names and numbers only. The Ascendant column needs the birth place. While it is off, nothing changes and the chart is as it was.',
  'charts.set.vdVargaSet': 'Divisions shown',
  'charts.set.vdVargaSetHint':
    'Which divisions are listed. The pack in use lists the sets it holds; the source of the one you choose is shown here.',
  'charts.set.vdVargaRules': 'Division rules',
  'charts.set.vdVargaRulesHint':
    'Which table of rules cuts each rashi into parts. The pack in use lists the tables it holds; the source of the one you choose is shown here.',
  'charts.set.vdAshtakavarga': 'Ashtakavarga',
  'charts.set.vdAshtakavargaHint':
    'Adds a table of points in each rashi, for each graha and the Ascendant, and the seven added. Numbers only. It needs the birth place. While it is off, nothing changes and the chart is as it was.',
  'charts.set.vdAshtakavargaTable': 'Points table',
  'charts.set.vdAshtakavargaTableHint':
    'Which table of houses counts a point. The pack in use lists the tables it holds; the source of the one you choose is shown here.',
  'charts.set.vdRuleHeld': 'Rule held',
  'charts.set.vdRuleHeldHint':
    'Adds a line for each placement that a rule of the pack asks about and that holds, counted by whole signs, with the pack and the source. A rule that does not hold has no line. While it is off, nothing changes and the chart is as it was.',
  'charts.set.vdRuleSet': 'Rules searched',
  'charts.set.vdRuleSetHint':
    'Which rules are searched. The pack in use lists the sets it holds; the source of the one you choose is shown here.',
  'charts.set.fengShui': 'Feng Shui',
  'charts.set.fsEnabled': 'Show Feng Shui',
  'charts.set.fsEnabledHint':
    'Adds a tab of names and numbers worked out from a date of birth and a gender (the Kua number and the eight mansions by compass point) and from the facing of a property (the Flying Stars), and, for a year or a date you type below, the annual stars. It is a calculation of names and numbers: nothing in it is described or interpreted. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.',
  'charts.set.fsSchoolHint':
    'A school is a ready-made set of conventions in the chart-data pack you use: where the year of the Kua number turns. Any option you set below overrides it.',
  'charts.set.fsYearBoundary': 'Year read from',
  'charts.set.fsYearBoundaryHint':
    'Where the year of the Kua number turns: at the instant of 立春, or at the lunar new year. A date of birth on the day it turns, with no time of day, is never guessed.',
  'charts.set.fs.lichun': 'The instant of 立春',
  'charts.set.fs.lunar_new_year': 'The lunar new year',
  'charts.set.fsTarget': 'Annual stars for (a year or a date)',
  'charts.set.fsTargetHint':
    'A year such as 2026, or a date such as 2026-06-15 (a date also shows the month). Leave it empty to clear it. There is no default: until you type one, the annual stars are not shown.',
  'charts.set.fsTargetInvalid': 'Type a year such as 2026, or a real date such as 2026-06-15.',
  'charts.set.numerology': 'Numerology',
  'charts.set.numEnabled': 'Show Numerology',
  'charts.set.numEnabledHint':
    'Adds a tab of numbers worked out from the date of birth and from a spelling you type on the entry: the life path, birthday, expression, soul urge, personality and maturity, the karmic debt numbers and lessons, the pinnacles, the challenges and the bridge numbers. It is a calculation of numbers: nothing in it is described or interpreted. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.',
  'charts.set.numSchoolHint':
    'A school is a ready-made set of conventions in the chart-data pack you use: a letter table and the master numbers. Any option you set below overrides it.',
  'charts.set.numMasters': 'Master numbers',
  'charts.set.numMastersHint':
    'The numbers that a reduction stops at instead of adding their digits again. “Not set” follows the school.',
  'charts.set.num.masters.three': '11, 22 and 33',
  'charts.set.num.masters.two': '11 and 22',
  'charts.set.num.masters.none': 'None',
  'charts.set.numY': 'The letter Y counts as',
  'charts.set.numYHint':
    'Whether the letter Y is added with the vowels or with the consonants when a name is added up. W is always a consonant.',
  'charts.set.num.y.consonant': 'A consonant',
  'charts.set.num.y.vowel': 'A vowel',
  'charts.set.numLifePath': 'Life path from',
  'charts.set.numLifePathHint':
    'The reduced parts: the day, the month and the year are each reduced first, then added and reduced again. All the digits: the eight digits of the date are added and reduced. The two can end on different numbers.',
  'charts.set.num.lp.reduce-parts': 'The reduced parts',
  'charts.set.num.lp.sum-digits': 'All the digits',
  'charts.set.gematria': 'Gematria',
  'charts.set.gemEnabled': 'Show Gematria',
  'charts.set.gemEnabledHint':
    'Adds a tab of numbers worked out from a spelling in Hebrew letters that you type on the entry: its value in five ciphers (standard, with final letters, ordinal, small and Atbash). It is a calculation of numbers: nothing in it is described or interpreted. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.',
  'charts.set.gemSchoolHint':
    'A school is a ready-made set of ciphers in the chart-data pack you use.',
  'charts.set.kp': 'KP',
  'charts.set.kpEnabled': 'Show KP',
  'charts.set.kpEnabledHint':
    'Adds a tab of names and numbers worked out from the date and time of birth: KP (Krishnamurti Paddhati) places each of the nine bodies in the sidereal zodiac and names its sign lord, star lord, sub lord and sub-sub lord, and, with a birth place, does the same for the twelve house cusps. It is a calculation: nothing in it is described or interpreted. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.',
  'charts.set.kpSchoolHint':
    'A school is a ready-made set of conventions in the chart-data pack you use: here, the table of 249 parts that the lords are read from. Any option you set below overrides it.',
  'charts.set.kpFixed':
    'The ayanamsa (Krishnamurti) and the house system (Placidus) are fixed and are not options. Inside the polar circle, where Placidus is not defined, Porphyry is used and the chart says so.',
  'charts.set.kpNode': 'Lunar nodes for Rahu and Ketu',
  'charts.set.kpNodeHint':
    'The true node (the default) follows the Moon’s actual orbit; the mean node moves smoothly. Ketu is always opposite Rahu. The two can place Rahu and Ketu under different sub lords.',
  'charts.set.kpSubSub': 'Sub-sub lord',
  'charts.set.kpSubSubHint':
    'The fourth lord of each body and cusp, found by dividing each sub part into nine again. It is on by default; off, the column is left out.',
  'charts.set.hebrew': 'Hebrew date',
  'charts.set.heEnabled': 'Show the Hebrew date',
  'charts.set.heEnabledHint':
    'Adds a tab with the Hebrew date of a date of birth, the day of the Omer count and, if you choose a dating below, one of the 72 names. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent.',
  'charts.set.heSchoolHint':
    'A school is a ready-made set of conventions in the chart-data pack you use: where the day begins and whether one of the 72 names is dated. Any option you set below overrides it.',
  'charts.set.heDayBegins': 'The day begins at',
  'charts.set.heDayBeginsHint':
    'The calendar day (midnight) takes the Hebrew date of the civil day and reads no time or place. Sunset moves the date on at sunset at the birth place, so it needs the time and the place of birth; where the Sun does not set, the chart says so and does not use midnight instead. An export that may not carry the birth place leaves the date out.',
  'charts.set.he.midnight': 'The calendar day (midnight)',
  'charts.set.he.sunset': 'Sunset at the birth place',
  'charts.set.heAngelDating': 'Dating of the 72 names',
  'charts.set.heAngelDatingHint':
    "Names one of the 72 names for the date of birth from the Sun's position at the time of birth. The only dating offered is the one the pack in use declares: it is that pack's own reading, not the rule of one tradition. It needs the time of birth, unless the name is the same for the whole day.",
  'charts.set.he.none': 'None',
  'charts.set.he.quinaries': "Quinaries (the pack's reading)",
  // Western timing (MM.4a, SPEC §12.11): a switch, off until turned on, and the three options of the technique. Names and hints only.
  'charts.set.westernTiming': 'Western timing',
  'charts.set.wtEnabled': 'Show the timing panel on the Western tab',
  'charts.set.wtEnabledHint':
    'Adds a Timing panel to the Western tab: a return, a progression, a solar arc or a profection for a year or a date typed there. It is computed only when Compute is pressed and is shown on the page alone: nothing is saved, copied, exported or sent. While it is off, nothing changes: no panel is shown and nothing is calculated.',
  'charts.set.wtUnset': 'Not set (the default)',
  'charts.set.wtSolarArc': 'Solar arc',
  'charts.set.wtSolarArcHint':
    'The arc added to every natal longitude. True: the longitude of the progressed Sun minus that of the natal Sun. Naibod: the age in years times 0.9856473 degrees.',
  'charts.set.wt.true': 'True arc',
  'charts.set.wt.naibod': 'Naibod arc',
  'charts.set.wtYearLength': 'Year length for progressions',
  'charts.set.wtYearLengthHint':
    'The length of the year that one day after birth stands for, in a secondary progression and in the Naibod arc. The pack in use lists the rows it holds; the source of the one chosen is shown here.',
  'charts.set.wtRulers': 'Rulership set for profections',
  'charts.set.wtRulersHint':
    'Which planet is named as the ruler of each sign in a profection. The pack in use lists the sets it holds; the source of the one chosen is shown here.',
  'charts.set.bazi': '八字 · Four Pillars',
  'charts.set.yunMethod': 'Start of the first luck cycle (起运)',
  'charts.set.yunMethodHint':
    'Both count three days from birth to the nearest 节 as one year. The classic way counts in double hours; the other counts to the minute, so the start can differ by a few days.',
  'charts.set.yun.three_days': 'Three days is a year, to the double hour',
  'charts.set.yun.minute': 'To the minute',
  'charts.set.jieBoundary': 'Where a month starts (节 boundary)',
  'charts.set.jieBoundaryHint':
    'The month and year pillars change at a solar term (节). “Exact” changes at the moment of the term; “whole day” changes at 0:00 of the day the term falls on.',
  'charts.set.jie.exact': 'At the exact moment of the 节',
  'charts.set.jie.day': 'From 0:00 of the 节 day',
  'charts.set.baziTrueSolar': 'True solar time (真太阳时) for the day and hour pillars',
  'charts.set.baziTrueSolarHint':
    'On: the clock time is shifted by the longitude of the birth place before the day and hour pillars are chosen; the 节 stay at their exact moments. It needs a birth place with coordinates.',
  'charts.set.showNayin': 'Show 纳音',
  'charts.set.showNayinHint': 'Adds the 纳音 (sound element) of each pillar to the chart.',
  'charts.set.showStages': 'Show 十二长生',
  'charts.set.showStagesHint':
    'Adds the 十二长生 stage of each pillar, counted against the day master.',
  'charts.set.houseSystem': 'House system',
  'charts.set.houseHint':
    'House systems differ in where the twelve house boundaries (cusps) fall; the planets and signs do not change. Houses and angles need the birth place with coordinates and the Swiss Ephemeris on this server.',
  'charts.house.placidus': 'Placidus',
  'charts.house.koch': 'Koch',
  'charts.house.whole-sign': 'Whole Sign',
  'charts.house.equal': 'Equal',
  'charts.house.porphyry': 'Porphyry',
  'charts.house.regiomontanus': 'Regiomontanus',
  'charts.house.campanus': 'Campanus',
  'charts.house.topocentric': 'Topocentric',
  'charts.house.placidus.hint':
    'Cusps by how long each degree of the ecliptic takes to rise: the most used system in modern western astrology. Inside the polar circle it cannot be calculated and Porphyry is shown instead.',
  'charts.house.koch.hint':
    'Another time-based system, built on the birth place and the Midheaven; common in German-speaking astrology. Like Placidus it falls back to Porphyry inside the polar circle.',
  'charts.house.whole-sign.hint':
    'Each house is one whole sign, starting with the sign of the Ascendant: the oldest system, used in Hellenistic and Vedic astrology.',
  'charts.house.equal.hint':
    'Twelve houses of 30° each, counted from the exact degree of the Ascendant.',
  'charts.house.porphyry.hint':
    'Each quarter of the sky between the Ascendant, Midheaven, Descendant and IC is cut into three equal parts.',
  'charts.house.regiomontanus.hint':
    'Cuts the celestial equator into twelve equal arcs and projects them onto the ecliptic; popular in medieval and horary astrology.',
  'charts.house.campanus.hint':
    'Cuts the prime vertical (the circle through east, west and the zenith) into twelve equal arcs and projects them onto the ecliptic.',
  'charts.house.topocentric.hint':
    'Polich-Page: a time-based system close to Placidus that uses the birth place on the Earth’s surface rather than the Earth’s centre.',
  'charts.set.zodiac': 'Zodiac',
  'charts.set.zodiac.tropical': 'Tropical (回归黄道)',
  'charts.set.zodiac.sidereal': 'Sidereal (恒星黄道)',
  'charts.set.zodiac.tropical.hint':
    'The signs are tied to the seasons (0° Aries is the March equinox): the usual western zodiac.',
  'charts.set.zodiac.sidereal.hint':
    'The signs are tied to the stars, using the ayanamsa below, so positions are about 24° earlier than in the tropical zodiac today. It needs the Swiss Ephemeris.',
  'charts.set.siderealNeedsSwiss':
    'The Swiss Ephemeris is not running on this server, so a chart with the sidereal zodiac is not shown. Seshatlas never draws a tropical chart under a sidereal label.',
  'charts.set.ayanamsa': 'Ayanamsa (sidereal zodiac only)',
  'charts.set.ayanamsaHint':
    'The reference that fixes where the sidereal zodiac starts. The choices differ, so positions, and sometimes signs, change from one to another. It is not used with the tropical zodiac.',
  'charts.ayanamsa.lahiri': 'Lahiri (Chitrapaksha)',
  'charts.ayanamsa.fagan-bradley': 'Fagan-Bradley',
  'charts.ayanamsa.raman': 'Raman',
  'charts.ayanamsa.krishnamurti': 'Krishnamurti (KP)',
  'charts.ayanamsa.j2000': 'J2000',
  'charts.ayanamsa.true-citra': 'True Citra (Spica at 0° Libra)',
  'charts.set.node': 'Lunar nodes',
  'charts.set.nodeHint':
    'The mean node moves smoothly; the true node follows the Moon’s actual orbit and swings around the mean by up to about 1.5°. The South Node is always opposite the North Node.',
  'charts.set.node.true': 'True node',
  'charts.set.node.mean': 'Mean node',
  'charts.set.lilith': 'Black Moon Lilith',
  'charts.set.lilithHint':
    'The point of the Moon’s orbit farthest from the Earth. “Mean” is the smoothed position, “true” the position of the moment. Not shown by default.',
  'charts.set.lilith.none': 'Not shown',
  'charts.set.lilith.mean': 'Mean',
  'charts.set.lilith.true': 'True (osculating)',
  'charts.set.extraBodies': 'More bodies',
  'charts.set.extraBodiesHint':
    'Chiron and four asteroids. They need an optional Swiss Ephemeris data file (see below), so they are off by default.',
  'charts.set.bodyNeedsFile': 'needs the data file seas_18.se1',
  'charts.set.bodyNeedsSwiss': 'needs the Swiss Ephemeris, which is not running',
  'charts.set.orbPreset': 'Orb preset',
  'charts.set.orbPresetHint':
    'How close two bodies must be to count as an aspect. The presets come from the chart-data pack in use; you can change single orbs below.',
  'charts.set.presetDefault': 'Pack default: {name}',
  'charts.set.minor': 'Minor aspects',
  'charts.set.minorHint':
    'Adds the aspects the pack marks as minor (semi-sextile, semi-square, quintile and so on) when the preset gives them an orb.',
  'charts.set.orbsByBody':
    'This preset sets orbs per body, so the single-aspect orbs below do not apply.',
  'charts.set.orbPresetValue': 'Preset: {value}°.',
  // Western extra blocks (MM.4b): each is off unless set; the lot set and the day-or-night rule show only while the lots are on.
  'charts.set.lots': 'Arabic lots',
  'charts.set.lotsHint':
    'Adds a table of lots to the Western tab: points counted from the Ascendant and two bodies by the formulas of the pack in use. It needs the birth place and the time of birth. While it is off, nothing changes and the chart is as it was.',
  'charts.set.lotSet': 'Lot set',
  'charts.set.lotSetHint':
    'Which formulas the lots use. The pack in use lists the sets it holds; the source of the one you choose is shown here.',
  'charts.set.sectRule': 'Day or night rule',
  'charts.set.sectRuleHint':
    'How a chart is counted as a day chart or a night chart; by night some lots swap their two arcs. The pack in use lists the rules it holds; the source of the one you choose is shown here.',
  'charts.set.packDefaultUnset': 'Not set (the pack’s default)',
  'charts.set.patterns': 'Aspect patterns',
  'charts.set.patternsHint':
    'Adds a list of the patterns the pack in use defines (grand trine, T-square, stellium and so on) among the natal bodies. Geometry only. While it is off, nothing changes and the chart is as it was.',
  'charts.set.parallels': 'Declination parallels',
  'charts.set.parallelsHint':
    'Adds the declination of each planet, the bodies that are out of bounds, and the pairs in parallel or contraparallel within the pack’s orb. While it is off, nothing changes and the chart is as it was.',
  'charts.set.fixedStars': 'Fixed stars',
  'charts.set.fixedStarsHint':
    'Adds a table of the bodies that are in conjunction with a star of the chosen star set, within the orb of the star’s magnitude class. It needs the fixed-star file, the Swiss Ephemeris and the tropical zodiac. Positions and orbs only. While it is off, nothing changes and the chart is as it was.',
  'charts.set.starSet': 'Star set',
  'charts.set.starSetHint':
    'Which stars are looked for. The pack in use lists the sets it holds; the source of the one you choose is shown here.',
  'charts.eph.title': 'Ephemeris',
  'charts.eph.lead':
    'The ephemeris is the table of planet positions the western chart is calculated from. Read once when the server starts.',
  'charts.eph.line':
    '{backend, select, swiss {Swiss Ephemeris {version}} other {Built-in astronomy library}}, {mode, select, files {data files in use} moshier {built-in mode} other {planets only}}, houses {houses, select, yes {available} other {not available}}.',
  'charts.eph.asteroids':
    '{state, select, yes {Chiron and the asteroids are available.} other {Chiron and the asteroids are not available.}}',
  'charts.eph.degraded':
    'The Swiss Ephemeris is not in use{reason, select, swisseph_load_failed { because its native module did not load on this server} other {}}. Houses, lunar nodes, Lilith, Chiron and the sidereal zodiac are not available, and a chart that needs them says so.',
  'charts.eph.rejected':
    '{count, plural, one {# data file in the ephemeris/ folder was rejected} other {# data files in the ephemeris/ folder were rejected}}, so none of the files in that folder are used. The files that ship with the server are read instead; if they are missing too, the Swiss Ephemeris runs in its built-in mode: houses, lunar nodes, Lilith and the sidereal zodiac still work, but Chiron and the asteroids need the data files.',
  'charts.eph.fixLoad':
    'What to do: run the official Docker image, or build with the native modules, so the Swiss Ephemeris can load; then restart.',
  'charts.eph.fixFiles':
    'What to do: remove or replace the files marked rejected below, then restart the server.',
  'charts.eph.filesTitle': 'Data files',
  'charts.eph.years':
    'Planets and the Moon are calculated from the data files for the years {planets}. Chiron and the asteroids: {asteroids}.',
  'charts.eph.range': '{from} to {to}',
  'charts.eph.rangeSep': ', ',
  'charts.eph.yearsNone': 'no years',
  'charts.eph.outside':
    'For a date outside those years the planets come from the built-in mode, which is a little less precise, and Chiron and the asteroids are not available; a chart says so.',
  'charts.eph.files':
    'The standard Swiss Ephemeris files for 1800 to 2399 ship with this server, so nothing needs to be downloaded. For more years or other asteroid files, download them from the Swiss Ephemeris site, put them in the ephemeris/ folder inside this server’s data folder, and restart the server. Files there are read first and replace a shipped file of the same name.',
  'charts.eph.get': 'Get more years and asteroid files from the Swiss Ephemeris site',
  'charts.eph.none': 'No data files are loaded.',
  'charts.eph.starFile':
    'The fixed-star file (sefstars.txt) is present: {source, select, bundled {it ships with the server} other {it is from your data folder}}.',
  'charts.eph.starFileNone':
    'The fixed-star file (sefstars.txt) is not installed, so the fixed stars cannot be calculated. To add it, put it in the ephemeris/ folder inside this server’s data folder and restart the server.',
  'charts.eph.file':
    '{status, select, used {in use} rejected {rejected ({reason})} other {ignored{has, select, yes { ({reason})} other {}}}}',
  'charts.eph.from':
    '{source, select, bundled {ships with the server} other {from your data folder}}',
  'charts.eph.fileYears': 'years {range}',
  'charts.eph.reason.not_a_regular_file': 'not a regular file',
  'charts.eph.reason.too_large': 'too large',
  'charts.eph.reason.empty': 'empty',
  'charts.eph.reason.swiss_not_loaded': 'the Swiss Ephemeris is not loaded',
  'charts.eph.reason.overridden': 'replaced by your file of the same name',
  'charts.eph.reason.unreadable': 'the Swiss library could not read it',
  'charts.eph.reason.other': 'not usable',
  'charts.eph.failed': 'The ephemeris status could not be loaded.',
  'charts.zw.school': 'School',
  'charts.zw.pack': 'Chart-data pack',
  'charts.zw.changed': 'Stars the pack moved or added',
  'charts.set.saved': 'Chart settings saved. Charts are recalculated when you open them.',

  // Chart wheel (ChartWheel.svelte): the picture's title and description, short sign names for the ring, angle marks, retrograde letter.
  'charts.wheel.title': 'Natal chart wheel',
  'charts.wheel.desc':
    'Natal chart wheel: the zodiac signs, the planets and points at their positions, and the aspect lines between them.',
  'charts.wheel.caption':
    'Chart wheel: a drawing of the same numbers as the tables below. The tables are the full record.',
  'charts.wheel.captionMinimal':
    'Chart wheel with symbols only. Show the written details to see the names and the tables.',
  'charts.wheel.captionNoHouses':
    'Chart wheel with the planets only: the houses and angles need the birth place.',
  'charts.wheel.legend': 'Aspect lines in the wheel',
  'charts.wheel.sign.aries': 'Ari',
  'charts.wheel.sign.taurus': 'Tau',
  'charts.wheel.sign.gemini': 'Gem',
  'charts.wheel.sign.cancer': 'Can',
  'charts.wheel.sign.leo': 'Leo',
  'charts.wheel.sign.virgo': 'Vir',
  'charts.wheel.sign.libra': 'Lib',
  'charts.wheel.sign.scorpio': 'Sco',
  'charts.wheel.sign.sagittarius': 'Sag',
  'charts.wheel.sign.capricorn': 'Cap',
  'charts.wheel.sign.aquarius': 'Aqu',
  'charts.wheel.sign.pisces': 'Pis',
  'charts.wheel.asc': 'ASC',
  'charts.wheel.mc': 'MC',
  'charts.wheel.retro': 'Rx',

  // The interactive chart picture (SceneFigure.svelte, ADR-0068): the words every chart picture shares.
  'charts.fig.skip': 'Skip to the table',
  'charts.fig.zoom': 'Zoom',
  'charts.fig.layers': 'Layers',
  'charts.fig.pinned': 'Pinned: {name}',
  'charts.fig.cleared': 'Selection cleared.',
  // The name of an (i) whose text is the GROUP's (ADR-0085); it follows "About" in the help words: "About Mercury (see Planet)".
  'charts.fig.via': '{mark} (see {group})',
  'charts.fig.scroll': 'Scroll sideways to see the whole picture, or zoom, or read the table.',
  'charts.fig.keys':
    'Keyboard: Tab enters the picture, the arrow keys move, Enter or Space pins, Esc clears.',

  // The Western wheel as an interactive picture (ChartWheel.svelte, ADR-0069): layer names, the words of the scene, the label of
  // each mark (the text of its table row), the chips row and the element and modality counts.
  'charts.wl.signs': 'Signs',
  'charts.wl.houses': 'Houses and numbers',
  'charts.wl.angles': 'Angles',
  'charts.wl.aspects-major': 'Major aspects',
  'charts.wl.aspects-minor': 'Minor aspects',
  'charts.wl.degrees': 'Degrees',
  'charts.wl.retrograde': 'Retrograde marks',
  'charts.wl.aspect-grid': 'Aspect grid',
  'charts.wl.transit': 'Transit ring, {date}',
  'charts.wheel.facts':
    'Western natal wheel, {houses}, {zodiac}, {bodies} bodies, {aspects} aspects; the tables below hold every number.',
  'charts.wheel.housesWith': '{system} houses',
  'charts.wheel.housesNone': 'no houses',
  'charts.wheel.tropical': 'tropical',
  'charts.wheel.sidereal': 'sidereal',
  'charts.wheel.noPlace': 'The birth place is not part of this picture.',
  'charts.wheel.transitCaption': 'Transit {date}',
  'charts.wheel.transitDesc':
    'The outer ring shows the transiting bodies as of {date}, with {count} aspects to the natal chart.',
  'charts.wheel.gridTitle': 'Aspect grid',
  'charts.wheel.gridDesc':
    'Aspect grid: {bodies} bodies, {aspects} aspects; the aspects table holds every number.',
  'charts.wheel.aspectLine': '{a} {aspect} {b}, orb {orb}°',
  'charts.wm.body': '{name}, {sign} {degree}°, {motion}',
  'charts.wm.bodyHouse': '{name}, {sign} {degree}°, house {house}, {motion}',
  'charts.wm.aspect': '{a} {aspect} {b}, orb {orb} degrees',
  'charts.wm.house': 'House {house}, cusp {sign} {degree}°',
  'charts.wm.sign': '{sign}: {bodies}',
  'charts.wm.signEmpty': '{sign}: no bodies',
  'charts.wm.chips': 'Pin a body',
  'charts.wm.keys':
    'Keyboard: Tab enters the picture, Left and Right move between bodies, Home and End go to the first and the last, Up and Down jump between the bodies, the aspect lines, the grid, the signs and the houses, Enter or Space pins, Esc clears.',
  'charts.wc.caption': 'Elements and modalities of the natal bodies ({count} counted)',
  'charts.wc.group': 'Group',
  'charts.wc.count': 'Bodies',
  'charts.wc.elements': 'Elements',
  'charts.wc.modalities': 'Modalities',
  'charts.wc.fire': 'Fire',
  'charts.wc.earth': 'Earth',
  'charts.wc.air': 'Air',
  'charts.wc.water': 'Water',
  'charts.wc.cardinal': 'Cardinal',
  'charts.wc.fixed': 'Fixed',
  'charts.wc.mutable': 'Mutable',

  // The 紫微 picture (ZiweiChart.svelte): its title and words, and its controls.
  'charts.zw.fig.title': 'Zi Wei Dou Shu chart',
  'charts.zw.fig.desc':
    'Zi Wei Dou Shu chart: twelve palaces with their stars and the summary in the centre; {marks} mark Hua Lu, Hua Quan, Hua Ke and Hua Ji.',
  'charts.zw.fig.note': 'A calculation, not an interpretation.',
  'charts.zw.fig.caption':
    'Palace picture: a drawing of the same numbers as the table. The table is the full record.',
  'charts.zw.fig.life': 'Life',
  'charts.zw.fig.bodyTag': 'Body',
  'charts.zw.fig.origin': 'Origin',
  'charts.zw.solar': '公历 · solar date',
  'charts.zw.hour': '时辰 · hour',
  'charts.zw.yinyang': '阴阳男女 · yin or yang, sex',
  'charts.zw.yin': 'Yin',
  'charts.zw.yang': 'Yang',
  'charts.zw.male': 'male',
  'charts.zw.female': 'female',
  'charts.zw.hua.lu': '化禄 · Hua Lu',
  'charts.zw.hua.quan': '化权 · Hua Quan',
  'charts.zw.hua.ke': '化科 · Hua Ke',
  'charts.zw.hua.ji': '化忌 · Hua Ji',
  'charts.zw.natal': '本命 · natal',
  'charts.zw.hourly': '流时 · hourly',
  'charts.zw.period': 'Period shown',
  'charts.zw.layout': 'Star names',
  'charts.zw.layout.horizontal': 'Horizontal',
  'charts.zw.layout.vertical': 'Vertical',
  'charts.zw.gods': 'Show the 神煞 rows (博士, 将前, 岁前)',
  'charts.zw.fly': '飞化 lines from the pinned palace (where its stem sends 禄, 权, 科 and 忌)',

  // The person page's chart card and the print view (M7.4, ADR-0072).
  'charts.card.title': 'The chart at a glance',
  'charts.card.open': 'Open charts',
  'charts.card.life': '命宫 · life palace',
  'charts.card.approx':
    'Approximate birth time: the double hour and what depends on it may be wrong.',
  'charts.print.link': 'Print view',
  'charts.print.button': 'Print or save as PDF',
  'charts.print.back': 'Back to the person',
  'charts.print.note':
    'For printing on paper or saving as a PDF with your browser. This is your own screen, not an export: nothing is recorded. The name, birth data and place appear as they do on the page, so keep the printout private.',
  // Saving a chart as a picture (M7.5b, ADR-0073)
  'charts.export.button': 'Save as a picture',
  'charts.export.title': 'Save this chart as a picture',
  'charts.export.lead':
    'Makes a picture file of the chart as it is on the page now, as an SVG or a PNG. Nothing is saved until you choose Download.',
  'charts.export.kind.western': 'Western wheel',
  'charts.export.kind.ziwei': '紫微斗数 palaces',
  'charts.export.kind.bazi-pillars': '八字 pillars',
  'charts.export.kind.bazi-sky': '八字 sky at birth',
  'charts.export.kind.vedic-north': 'Vedic, North Indian layout',
  'charts.export.kind.vedic-south': 'Vedic, South Indian layout',
  'charts.export.kind.mesoamerican-birth': 'Mesoamerican birth day',
  'charts.export.kind.fengshui-mansions': 'Feng Shui, Eight Mansions compass',
  'charts.export.kind.fengshui-plate': 'Feng Shui, Flying Stars plate',
  'charts.export.kind.vedic-dasha': 'Vedic, dasha periods',
  'charts.export.kind.vedic-nakshatra': 'Vedic, nakshatra ring',
  'charts.export.kind.numerology-pinnacles': 'Numerology, pinnacles and challenges',
  'charts.export.kind.hebrew-year': 'Hebrew year and Omer count',
  'charts.export.pick': 'Picture',
  'charts.export.header': 'Header above the picture',
  'charts.export.header.minimal': 'Minimal',
  'charts.export.header.minimalHint':
    'The chart type, the date it is read at and the options used.',
  'charts.export.header.label': 'With label',
  'charts.export.header.labelHint':
    'Adds this person’s pseudonym as a label. The file never carries the real name.',
  'charts.export.header.full': 'Full',
  'charts.export.header.fullHint':
    'Adds the label, and writes the birth date and time in words, and the birth place if one is recorded.',
  'charts.export.theme': 'Colours',
  'charts.export.theme.light': 'Light',
  'charts.export.theme.dark': 'Dark',
  'charts.export.theme.print': 'Print',
  'charts.export.themeHint': 'Print is black on white, with greys instead of colours.',
  'charts.export.same':
    'Layers, detail and the other display choices are taken from the chart on the page as it is now. Change them there.',
  'charts.export.preview': 'Preview',
  'charts.export.previewAlt':
    'Preview of the picture to be saved: {kind}, {theme} colours, {header} header.',
  'charts.export.loading': 'Making the preview…',
  'charts.export.updated': 'Preview updated.',
  'charts.export.busy': 'Another picture is being made. Trying again in a moment…',
  'charts.export.stopWaiting': 'Stop waiting',
  'charts.export.fix.defaults': 'Redaction for files',
  'charts.export.refused.consent':
    '{name} has not allowed exports, so no picture of this chart can be saved. Record consent first.',
  'charts.export.refused.birth':
    '{why, select, strip {A stripped export never lets a chart leave, because a chart carries the birth date and time. Choose a lighter redaction for files, or for this person.} coarse {Reading dates are set to show the month only, which keeps charts at home, because a chart carries the exact birth date and time. Turn that setting off to save a picture.} other {{name} appears under a pseudonym when something is saved to a file, and “Keep full birth dates and times” is off, so the birth date and time stay in the app. A chart carries them. Change either to save a picture.}}',
  'charts.export.refused.header':
    'The full header writes the birth place, and under your settings places stay at home. Choose “With label” or “Minimal”, or turn on “Keep place names”, or set the redaction for files to None.',
  'charts.export.refused.place':
    'The North Indian chart is drawn from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting. The South Indian chart does not need it.',
  'charts.export.refused.placeAv':
    'The Ashtakavarga points are counted from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting.',
  'charts.export.refused.off': 'The Vedic chart is switched off in Settings.',
  'charts.export.refused.division':
    'This division is not in the chart, so no file was made. Switch the divisional charts on in Settings, choose another division, or save the birth chart (D1).',
  'charts.export.planetsOnly':
    'The birth place may not leave under your settings, so the file shows the planets only: no houses, no Ascendant or Midheaven and no house numbers. The picture says so on its face. To include them, turn on “Keep place names”, or set the redaction for files to None.',
  'charts.export.err.tooBig':
    'This picture is too detailed to save as a file. Switch off some layers or choose fewer details on the chart, then try again.',
  'charts.export.err.slow':
    'Making the picture took too long. Try again, with fewer layers if it keeps happening.',
  'charts.export.err.scene':
    'This chart has text that the picture cannot carry safely, so it cannot be saved.',
  'charts.export.err.calc':
    'This chart cannot be calculated right now, so there is nothing to save. The chart section says why.',
  'charts.export.err.network': 'The server could not be reached.',
  'charts.export.err.other': 'The picture could not be made.',
  'charts.export.notSaved': 'Nothing was saved, and nothing was recorded.',
  'charts.export.download': 'Download SVG',
  'charts.export.saved':
    'Saved {file}. It is recorded under “What has left the system about this entry”.',
  'charts.export.leaves': 'What this file shows',
  'charts.export.leaves.birth':
    'This picture shows the birth date and time of {header, select, minimal {this person} other {this person, under the pseudonym on its label}}: the chart is worked out from them, so anyone who has the file can work them back out.',
  'charts.export.leaves.written':
    'The header writes the birth date and time in words, and the birth place if one is recorded.',
  'charts.export.leaves.ziwei':
    'The 紫微 chart writes the solar and lunar birth date and the double-hour on its face, whatever the header.',
  'charts.export.leaves.angles':
    'The Ascendant and the Midheaven are in the picture. With the birth time they show where this person was born, to within about a kilometre.',
  'charts.export.leaves.vedic':
    'The chart as the Ascendant’s sign and the signs of the nine grahas, no place name.',
  'charts.export.leaves.anyone': 'Anyone who gets the file can read all of this.',
  'charts.export.leaves.record':
    'Saving is recorded under “What has left the system about this entry”: when, which chart, the file type, the colours and the header. The record does not hold the picture. The preview records nothing.',
  'charts.export.leaves.clean':
    '{header, select, full {The file holds no name, no alias and no latitude or longitude.} other {The file holds no name, no alias, no place name and no latitude or longitude.}} {format, select, png {It is only pixels, with no embedded metadata: no EXIF, no XMP, no colour profile and no text chunks.} other {It is only drawn shapes and text: no script, no links, no hidden data fields and no metadata.}}',
  'charts.export.record.format':
    '{format, select, svg {Saved as an SVG file} png {Saved as a PNG picture} other {Saved as a file}}',
  'charts.export.record.what':
    '{chart}, {theme, select, light {light} dark {dark} print {print} other {}} colours, {header, select, minimal {minimal header} label {header with label} full {full header} other {header}}, read as of {date}',
  // A saved picture of a diagram pack that this install does not have (ADR-0132): the record still reads, with the pack named by id.
  'charts.export.record.packMissing':
    '{pack}, diagram pack not installed, {theme, select, light {light} dark {dark} print {print} other {}} colours, {header, select, minimal {minimal header} label {header with label} full {full header} other {header}}, read as of {date}',
  'charts.export.footNote':
    'Anyone who gets this file can read the birth date and time it shows. Everything it shows is listed under “What this file shows”.',
  // SVG or PNG, and how the text is drawn (M7.6b, ADR-0074)
  'charts.export.format': 'File type',
  'charts.export.format.svg': 'SVG',
  'charts.export.format.png': 'PNG',
  'charts.export.format.svgHint':
    'A vector file, sharp at any size. Opens in a browser or a drawing program.',
  'charts.export.format.pngHint':
    'A picture made of pixels, for slides, chats and anywhere an SVG is not taken.',
  'charts.export.text': 'Text in the picture',
  'charts.export.text.shapes': 'Text drawn as shapes',
  'charts.export.text.shapesHint': 'Looks the same everywhere. This is the default.',
  'charts.export.text.live': 'Editable text',
  'charts.export.text.liveHint':
    'May look different in other programs, which choose their own font.',
  'charts.export.text.png':
    'A PNG always has its text drawn as shapes, so it looks the same everywhere.',
  'charts.export.size': 'Size',
  'charts.export.size.small': 'Small, 1200 px',
  'charts.export.size.medium': 'Medium, 2400 px',
  'charts.export.size.large': 'Large, 4096 px',
  'charts.export.sizeHint': 'Pixels on the long side. A larger size makes a larger file.',
  'charts.export.background': 'Background',
  'charts.export.background.paper': 'Paper colour',
  'charts.export.background.transparent': 'Transparent',
  'charts.export.backgroundHint':
    'Transparent leaves out the paper colour. The lines and letters keep the colours chosen above.',
  'charts.export.downloadPng': 'Download PNG',
  'charts.export.refused.glyph':
    '{cause, select, pack {A name from a chart data pack has a character that cannot be drawn as shapes. No picture was made. Choose an SVG with editable text.} both {The label or the birth place line in the header has a character that cannot be drawn as shapes (an uncommon Chinese character, for example). No picture was made.} other {The label in the header has a character that cannot be drawn as shapes. No picture was made.}}',
  'charts.export.glyph.short': 'Use the short header',
  'charts.export.glyph.live': 'Use editable text',
  'charts.export.leaves.text':
    '{mode, select, live {The text is real text: another program may show it in a different font, and it can be selected and searched.} png {The letters are part of the picture, so they cannot be selected or searched.} other {The letters are drawn as shapes, so they cannot be selected or searched. Only the title and description, which screen readers use, are plain text.}}',

  // Mesoamerican calendars (MM.3a, SPEC §12.9): the headings follow the chart language, the sign and period names are the pack's own.
  'charts.mm.longCount': 'Long Count',
  'charts.mm.tzolkin': "Tzolk'in",
  'charts.mm.haab': 'Haab',
  'charts.mm.calendarRound': 'Calendar Round',
  'charts.mm.group': 'Thirteen-day group',
  'charts.mm.lord': 'Lord of the Night',
  'charts.mm.bearer': 'Year bearer',
  'charts.mm.aztec': 'Aztec day',
  'charts.mm.number': 'Number',
  'charts.mm.sign': 'Sign',
  'charts.mm.day': 'Day',
  'charts.mm.dayFromZero': '{n} (counted from 0)',
  'charts.mm.period': 'Period',
  'charts.mm.units': 'Units, in order',
  'charts.mm.correlation': 'Correlation',
  'charts.mm.linear': 'A linear count: it goes on after 13.0.0.0.0.',
  'charts.mm.oneDay': 'A calendar day (midnight to midnight) gives one day count.',
  'charts.mm.groupNo': 'Group',
  'charts.mm.ofTwenty': '{n} of 20',
  'charts.mm.ofThirteen': '{n} of 13',
  'charts.mm.beginsOn': 'Begins on',
  'charts.mm.designation': 'Designation',
  'charts.mm.haabPosition': 'Haab position',
  'charts.mm.bearerNote':
    "The Tzolk'in day of the latest day on or before this one that is at Haab position {offset}.",
  'charts.mm.alignment': 'Alignment',
  'charts.mm.kiche': "K'iche'",
  // The credit line of the glyph set, under the Tzolk'in table: the set's own name, licence and credit, as its manifest wrote them.
  'charts.mm.glyphs': 'Glyphs: {name}. {licence}. {attribution}',
  'charts.mm.glyphsPlain': 'Glyphs: {name}. {licence}.',
  // The Dreamspell count (R-3a4, ADR-0133): a modern count (1990), not the traditional one; names and numbers only, the positions are plain words.
  'charts.mm.dreamspell': 'Dreamspell count (modern, 1990), not the traditional count',
  'charts.mm.ds.position': 'Position',
  'charts.mm.ds.kin': 'Kin',
  'charts.mm.ds.tone': 'Tone',
  'charts.mm.ds.seal': 'Seal',
  'charts.mm.ds.centre': 'Centre',
  'charts.mm.ds.top': 'Top',
  'charts.mm.ds.right': 'Right',
  'charts.mm.ds.left': 'Left',
  'charts.mm.ds.bottom': 'Bottom',
  'charts.mm.ds.leapDay': 'No Dreamspell kin on 29 February (the day is not counted).',
  'charts.mm.ds.notInPack': 'The school names no Dreamspell row, so nothing is computed.',
  'charts.mm.ds.row': 'Convention row: {row}',
  'charts.mm.ds.draft': 'The Guide table is a draft.',
  // The picture of the birth day (MM.D, wave 1). The words drawn in the picture are core's `mesoamerican-birth-strings.ts`, the very
  // table a saved file is written with, so the screen and the file say the same; these are the tab's own switches and notes.
  'charts.mm.pic.view': 'Show the chart as',
  'charts.mm.pic.viewTable': 'Table',
  'charts.mm.pic.viewPicture': 'Picture and table',
  'charts.mm.pic.detail': 'Detail',
  'charts.mm.pic.detail.glyphs': 'Numerals and numbers only',
  'charts.mm.pic.detail.labelled': 'Numerals, numbers and names',
  'charts.mm.pic.detail.full': 'Every detail',
  'charts.mm.pic.leaves':
    "The birth date as calendar positions: the Long Count, the Tzolk'in, the Haab, the Calendar Round, the thirteen-day group, the Lord of the Night, the year bearer, the Aztec day and the Dreamspell count. No place name.",
  'charts.mm.pic.off': 'The Mesoamerican calendars are switched off in Settings.',

  // Hebrew date (MM.3b, SPEC §12.10): the headings follow the chart language, the month and name spellings are the pack's own.
  'charts.he.date': 'Hebrew date',
  'charts.he.omer': 'Omer count',
  'charts.he.angel': 'The 72 names',
  'charts.he.year': 'Year',
  'charts.he.month': 'Month',
  'charts.he.day': 'Day',
  'charts.he.yearType': 'Year type',
  'charts.he.leap': 'Leap year (13 months)',
  'charts.he.common': 'Common year (12 months)',
  'charts.he.begins': 'The day begins',
  'charts.he.atMidnight': 'At civil midnight (the date is that of the civil day)',
  'charts.he.atSunset':
    "At sunset at the birth place (the Sun's upper limb at the horizon, with refraction)",
  'charts.he.omerDay': 'Day of the count',
  'charts.he.ofFortyNine': '{n} of 49',
  'charts.he.pairing': 'Pairing',
  'charts.he.omerOutside': 'Not in the count (the count runs from 16 Nisan to 5 Sivan).',
  'charts.he.angelNone': 'Not dated: no dating is chosen.',
  'charts.he.angelTime':
    'Not named: the name changes within this civil day, so the time of birth is needed.',
  'charts.he.angelNumber': 'Number',
  'charts.he.angelName': 'Name',
  'charts.he.ofSeventyTwo': '{n} of 72',
  'charts.he.dating':
    "Dated by the pack's own reading: the Sun's tropical longitude at the time of birth, in arcs of 5 degrees from 0 degrees Aries. The width, the start and the order are the pack's reading, not a source's words.",
  'charts.he.pic.sefirot': 'The seven names of the count, in order',
  'charts.he.withheld':
    'Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export.',
  'charts.he.approx':
    "The birth time is approximate, so a date that turns at sunset, or a name dated by the Sun's position, may be wrong.",

  // Human Design (MM.6, SPEC §12.12): ids and numbers only. No name of a gate, channel, centre, type or authority, and nothing says what
  // an id or a number means (P2); the headings follow the chart language.
  'charts.hd.moment': 'Design moment',
  'charts.hd.instant': 'Instant (UTC)',
  'charts.hd.momentNote':
    'The instant at which the Sun stood 88 degrees of longitude behind its birth longitude.',
  'charts.hd.birth': 'At birth',
  'charts.hd.design': 'At the design moment',
  'charts.hd.cell': 'Cell (gate.line.colour.tone.base)',
  'charts.hd.summary': 'Summary',
  'charts.hd.centres': 'Defined centres',
  'charts.hd.channels': 'Defined channels',
  'charts.hd.type': 'Type',
  'charts.hd.authority': 'Authority',
  'charts.hd.profile': 'Profile',
  'charts.hd.areas': 'Areas',
  'charts.hd.angleGates': 'Angle and gates',
  'charts.hd.angle': 'Angle',
  'charts.hd.gates': 'Gates (the Sun and the Earth at birth, then at the design moment)',
  'charts.hd.none': 'none',
  'charts.hd.node': 'Node',
  'charts.hd.ephemeris': 'Ephemeris',
  // The picture of the centres and channels (MM.D wave 4): the heads of its two table twins and the line of the Save dialog. Ids and
  // numbers only; nothing here says what a centre, a channel or a gate is (P2).
  'charts.hd.pic.centres': 'Centres',
  'charts.hd.pic.channels': 'Channels',
  'charts.hd.pic.status': 'Status',
  'charts.hd.pic.leaves':
    'The nine centres and the 36 channels with the number of the gate at each end, and which of them the chart lists as defined, worked out from the birth date and time. No place name.',

  // Vedic (MM.5a, SPEC §12.13): names and numbers only. The names of a rashi, nakshatra, dignity, tithi, yoga, karana, hora lord, part of the
  // day and choghadiya slot come from the payload (the pack's own spellings) and no sentence here says what any of them means (P2).
  'charts.vd.grahas': 'Grahas',
  'charts.vd.lagna': 'Lagna (Ascendant)',
  'charts.vd.houses': 'Houses',
  'charts.vd.dasha': 'Dasha',
  'charts.vd.running': 'Running periods',
  'charts.vd.panchang': 'Panchang',
  'charts.vd.day': 'Sunrise, sunset and the parts of the day',
  'charts.vd.graha': 'Graha',
  'charts.vd.longitude': 'Sidereal longitude',
  'charts.vd.rashi': 'Rashi',
  'charts.vd.degree': 'Degrees in the rashi',
  'charts.vd.nakshatra': 'Nakshatra',
  'charts.vd.pada': 'Pada',
  'charts.vd.lord': 'Lord',
  'charts.vd.retrograde': 'Retrograde',
  'charts.vd.house': 'House',
  'charts.vd.dignity': 'Dignity',
  'charts.vd.yes': 'yes',
  'charts.vd.no': 'no',
  'charts.vd.housesCaption': 'Houses ({system})',
  'charts.vd.system': 'System',
  'charts.vd.yearLength': 'Year length',
  'charts.vd.yearLengthValue': '{id}, {days} days',
  'charts.vd.birthLord': 'Lord at birth',
  'charts.vd.balance': 'Balance at birth',
  'charts.vd.balanceValue': '{years} years, {days} days',
  'charts.vd.firstNote':
    'The first period began before the birth: its start is where the whole period began, and the balance is what was left of it at birth.',
  'charts.vd.level': 'Level',
  'charts.vd.begins': 'Begins',
  'charts.vd.ends': 'Ends',
  'charts.vd.levelTwo': 'Levels 1 and 2',
  'charts.vd.levelThree': 'Level 3, {lord}',
  'charts.vd.asOf': 'As of (UTC)',
  'charts.vd.notCommon': 'not in common use',
  'charts.vd.runningNone': 'None: the read-as-of date falls outside the periods listed above.',
  'charts.vd.element': 'Element',
  'charts.vd.value': 'Value',
  'charts.vd.tithi': 'Tithi',
  'charts.vd.tithiNumber': 'Tithi number',
  'charts.vd.paksha': 'Paksha',
  'charts.vd.yoga': 'Yoga',
  'charts.vd.yogaNumber': 'Yoga number',
  'charts.vd.karana': 'Karana',
  'charts.vd.karanaNumber': 'Karana number',
  'charts.vd.weekday': 'Weekday',
  'charts.vd.vara': 'Vara',
  'charts.vd.sunrise': 'Sunrise (UTC)',
  'charts.vd.sunset': 'Sunset (UTC)',
  'charts.vd.nextSunrise': 'Next sunrise (UTC)',
  'charts.vd.windows': 'Parts of the day',
  'charts.vd.window': 'Name',
  'charts.vd.hora': 'Hora {n}, {lord}',
  'charts.vd.choghadiya': 'Choghadiya, {period} slot {n}, {name}',
  'charts.vd.periodDay': 'day',
  'charts.vd.periodNight': 'night',
  'charts.vd.part':
    '{reason, select, location_required {Not shown: this part needs the birth place (latitude and longitude).} place_withheld {Not shown: the birth place is not part of this export.} no_sunrise {There is no sunrise on this day at this place (polar day or night).} other {Not shown.}}',
  'charts.vd.ayanamsa': 'Ayanamsa',
  'charts.vd.node': 'Node',
  'charts.vd.houseSystem': 'House system',
  'charts.vd.dayBegins': 'Day begins',
  'charts.vd.ephemeris': 'Ephemeris',
  'charts.vd.sunday': 'Sunday',
  'charts.vd.monday': 'Monday',
  'charts.vd.tuesday': 'Tuesday',
  'charts.vd.wednesday': 'Wednesday',
  'charts.vd.thursday': 'Thursday',
  'charts.vd.friday': 'Friday',
  'charts.vd.saturday': 'Saturday',
  // The Vedic blocks (SPEC §12.13, MM.5b and MM.5d): names and numbers only. No sentence says what a division, a point, a count or a placement means (P2).
  'charts.vd.vargas': 'Divisional charts (Vargas)',
  'charts.vd.vargasSet': 'Set: {set}; rules: {rules}',
  'charts.vd.vargasCaption':
    'The rashi that each graha and the Ascendant fall in, for each division',
  'charts.vd.varga': 'Varga',
  'charts.vd.division': 'Division',
  'charts.vd.ascendant': 'Ascendant',
  'charts.vd.ashtakavarga': 'Ashtakavarga',
  'charts.vd.tableLine': 'Pack: {pack}; table: {id}',
  'charts.vd.setLine': 'Pack: {pack}; set: {id}',
  'charts.vd.pointsCaption': 'Points in each rashi, for each graha and the Ascendant',
  'charts.vd.sevenAdded': 'Seven added',
  'charts.vd.ruleHeld': 'Rule held',
  'charts.vd.searched': 'Searched: {rules}',
  'charts.vd.notSearched': 'Not searched: rule {rule}, {reference}. {why}',
  'charts.vd.heldHouse':
    '{graha} is in house {house} from {reference}, counted by signs (pack {pack}, rule {rule}, source: {source})',
  'charts.vd.heldHouseAsOf':
    '{graha}, at {at}, is in house {house} from {reference}, counted by signs (pack {pack}, rule {rule}, source: {source})',
  'charts.vd.heldArc':
    'All the grahas of the rule lie in the seven signs counted from the sign of {node}, by whole signs (pack {pack}, rule {rule}, source: {source})',
  'charts.vd.ref.lagna': 'the Ascendant',
  'charts.vd.ref.moon': 'the Moon',
  'charts.vd.ref.venus': 'Venus',
  'charts.vd.notInPack.vargas':
    'The active pack has no divisional-chart table: choose a pack that has one, or switch the block off.',
  'charts.vd.notInPack.ashtakavarga': 'This pack has no Ashtakavarga table.',
  'charts.vd.notInPack.rule_held': 'This pack has no rule table.',
  'charts.vd.notLoaded': 'Not shown: the position at the as-of instant could not be computed.',

  // The North and South Indian pictures of the Vedic chart (MM.5f, docs/handoffs/mm-5f-status.md section 6). Names and numbers only (P2):
  // no sentence says what a sign, a house, a graha or a mark means. The words of the picture (`fig`, `asc`, `retro`, `abbr`) are the
  // words of core's `vedic-square-strings.ts`, which a saved file uses, so the screen and the file say the same.
  'charts.vd.view': 'Show the chart as',
  'charts.vd.viewTable': 'Table',
  'charts.vd.viewPicture': 'Picture and table',
  'charts.vd.layout': 'Layout',
  'charts.vd.layout.north': 'North Indian (diamond)',
  'charts.vd.layout.south': 'South Indian (square)',
  'charts.vd.layout.dasha': 'Dasha periods (bars)',
  'charts.vd.layout.nakshatra': 'Nakshatra ring',
  'charts.vd.detail': 'Detail',
  'charts.vd.detail.glyphs': 'Abbreviations only',
  'charts.vd.detail.labelled': 'Sign numbers and marks',
  'charts.vd.detail.full': 'And whole degrees',
  'charts.vd.fig.northTitle': 'Vedic chart, North Indian layout',
  'charts.vd.fig.southTitle': 'Vedic chart, South Indian layout',
  'charts.vd.fig.northDesc':
    'North Indian chart: the twelve houses, each with the number of its sign and the grahas in it.',
  'charts.vd.fig.northDescPlain':
    'North Indian chart: the twelve houses, each with the grahas in it.',
  'charts.vd.fig.southDesc':
    'South Indian chart: the twelve signs in fixed boxes, with the grahas in each and the Ascendant marked.',
  'charts.vd.fig.southDescNoAsc':
    'South Indian chart: the twelve signs in fixed boxes, with the grahas in each.',
  'charts.vd.fig.bySign':
    'Drawn by sign: each box is a whole sign, counted from the sign of the Ascendant.',
  // The division of the two squares (MM.D V-3). `fig.division` is the word of core's `vedic-square-strings.ts` that a saved file uses before the
  // number (`Division D9, Navamsa`); the others are plain sentences about what can be drawn, none of them says what a division means (P2).
  'charts.vd.fig.division': 'Division',
  'charts.vd.division.off':
    'The divisional charts are switched off, so only the birth chart (D1) can be drawn. Switch them on in the chart settings (Vedic, Divisional charts).',
  'charts.vd.division.notHeld':
    'The set of divisions in use does not hold this division: choose another division, or another set in the chart settings.',
  'charts.vd.fig.box.north': 'House {house}, sign {sign}, {rashi}: {grahas}',
  'charts.vd.fig.box.south': 'Sign {sign}, {rashi}: {grahas}',
  'charts.vd.fig.ascendant': 'Ascendant',
  'charts.vd.fig.noGrahas': 'no grahas',
  'charts.vd.fig.retro': 'retrograde',
  'charts.vd.north.needsPlace':
    'The North Indian chart is drawn from the Ascendant, and the Ascendant needs the birth place. Add the place, or choose the South Indian chart.',
  'charts.vd.nk.table': 'Nakshatra of each graha',
  'charts.vd.nk.number': 'Number in the ring',
  'charts.vd.asc': 'Asc',
  'charts.vd.retro': 'R',
  'charts.vd.abbr.sun': 'Su',
  'charts.vd.abbr.moon': 'Mo',
  'charts.vd.abbr.mars': 'Ma',
  'charts.vd.abbr.mercury': 'Me',
  'charts.vd.abbr.jupiter': 'Ju',
  'charts.vd.abbr.venus': 'Ve',
  'charts.vd.abbr.saturn': 'Sa',
  'charts.vd.abbr.rahu': 'Ra',
  'charts.vd.abbr.ketu': 'Ke',

  // Feng Shui (MM.7, SPEC §12.14): names and numbers only. The names of a mansion, trigram, group, mountain, branch, killing and star come
  // from the payload (the pack's own, pinyin with the Chinese) and no sentence here says what any of them, or a direction, palace, period
  // or year, means (P2). The eight mansions are in compass order with no grouping; nothing here is a verdict.
  'charts.fs.kua': 'Kua',
  'charts.fs.flying': 'Flying Stars',
  'charts.fs.annual': 'Annual stars',
  'charts.fs.mansions': 'Eight mansions',
  'charts.fs.palaces': 'The nine palaces',
  'charts.fs.positions': 'Tai Sui and the Three Killings',
  'charts.fs.month': 'Month',
  'charts.fs.annualPlate': 'Annual plate',
  'charts.fs.monthPlate': 'Monthly plate',
  'charts.fs.year': 'Year read',
  'charts.fs.yearFrom': 'Year read from',
  'charts.fs.at.lichun': '立春',
  'charts.fs.at.lunar_new_year': 'lunar new year',
  'charts.fs.raw': 'Raw number',
  'charts.fs.number': 'Kua number',
  'charts.fs.trigram': 'Trigram',
  'charts.fs.group': 'Group',
  'charts.fs.direction': 'Direction',
  'charts.fs.mansion': 'Mansion',
  'charts.fs.facing': 'Facing (degrees)',
  'charts.fs.facingMountain': 'Facing mountain',
  'charts.fs.facingPalace': 'Facing palace',
  'charts.fs.sitMountain': 'Sitting mountain',
  'charts.fs.sitPalace': 'Sitting palace',
  'charts.fs.period': 'Period',
  'charts.fs.periodFrom': 'Period taken from',
  'charts.fs.typed': 'typed',
  'charts.fs.fromDate': 'the date',
  'charts.fs.mountainCentre': 'Mountain plate centre',
  'charts.fs.mountainFlight': 'Mountain plate flight',
  'charts.fs.waterCentre': 'Water plate centre',
  'charts.fs.waterFlight': 'Water plate flight',
  'charts.fs.forward': 'forward',
  'charts.fs.reverse': 'reverse',
  'charts.fs.palace': 'Palace',
  'charts.fs.base': 'Base',
  'charts.fs.mountain': 'Mountain',
  'charts.fs.water': 'Water',
  'charts.fs.star': 'Star',
  'charts.fs.target': 'Target',
  'charts.fs.annualYear': 'Year',
  'charts.fs.centreStar': 'Centre star',
  'charts.fs.star5': 'Star 5 in the palace',
  'charts.fs.taiSui': 'Tai Sui',
  'charts.fs.name': 'Name',
  'charts.fs.branch': 'Branch',
  'charts.fs.monthIndex': 'Month number (the month of 寅 is 1)',
  'charts.fs.library': 'Calendar library',
  'charts.fs.compass.N': 'N',
  'charts.fs.compass.NE': 'NE',
  'charts.fs.compass.E': 'E',
  'charts.fs.compass.SE': 'SE',
  'charts.fs.compass.S': 'S',
  'charts.fs.compass.SW': 'SW',
  'charts.fs.compass.W': 'W',
  'charts.fs.compass.NW': 'NW',
  'charts.fs.compass.centre': 'centre',
  'charts.fs.compassFixed':
    'Facing as measured with a compass; no correction for magnetic declination is applied.',
  'charts.fs.turn': 'Years and months turn at 00:00 of the 立春 and 節 dates.',
  'charts.fs.original':
    'No replacement star is applied: this is the original chart. The flight direction of each plate follows a rule fitted to published charts, not quoted from a text.',
  'charts.fs.palaceOrder':
    'Palaces are listed in the drawing order (South at the top, left to right).',
  'charts.fs.approx': 'The birth time is approximate: the year read may be wrong.',
  'charts.fs.part':
    '{reason, select, birth_missing {Not shown: no date of birth is recorded. No time of day is needed, except on the day the year changes.} gender_missing {Not shown: the Kua number is read from a date of birth and a gender, and no gender is recorded.} gender_unsupported {Not shown: the Kua number is calculated for female or male. Choose which one to use for the gender “other” in the chart settings.} birth_time_unknown {Not shown: the date is the day the year changes at 立春, and the time of day is not known, so the year cannot be told. Seshatlas never guesses one.} facing_missing {Not shown: no facing is recorded. The Flying Stars are read from the facing of a property.} period_missing {Not shown: no period is typed and there is no date to read one from. Type the period, or the date the property began.} date_out_of_range {Not shown: the date is outside the dates this chart is worked out for, {from} to {to}. Seshatlas does not guess outside them.} target_required {Not shown: no year or date is typed in Settings. There is no default.} other {Not shown.}}',
  // The pictures of the Feng Shui chart (MM.D, wave 1): the compass of the Eight Mansions and the Flying Stars plate. The words drawn in
  // them are core's `feng-shui-strings.ts`, the table a saved file is written with; these are the tab's own switches and notes. Names
  // and numbers only (P2): nothing here says what a direction, a mansion, a star or a plate means.
  'charts.fs.pic.view': 'Show the chart as',
  'charts.fs.pic.viewTable': 'Table',
  'charts.fs.pic.viewPicture': 'Picture and table',
  'charts.fs.pic.detail': 'Detail',
  'charts.fs.pic.detail.glyphs': 'Numbers and short names',
  'charts.fs.pic.detail.labelled': 'Names and numbers',
  'charts.fs.pic.detail.full': 'Every detail',
  'charts.fs.pic.orientation': 'Which end is at the top',
  'charts.fs.pic.orientation.south_up': 'South at the top',
  'charts.fs.pic.orientation.north_up': 'North at the top',
  'charts.fs.pic.plate': 'Plate',
  'charts.fs.pic.plate.natal': 'Flying stars',
  'charts.fs.pic.plate.annual': 'Annual',
  'charts.fs.pic.plate.monthly': 'Monthly',
  'charts.fs.pic.noAnnual':
    'The annual and monthly plates need a year or a date typed in the chart settings. Until then the plate shows the flying stars only.',
  'charts.fs.pic.none': 'No picture can be drawn from this chart. The tables say what is missing.',
  'charts.fs.pic.leaves':
    'The Kua number and the eight mansion names by direction, or the stars of the plate, worked out from the birth date or the facing. No place name.',
  'charts.fs.pic.noKua':
    'The compass is drawn from the Kua number, and this chart has none. The Flying Stars plate does not need it.',
  'charts.fs.pic.noPlate':
    'The plate is drawn from the facing of a property or from a typed year or date, and this chart has neither. The compass does not need them.',
  'charts.fs.pic.off': 'Feng Shui is switched off in Settings.',

  // The pictures added to the Vedic dasha and nakshatra tabs, Numerology and Hebrew (MM.D, wave 2): one view switch, one detail choice and
  // the sentence of a picture that cannot be drawn, shared by the four; names and numbers only, nothing says what a period, a number or a
  // date means (P2).
  'charts.pic.view': 'Show the chart as',
  'charts.pic.viewTable': 'Table',
  'charts.pic.viewPicture': 'Picture and table',
  'charts.pic.detail': 'Detail',
  'charts.pic.detail.glyphs': 'Numbers and short names',
  'charts.pic.detail.labelled': 'Names and numbers',
  'charts.pic.detail.full': 'Every detail',
  'charts.pic.none': 'No picture can be drawn from this chart. The tables say what is missing.',
  'charts.pic.leaves.dasha':
    'The lords of the dasha periods with their dates, and the balance at birth, worked out from the birth date and time. No place name.',
  'charts.pic.leaves.nakshatra':
    'The 27 nakshatra names and the nine grahas at their places in the ring, worked out from the birth date and time. No place name.',
  'charts.pic.leaves.pinnacles':
    'The life path number, the four pinnacle numbers with their ages and the four challenge numbers, worked out from the birth date. No place name.',
  'charts.pic.leaves.hebrew':
    'The months of the Hebrew year, the date among them and, when the date is in the count, the day of the Omer count, worked out from the birth date (and the birth place, when the day turns at sunset). No place name.',

  // The pictures of MM.D wave 3: the Ashtakavarga points (Vedic), the sub lord table (KP, the first picture of that tab), the element and
  // modality grid (Western), the ring of the twenty-four mountains (Feng Shui) and the cycles of the Mesoamerican count. Names and numbers
  // only: nothing here says what a point, a lord, an element, a mountain or a position means (P2). The detail choice and the view switch
  // are the shared `charts.pic.*` words of wave 2.
  'charts.export.kind.vedic-ashtakavarga': 'Vedic, Ashtakavarga points',
  'charts.export.kind.western-counts': 'Western, elements and modalities',
  'charts.export.kind.kp-sublords': 'KP, sub lord table',
  'charts.export.kind.fengshui-facing': 'Feng Shui, twenty-four mountains and the facing',
  'charts.export.kind.mesoamerican-cycles': "Mesoamerican, Tzolk'in, Haab and Calendar Round",
  'charts.pic.leaves.ashtakavarga':
    'The number of points of one Ashtakavarga table in each of the twelve signs, with the sign of the Ascendant, worked out from the birth date, time and place. No place name.',
  'charts.pic.leaves.counts':
    'The number of natal bodies in each element and each modality, worked out from the birth date and time. No place name.',
  'charts.pic.leaves.kp':
    'The sidereal zodiac as twelve rows cut into the parts of the table, with the nine planets and, when the birth place is recorded and may leave, the twelve cusps, each with the names of its lords, worked out from the birth date, time and place. No place name.',
  'charts.pic.leaves.facing':
    'The twenty-four mountains, the bearing of the facing and the facing and sitting mountains, worked out from the facing recorded for the property. No place name.',
  'charts.pic.leaves.cycles':
    "The position of the date among the 260 of the Tzolk'in, among the 365 of the Haab and in the Calendar Round, worked out from the birth date. No place name.",
  'charts.vd.layout.ashtakavarga': 'Ashtakavarga points',
  'charts.vd.av.table': 'Table drawn',
  'charts.vd.av.off':
    'The Ashtakavarga points are switched off, so there is nothing to draw. Switch them on in the chart settings (Vedic, Ashtakavarga).',
  'charts.we.pic': 'Picture',
  'charts.we.pic.wheel': 'Wheel',
  'charts.we.pic.counts': 'Elements and modalities',
  'charts.mm.pic.layout': 'Picture',
  'charts.mm.pic.layout.birth': 'Birth day',
  'charts.mm.pic.layout.cycles': "Tzolk'in, Haab and Calendar Round",
  'charts.kp.pic.off': 'KP is switched off in Settings.',

  // The picture of MM.D wave 4: the Human Design centres and channels. Its detail choice and view switch are the shared `charts.pic.*` words.
  'charts.export.kind.human-design-centres': 'Human Design, centres and channels',

  // Numerology (MM.3c, SPEC §12.15) and gematria (SPEC §12.16): numbers and the tradition's names only. The names of the numbers are the
  // plain names the tradition uses, shown as names: no sentence here says what a number, a pinnacle, a challenge, a karmic debt or a
  // lesson means, and nothing is a verdict or a forecast (P2). The school and cipher names come from the payload (the pack's own), with
  // the built-in ones below as the fallback for a language the pack has no name in.
  'charts.num.dateNumbers': 'Birth date numbers',
  'charts.num.nameNumbers': 'Name numbers',
  'charts.num.nameOf': 'Name of the number',
  'charts.num.number': 'Number',
  'charts.num.compound': 'Compound',
  'charts.num.from': 'From',
  'charts.num.between': 'Between',
  'charts.num.nth': 'No.',
  'charts.num.fromAge': 'From age',
  'charts.num.toAge': 'To age',
  'charts.num.none': 'None',
  'charts.num.k.life_path': 'Life Path',
  'charts.num.k.birthday': 'Birthday',
  'charts.num.k.expression': 'Expression',
  'charts.num.k.soul_urge': 'Soul Urge',
  'charts.num.k.personality': 'Personality',
  'charts.num.k.maturity': 'Maturity',
  'charts.num.k.karmic_debt': 'Karmic Debt',
  'charts.num.k.karmic_lessons': 'Karmic Lessons',
  'charts.num.k.pinnacles': 'Pinnacles',
  'charts.num.k.challenges': 'Challenges',
  'charts.num.k.bridges': 'Bridge Numbers',
  'charts.num.part':
    '{reason, select, birth_required {Not computed: add a date of birth.} spelling_required {Not computed: type a spelling on the entry.} spelling_unsupported {Not computed: the spelling holds a letter that has no value in the table.} no_letters {Not computed: the spelling has no letter of this kind.} other {Not computed.}}',
  'charts.num.masters': 'Master numbers',
  'charts.num.y.consonant': 'Y a consonant',
  'charts.num.y.vowel': 'Y a vowel',
  'charts.num.lp.reduceParts': 'life path from the reduced parts',
  'charts.num.lp.sumDigits': 'life path from all the digits',
  'charts.num.and': ' and ',
  'charts.num.comma': ', ',
  'charts.num.school.pythagorean': 'Pythagorean',
  'charts.num.school.chaldean': 'Chaldean',
  'charts.num.cycles.title': 'Personal year, month and day',
  'charts.num.cycles.note':
    'Worked out on this page from the month and day of the birth and the date you type. Nothing is saved, copied, exported or sent, and it is gone when you leave this entry.',
  'charts.num.cycles.label': 'Date',
  'charts.num.cycles.hint':
    'Type a date as YYYY-MM-DD. There is no default: until you type one, nothing is shown.',
  'charts.num.cycles.invalid': 'Type a real date as YYYY-MM-DD.',
  'charts.num.cycles.year': 'Personal year',
  'charts.num.cycles.month': 'Personal month',
  'charts.num.cycles.day': 'Personal day',
  'charts.gem.values': 'Values',
  'charts.gem.cipher': 'Cipher',
  'charts.gem.value': 'Value',
  'charts.gem.name.default': 'Common',
  'charts.gem.name.standard': 'Standard',
  'charts.gem.name.with-finals': 'With final letters',
  'charts.gem.name.ordinal': 'Ordinal',
  'charts.gem.name.small': 'Small',
  'charts.gem.name.atbash': 'Atbash',

  // KP, Krishnamurti Paddhati (MM.5c, SPEC §12.17): names and numbers only. The names of a sign, a nakshatra and a lord come from the payload
  // (the pack's own spellings) and no sentence here says what a lord, a cusp or a body means (P2).
  'charts.kp.planets': 'Planets',
  'charts.kp.cusps': 'Cusps',
  'charts.kp.cuspsCaption': 'Cusps ({system})',
  'charts.kp.body': 'Body',
  'charts.kp.cusp': 'Cusp',
  'charts.kp.longitude': 'Sidereal longitude',
  'charts.kp.sign': 'Sign',
  'charts.kp.degree': 'Degree',
  'charts.kp.nakshatra': 'Nakshatra',
  'charts.kp.signLord': 'Sign lord',
  'charts.kp.starLord': 'Star lord',
  'charts.kp.subLord': 'Sub lord',
  'charts.kp.subSubLord': 'Sub-sub lord',
  'charts.kp.part':
    '{reason, select, location_required {Not shown: the cusps need the birth place (latitude and longitude).} place_withheld {Not shown: the birth place is not part of this export.} other {Not shown.}}',
  'charts.kp.fallback': '{system} is not defined inside the polar circle, so {used} is used.',
  'charts.kp.ayanamsa': 'Ayanamsa',
  'charts.kp.node': 'Node',
  'charts.kp.subSubLevel': 'Sub-sub level',
  'charts.kp.houseSystem': 'House system',
  'charts.kp.ephemeris': 'Ephemeris',
  'charts.kp.on': 'on',
  'charts.kp.off': 'off',

  // Western timing panel (MM.4a, SPEC §12.11): a return, a progression, a solar arc or a profection for a target typed by the person.
  // Names and facts only: nothing says what a return, a house, a ruler or an arc means (P2).
  'charts.timing.title': 'Timing',
  'charts.timing.lead':
    'A return, a progression, a solar arc or a profection, calculated from the birth data for a year or a date typed here. It is computed only when Compute is pressed, shown on this page alone, and never saved, copied, exported or sent.',
  'charts.timing.technique': 'Technique',
  'charts.timing.technique.solar-return': 'Solar return',
  'charts.timing.technique.lunar-return': 'Lunar return',
  'charts.timing.technique.planetary-return': 'Planetary return',
  'charts.timing.technique.secondary-progression': 'Secondary progression',
  'charts.timing.technique.solar-arc': 'Solar arc',
  'charts.timing.technique.profection': 'Profection',
  'charts.timing.body': 'Body',
  'charts.timing.bodyChoose': 'Choose a body',
  'charts.timing.bodyRequired': 'Choose a body for a planetary return.',
  'charts.timing.target': 'Target',
  'charts.timing.targetHint':
    'A year (2026) or a date (2026-06-15). The Moon needs a date. There is no default.',
  'charts.timing.place': 'Place (optional)',
  'charts.timing.placeHint':
    'Decimal degrees, north and east positive. Leave both blank for the birth place.',
  'charts.timing.lat': 'Latitude',
  'charts.timing.lon': 'Longitude',
  'charts.timing.placePair': 'Type both a latitude and a longitude, or neither.',
  'charts.timing.placeRange': 'Latitude runs from -90 to 90 and longitude from -180 to 180.',
  'charts.timing.pass': 'Crossing number',
  'charts.timing.passHint': '1 to {count}. Blank takes the crossing nearest the target.',
  'charts.timing.passInvalid': 'Type a whole number from 1 to {count}.',
  'charts.timing.compute': 'Compute',
  'charts.timing.working': 'Calculating the timing chart…',
  'charts.timing.failed': 'The timing chart could not be calculated.',
  'charts.timing.done': 'Calculated: {technique}, target {target}.',
  'charts.timing.reason':
    '{reason, select, birth_missing {No birth data is recorded. Add the birth date and time (exact or approximate) to calculate a timing chart.} birth_time_unknown {The birth time is not known. Add the birth time (exact or approximate); Seshatlas never guesses one.} longitude_missing {Houses and angles need a place. The birth has none: add the birth place with its coordinates, or type a latitude and a longitude above.} date_out_of_range {A date is outside the years 1000 to 3000, or the target is earlier than the birth. Check the target and the birth data.} option_invalid {A value is not valid: the target is a year such as 2026 or a date such as 2026-06-15, and the chart settings and the timing settings name rows of the pack in use. Check them.} ephemeris_unavailable {This timing chart needs the Swiss Ephemeris, which is not running on this server. Seshatlas does not draw a different chart under the same name: see the ephemeris status in the chart settings.} chart_data_invalid {The chart-data pack in use is not valid. Choose another pack in Settings, Packs.} target_required {No target was typed. Type a year or a date: there is no default.} target_moon {The lunar return needs a date, not a year, because a year holds about thirteen returns.} return_not_found {No crossing of that longitude was found in the calendar year typed, in the birth zone. The search is not widened to another year.} other {This timing chart cannot be calculated.}}',
  'charts.timing.heading': '{technique}: target {target}',
  'charts.timing.headingMoment': '{technique}: target {target}, moment {moment}',
  'charts.timing.placeLine':
    'Place: latitude {lat}, longitude {lon} ({source, select, typed {typed place} other {birth place}})',
  'charts.timing.bodyLine': 'Body: {name} (geocentric crossings)',
  'charts.timing.passes': 'Crossings in the calendar year',
  'charts.timing.passLine':
    'Crossing {n}: {moment}, {direction, select, retrograde {retrograde} other {direct}}{chosen, select, yes { (chosen)} other {}}',
  'charts.timing.yearLength': 'Year length: {name}',
  'charts.timing.yearLengthDays': '{name} ({days} days)',
  'charts.timing.arc':
    'Arc: {degrees}° ({kind, select, naibod {Naibod: age times 0.9856473°} other {true: the progressed Sun minus the natal Sun}})',
  'charts.timing.targetMoment': 'Target moment: {moment}',
  'charts.timing.age': 'Age (completed birthdays): {age}',
  'charts.timing.house': 'House: {house}',
  'charts.timing.sign': 'Sign: {sign}',
  'charts.timing.ruler': 'Ruler: {name}',
  'charts.timing.rulerSet': 'Rulership set: {name}',
  'charts.timing.castAt': 'The chart is cast for the moment above at the place.',
  'charts.timing.natalMoved':
    'The chart is the natal chart with every longitude moved on by the arc; the cusps stay the natal cusps.',
  'charts.timing.natalAsIs': 'The chart is the natal chart.',
  'charts.timing.chart': 'Chart',
  'charts.timing.bodies': 'Planets of this chart',
  'charts.timing.aspects': 'Aspects in this chart',

  // Chart styles (M7.7, ADR-0075): Settings > Charts > Appearance
  'charts.style.title': 'Appearance',
  'charts.style.lead':
    'How the chart pictures look. A style changes colours, symbols, line widths and a few short labels. It never changes a calculation, and it is not part of a stored chart.',
  'charts.style.family.western': 'Western chart',
  'charts.style.family.ziwei': '紫微斗数 · Zi Wei Dou Shu',
  'charts.style.family.bazi': '八字 · Four Pillars',
  'charts.style.family.vedic': 'Vedic chart',
  'charts.style.family.cycles': 'Calendar and cycle diagrams',
  'charts.style.choose': 'Style',
  'charts.style.default': '{name} (default)',
  'charts.style.version': 'Version {version}',
  'charts.style.publisher': 'Publisher: {publisher}',
  'charts.style.licence': 'Licence: {spdx}',
  'charts.style.fallback':
    'The style you chose, “{wanted}”, is not installed any more, so the default style is used. Choose a style here to stop seeing this note.',
  'charts.style.saved': 'Style for the {family}: {name}.',
  'charts.style.previewTitle': 'Preview of the {family}',
  'charts.style.previewNote': 'A made-up sample chart, not anyone’s birth data.',
  'charts.style.preview.light': 'Light',
  'charts.style.preview.dark': 'Dark',
  'charts.style.previewAlt': 'Made-up sample {family} in the style {name}, {theme} theme.',
  'charts.style.previewFailed': 'The preview could not be drawn.',
  'charts.style.fileNote':
    'Exported files and the print view carry the style’s colours as written in it, and the footer of an export names the style and its version.',
  'charts.style.packsNote': 'Chart styles are chosen in Settings, Charts, Appearance.',

  // Diagram packs on the chart page (CP phase 3, ADR-0134): the pictures of packs that an administrator imported and the person chose.
  // The pack's own words (names, labels, credits) are shown as it gives them; nothing here interprets a chart (P2).
  'charts.dp.title': 'Pictures from imported packs',
  'charts.dp.lead':
    'Each picture below is drawn by a diagram pack that an administrator imported and that was chosen in Settings. The pack draws this chart’s own names and numbers in its own way. It is not part of the app, and nothing here interprets the chart.',
  'charts.dp.drawnBy': 'Drawn by pack {id} {version}, imported by an administrator.',
  'charts.dp.detail': 'Detail',
  'charts.dp.detail.glyphs': 'Marks only',
  'charts.dp.detail.labelled': 'Marks and names',
  'charts.dp.detail.full': 'Every detail',
  'charts.dp.loading': 'Loading this picture.',
  'charts.dp.listFailed':
    'The list of imported packs could not be loaded just now. Reload the page to try again.',
  'charts.dp.gone': 'This pack is not available any more.',
  'charts.dp.invalid': 'This version of the app cannot read this pack, so it draws nothing.',
  'charts.dp.incompatible':
    'This pack was written for another version of this chart’s data, so it draws nothing.',
  'charts.dp.cannotDraw': 'This pack could not draw this chart.',
  'charts.dp.failed': 'This pack could not be loaded just now. Reload the page to try again.',
  'charts.dp.credit':
    '{what, select, art {Art} layout {Layout} text {Text} other {Credit}}: licence {licence}, by {author}. Use: {use, select, personal {personal only} other {shared}}.',
  'charts.dp.source': 'Source: {source} (shown as text, not as a link).',
  'charts.dp.leaves':
    'A picture drawn by an imported pack: whatever the pack draws from this chart’s data is in the file.',
  'charts.dp.leaves.credit':
    'A line under the picture names the pack and its credits, and it cannot be switched off:',
  'charts.dp.leaves.place':
    'This pack reads the birth place. When the place may not leave, the picture is drawn without it, or refused when the pack has no such drawing.',
  'charts.dp.err.glyph':
    'A character in this pack’s words or credit line cannot be drawn as shapes. Editable text keeps every character.',
  'charts.dp.err.place':
    'This pack reads the birth place, and no place is recorded or the place may not leave under the privacy settings, and the pack has no drawing without it.',
  'charts.dp.err.off': 'The chart system that this pack draws is switched off in Settings.',
};
