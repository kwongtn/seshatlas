// English messages for the browse screens (timeline, search, card page, library). Keys are
// 'browse.<name>'; values are ICU (format.ts).
export default {
  // Shared vocabulary
  'browse.kind':
    '{kind, select, reading {Readings} daily_draw {Daily cards} session {Sessions} other {{kind}}}',
  'browse.outcome':
    '{outcome, select, happened {Happened} partly {Partly happened} did_not {Did not happen} unclear {Unclear} other {{outcome}}}',
  'browse.orientationType':
    '{type, select, none {Not read reversed} binary {Upright or reversed} banded {By angle, in bands} continuous {By exact angle} other {{type}}}',
  'browse.source':
    '{source, select, builtin {Built in} import {Imported} user {Made by you} other {{source}}}',

  // Timeline
  'browse.timeline.title': 'Timeline',
  'browse.timeline.readings': 'Readings',
  'browse.timeline.empty': 'Your timeline is empty',
  'browse.timeline.emptyBody': 'Record a reading and it appears here, newest first.',
  'browse.timeline.noMatch': 'No readings match these filters',
  'browse.timeline.noMatchBody': 'Remove a filter above, or clear them all.',
  'browse.list.loaded':
    '{count, plural, =0 {No more readings} one {# more reading loaded} other {# more readings loaded}}',
  'browse.list.end': 'That is every reading.',
  'browse.sort.label': 'Order',
  'browse.sort.newest': 'Newest first',
  'browse.sort.oldest': 'Oldest first',
  'browse.sort.relevance': 'Best match',
  'browse.streak':
    '{count, plural, =0 {No daily cards in a row yet} one {# day in a row with a daily card} other {# days in a row with a daily card}}',

  // Calendar heatmap
  'browse.heatmap.title': 'Calendar',
  'browse.heatmap.label': 'Readings per day over the past year',
  'browse.heatmap.day':
    '{count, plural, =0 {No readings} one {# reading} other {# readings}}, {date}',
  'browse.heatmap.hint': 'Choose a day to see its readings. Arrow keys move between days.',
  'browse.heatmap.fewer': 'Fewer',
  'browse.heatmap.more': 'More',

  // Filter panel
  'browse.filter.open': 'Filters',
  'browse.filter.openCount': 'Filters ({count})',
  'browse.filter.title': 'Filter readings',
  'browse.filter.active': 'Showing',
  'browse.filter.clearAll': 'Clear all',
  'browse.filter.clear': 'Reset',
  'browse.filter.apply': 'Show readings',
  'browse.filter.any': 'Any',
  'browse.filter.kind': 'Kind',
  'browse.filter.incomplete': 'Only incomplete readings',
  'browse.filter.from': 'From',
  'browse.filter.to': 'Until',
  'browse.filter.dateOrder': 'The end date is before the start date.',
  'browse.filter.deck': 'Deck',
  'browse.filter.spread': 'Spread',
  'browse.filter.card': 'Contains the card',
  'browse.filter.cardHint': 'Type a card name. Choose several to find readings with all of them.',
  'browse.filter.chosenCards': 'Chosen cards',
  'browse.filter.orientation': 'Orientation of a card',
  'browse.filter.querent': 'Asked for',
  'browse.filter.querentSelf': 'Myself',
  'browse.filter.querentAnonymous': 'Someone unnamed',
  'browse.filter.querentEntity': 'A person in your records',
  'browse.filter.tags': 'Tags',
  'browse.filter.tagsHint': 'Choose a tag, or type one and press Enter.',
  'browse.filter.tagsUnavailable':
    'Tag suggestions are not available right now. Type a tag and press Enter.',
  'browse.filter.chosenTags': 'Chosen tags',
  'browse.filter.photo': 'Photos',
  'browse.filter.withPhoto': 'With a photo',
  'browse.filter.withoutPhoto': 'Without photos',
  'browse.filter.followup': 'Follow-up',
  'browse.filter.withFollowup': 'With a follow-up',
  'browse.filter.withoutFollowup': 'Without a follow-up',
  'browse.filter.outcome': 'Outcome',
  'browse.filter.outcomeHint': 'As you recorded it in a follow-up: your own judgement.',
  'browse.filter.author': 'Interpretation by',
  'browse.filter.authorHuman': 'You',
  'browse.filter.authorLlm': 'A model',
  'browse.filter.provider': 'Model provider',

  // Active filter chips
  'browse.chip.q': 'Matching “{q}”',
  'browse.chip.status': '{status, select, incomplete {Incomplete} other {Complete}}',
  'browse.chip.method': 'Method: {method}',
  'browse.chip.deck': 'Deck: {name}',
  'browse.chip.spread': 'Spread: {name}',
  'browse.chip.card': 'Card: {name}',
  'browse.chip.orientation': 'Orientation: {label}',
  'browse.chip.querent':
    '{who, select, self {Asked for myself} anonymous {Asked for someone unnamed} other {Asked for a person}}',
  'browse.chip.mentions': 'Mentions a person',
  'browse.chip.tag': 'Tag: {tag}',
  'browse.chip.category': 'Category: {category}',
  'browse.chip.range': '{from} – {to}',
  'browse.chip.from': 'From {from}',
  'browse.chip.until': 'Until {to}',
  'browse.chip.photo': '{has, select, true {With a photo} other {Without photos}}',
  'browse.chip.followup': '{has, select, true {With a follow-up} other {Without a follow-up}}',
  'browse.chip.outcome':
    'Outcome: {outcome, select, happened {happened} partly {partly happened} did_not {did not happen} unclear {unclear} other {{outcome}}}',
  'browse.chip.author':
    '{author, select, human {Interpreted by you} other {Interpreted by a model}}',
  'browse.chip.provider': 'Provider: {provider}',

  // Saved filters
  'browse.saved.title': 'Saved filters',
  'browse.saved.save': 'Save filter',
  'browse.saved.saveTitle': 'Save this filter',
  'browse.saved.saveHint': 'It appears above the timeline; choose it to apply it again.',
  'browse.saved.name': 'Name',
  'browse.saved.nameRequired': 'Give the filter a name.',
  'browse.saved.nameTaken': 'You already have a saved filter with this name.',
  'browse.saved.done': 'Saved “{name}”.',
  'browse.saved.removed': 'Removed “{name}”.',
  'browse.saved.remove': 'Remove saved filter {name}',

  // Search
  'browse.search.title': 'Search',
  'browse.search.label': 'Search your diary',
  'browse.search.hint': 'Questions, notes, the interpretations you kept, tags and card names.',
  'browse.search.idle': 'What are you looking for?',
  'browse.search.idleBody':
    'Type a word from a question or a note, a card name or a tag. Chinese works too, for example 月亮.',
  'browse.search.none': 'Nothing found for “{q}”',
  'browse.search.noneBody': 'Try fewer words, part of a card name, or another spelling.',
  'browse.search.summary':
    '{readings, plural, one {# reading} other {# readings}}, {cards, plural, one {# card} other {# cards}}, {tags, plural, one {# tag} other {# tags}}',
  'browse.search.readings': 'Readings',
  'browse.search.moreReadings': 'All matching readings in the timeline',
  'browse.search.cards': 'Cards',
  'browse.search.tags': 'Tags',
  'browse.search.tagCount': '{tag} · {count, number}',

  // Card page
  'browse.card.title': 'Card',
  'browse.card.allCards': 'All cards in {deck}',
  'browse.card.orientation': 'Meaning for',
  'browse.card.orientationCount':
    '{label} ({count, plural, =0 {not recorded yet} one {recorded once} other {recorded # times}})',
  'browse.card.readings':
    '{count, plural, =0 {Readings with this card} one {# reading with this card} other {# readings with this card}}',
  'browse.card.noReadings': 'Not in any reading yet',
  'browse.card.noReadingsBody': 'When you record a reading with this card, it is listed here.',
  'browse.meaning.title': 'Meaning',
  'browse.meaning.keywords': 'Keywords',
  'browse.meaning.general': 'In general',
  'browse.meaning.position': 'In this position',
  'browse.meaning.notes': 'Notes',
  'browse.meaning.source': 'From',
  'browse.meaning.empty': 'No meaning recorded for this card',
  'browse.meaning.emptyBody': 'Write your own below; it is kept with your notes for this deck.',
  'browse.meaning.untranslated':
    'The built-in Chinese meanings are empty, so these are shown in English. You can write your own below.',
  'browse.layer.deck': 'Deck',
  'browse.layer.base': '{locale, select, none {Base meanings} other {Base meanings · {locale}}}',
  'browse.layer.overlay': 'Overlay {id}',
  'browse.layer.personal': 'Your notes',

  // Personal overlay editor
  'browse.overlay.title': 'Your own meaning',
  'browse.overlay.lead':
    'What this card means to you. It is laid over the deck’s meanings; the sources above show where each part comes from.',
  'browse.overlay.edit': 'Edit your meaning',
  'browse.overlay.keywordsAdd': 'Your keywords',
  'browse.overlay.keyword': 'Add a keyword',
  'browse.overlay.keywordsHide': 'Hide keywords',
  'browse.overlay.keywordsHideHint': 'Hidden keywords stay in the deck but are not shown to you.',
  'browse.overlay.text': 'In general',
  'browse.overlay.textHint':
    'Replaces the general meaning of {name} for you. Leave it empty to keep the deck’s.',
  'browse.overlay.byOrientation': '{label}: your meaning',
  'browse.overlay.notes': 'Notes',
  'browse.overlay.notesHint':
    'Anything else: where you first met this card, what it tends to mean in your readings.',
  'browse.overlay.saved': 'Your meaning is saved.',

  // Library
  'browse.library.title': 'Decks & spreads',
  'browse.library.lead': 'The decks and spreads installed in your diary.',
  'browse.library.glossary': 'Glossary',
  'browse.library.glossarySentence': 'The words of each tradition, as your guides explain them.',
  'browse.library.tabs': 'Library',
  'browse.library.decks': 'Decks',
  'browse.library.spreads': 'Spreads',
  'browse.library.deckMeta':
    '{count, plural, one {# card} other {# cards}} · {system} · version {version}',
  'browse.library.spreadMeta':
    '{count, plural, =0 {Positions set as you lay the cards} one {# position} other {# positions}} · version {version}',
  'browse.library.older': 'Older version',
  'browse.library.disabled': 'Turned off',
  'browse.library.private': 'Private',
  'browse.library.noDecks': 'No decks installed',
  'browse.library.noDecksBody': 'Import a deck pack in Settings to start recording with it.',
  'browse.library.noSpreads': 'No spreads installed',
  'browse.library.noSpreadsBody':
    'Import a spread pack in Settings. Until then, readings can be recorded without a spread.',
  'browse.library.back': 'Back to decks & spreads',
  'browse.deck.title': 'Deck',
  'browse.deck.eyebrow': '{system} · version {version}',
  'browse.deck.cardCount': 'Cards',
  'browse.deck.orientation': 'Orientation',
  'browse.deck.licence': 'Licence',
  'browse.deck.source': 'Source',
  'browse.deck.locales': 'Languages',
  'browse.deck.bands': 'Orientation bands',
  'browse.deck.band': 'Band',
  'browse.deck.degrees': 'Angle',
  'browse.deck.range': '{from}° to {to}°',
  'browse.deck.major': 'Major arcana',
  'browse.deck.cards': 'Cards',
  'browse.deck.noCards': 'This deck has no cards.',
  'browse.spread.title': 'Spread',
  'browse.spread.eyebrow':
    '{count, plural, =0 {Positions set as you lay the cards} one {# position} other {# positions}} · version {version}',
  'browse.spread.layout': 'Layout of {name}',
  'browse.spread.positions': 'Positions',
  'browse.spread.order': 'Order',
  'browse.spread.position': 'Position',
  'browse.spread.meaning': 'Meaning',
  'browse.spread.optional': 'Optional',
  'browse.spread.stack': 'Can stack',
  'browse.spread.noPositions': 'Positions are added as you lay the cards.',
} satisfies Record<string, string>;
