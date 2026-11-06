// Statistics dashboard (SPEC §5.14, §8.5): descriptive counts, heuristics labelled as such.
export default {
  'stats.title': 'Statistics',
  'stats.lead':
    'Counts of what you recorded: the cards you drew, when you read, and how you judged the interpretations.',
  'stats.updating': 'Updating…',

  // Shared vocabulary
  'stats.method': '{method, select, tarot {Tarot} lenormand {Lenormand} other {{method}}}',
  'stats.role':
    '{role, select, position {Spread positions} jumper {Jumpers} clarifier {Clarifiers} significator {Significators} extra {Extra cards} other {{role}}}',
  'stats.granularity': '{granularity, select, iso_week {ISO week} other {Month}}',
  'stats.element':
    '{element, select, fire {Fire} water {Water} air {Air} earth {Earth} other {{element}}}',
  'stats.moon':
    '{phase, select, new {New moon} waxing_crescent {Waxing crescent} first_quarter {First quarter} waxing_gibbous {Waxing gibbous} full {Full moon} waning_gibbous {Waning gibbous} last_quarter {Last quarter} waning_crescent {Waning crescent} other {{phase}}}',

  // Filters
  'stats.filter.title': 'Filter statistics',
  'stats.filter.method': 'Method',
  'stats.filter.roles': 'Cards counted',
  'stats.filter.rolesHint':
    'Cards in spread positions are counted by default. Add other kinds of card to count them too.',
  'stats.filter.rolesRequired': 'Choose at least one kind of card.',
  'stats.filter.granularity': 'Categories and tags per',
  'stats.filter.querentHint':
    'Choose Myself or Someone unnamed, or search your people and things by name or alias. Leave it empty to count every reading.',
  'stats.filter.querentChosen': 'Chosen: asked for',
  'stats.filter.apply': 'Show statistics',
  'stats.chip.querent': 'Asked for {name}',
  'stats.chip.roles': 'Counting: {roles}',

  // States
  'stats.empty.title': 'No readings match yet',
  'stats.empty.body': 'Record a reading and its cards are counted here.',
  'stats.empty.bodyFiltered': 'Widen the filter, or clear it, to count more of your readings.',
  'stats.small':
    '{count, plural, one {Only # reading matches.} other {Only # readings match.}} With numbers this small, one more reading can change the picture a lot.',

  // Charts and tables
  'stats.chart.bars': '{title}. Largest: {list}.',
  'stats.chart.columns':
    '{title}: {count, plural, one {# period} other {# periods}}, the highest is {peak} with {value}.',
  'stats.chart.empty': 'Nothing to show for this selection.',
  'stats.table.show': 'Show as table',
  'stats.showAll': 'Show all {count}',
  'stats.showFewer': 'Show fewer',
  'stats.col.card': 'Card',
  'stats.col.count': 'Times',
  'stats.col.share': 'Share',
  'stats.col.expected': 'Expected',
  'stats.col.ratio': 'Ratio to expected',
  'stats.col.p': 'p-value',
  'stats.col.n': 'Pool size (n)',
  'stats.col.orientation': 'Orientation',
  'stats.col.group': 'Group',
  'stats.col.readings': 'Readings',
  'stats.col.period': 'Period',
  'stats.col.total': 'Total',
  'stats.col.interpretations': 'Interpretations',
  'stats.col.rated': 'Rated',
  'stats.col.followups': 'Follow-ups',

  // Overview
  'stats.overview.title': 'Overview',
  'stats.overview.lead': 'What this selection covers.',
  'stats.overview.sample': 'Counting: {roles}',
  'stats.overview.readings': 'Readings',
  'stats.overview.placements': 'Cards counted',
  'stats.overview.span': 'Months with readings',
  'stats.overview.accepted': 'Accepted interpretations',

  // Card frequency
  'stats.freq.title': 'Card frequency',
  'stats.freq.lead':
    'How often each card appeared, beside the count an even spread over the whole deck would give.',
  'stats.freq.sample':
    '{n, plural, one {# card counted} other {# cards counted}} in {pools, plural, one {# pool} other {# pools}}',
  'stats.freq.pool': '{method} · {decks} · {size, plural, one {# card} other {# cards}}',
  'stats.freq.poolSample':
    'n = {n} · {seen} of {size} cards appeared · expected {expected} times each',
  'stats.freq.expected': 'Expected count if every card were equally likely: {expected}',
  'stats.freq.chart': 'Times each card appeared, {pool}',
  'stats.freq.none': 'No cards were counted in this selection.',

  // Recurring cards
  'stats.recurring.title': 'Recurring cards (a heuristic)',
  'stats.recurring.lead':
    'Cards that came up clearly more often than an even spread would give. A rule of thumb about your records, not a message.',
  'stats.recurring.ruleLabel': 'The rule:',
  'stats.recurring.rule':
    'at least 2 times, at least twice the expected count, and a two-sided binomial p below 0.05.',
  'stats.recurring.poolSample': 'n = {n} cards in this pool · expected {expected} times each',
  'stats.recurring.none': 'No card in this pool meets the rule.',
  'stats.recurring.table': 'Recurring cards, {pool}',
  'stats.caveat':
    '{caveat, select, multiple_comparisons {Many cards are tested at once: about 1 in 20 cards can pass by chance when many are tested.} small_sample {Small sample: n = {n} is smaller than the deck ({size} cards), so a single appearance weighs a lot.} other {{caveat}}}',

  // Orientation
  'stats.orient.title': 'Orientation',
  'stats.orient.lead': 'How the cards lay when you recorded them, per deck.',
  'stats.orient.sample': 'n = {n} cards',
  'stats.orient.chart': 'Orientation of the cards, {deck}',

  // Tarot balance
  'stats.balance.title': 'Suit and element balance',
  'stats.balance.lead':
    'Tarot cards by arcana, suit and element. Suits and elements are shares of the minor arcana.',
  'stats.balance.sample': 'n = {n} tarot cards, {minors} of them minor arcana',
  'stats.balance.none': 'No tarot cards in this selection.',
  'stats.balance.unknown':
    '{count, plural, one {# card} other {# cards}} could not be classified (no card data).',
  'stats.balance.part':
    '{part, select, arcana {Major, minor and court cards} suits {Suits} other {Elements}}',
  'stats.balance.majors': 'Major arcana',
  'stats.balance.minors': 'Minor arcana',
  'stats.balance.courts': 'Court cards (part of the minors)',

  // Time
  'stats.time.title': 'Readings over time',
  'stats.time.lead': 'When you read, on each reading’s own clock.',
  'stats.time.sample': 'n = {n} readings',
  'stats.time.views': 'Count readings by',
  'stats.time.view':
    '{view, select, iso_week {ISO week} month {Month} lunar {农历 month} moon {Moon phase} other {Weekday}}',
  'stats.time.chart':
    '{view, select, iso_week {Readings per ISO week} month {Readings per month} lunar {Readings per 农历 month} moon {Readings per moon phase} other {Readings per weekday}}',
  'stats.time.gaps': 'Periods without readings show as empty.',
  'stats.time.lunarNote':
    'Chinese lunisolar (农历) months that have readings; 闰 marks a leap month.',
  'stats.time.week': 'Week {week}, {year}',
  'stats.time.lunarLabel': '{year} {name}',

  // Categories and tags
  'stats.trends.title': 'Question categories and tags over time',
  'stats.trends.lead':
    'Readings per question category and per tag, {granularity, select, iso_week {by ISO week} other {by month}}.',
  'stats.trends.part': '{part, select, categories {Question categories} other {Tags}}',
  'stats.trends.table':
    '{part, select, categories {Readings per question category} other {Readings per tag}}, {granularity, select, iso_week {by ISO week} other {by month}}',
  'stats.trends.noCategory': 'No category',
  'stats.trends.none': 'Nothing recorded here yet.',

  // Interpretation quality
  'stats.quality.title': 'Interpretation quality',
  'stats.quality.lead':
    'Your ratings and follow-up outcomes of accepted interpretations, by who wrote them and by template.',
  'stats.quality.judgement':
    'Ratings and outcomes are your own judgement, not a measure of divinatory truth.',
  'stats.quality.sample':
    '{count, plural, one {# accepted interpretation} other {# accepted interpretations}}',
  'stats.quality.by': '{by, select, author {By provider and model} other {By template version}}',
  'stats.quality.human': 'You (written by hand)',
  'stats.quality.noTemplate': 'No template',
  'stats.quality.groupSample':
    '{interpretations, plural, one {# interpretation} other {# interpretations}} · {rated} rated · {followups, plural, one {# follow-up} other {# follow-ups}}',
  'stats.quality.ratings': 'Your ratings',
  'stats.quality.outcomes': 'Follow-up outcomes',
  'stats.quality.rating': 'Rated {rating}',
  'stats.quality.ratingsOf': 'Your ratings, {group}',
  'stats.quality.outcomesOf': 'Follow-up outcomes, {group}',
  'stats.quality.noRatings': 'Not rated yet.',
  'stats.quality.noOutcomes': 'No follow-ups yet.',
  'stats.quality.none': 'No accepted interpretations in this selection.',

  // Lenormand
  'stats.len.title': 'Lenormand',
  'stats.len.lead': 'Cards that lay side by side in grid spreads, and cards per house.',
  'stats.len.sample': '{count, plural, one {# grid reading} other {# grid readings}}',
  'stats.len.part': '{part, select, pairs {Adjacent pairs} other {Cards in houses}}',
  'stats.len.pair': '{a} + {b}',
  'stats.len.house': '{card} in house {house}',
};
