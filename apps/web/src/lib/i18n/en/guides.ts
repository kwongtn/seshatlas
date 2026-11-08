// Guide packs in the web (ADR-0081): the Glossary page and the guide lines of the (i) popover. A lazy area: fetched by the first
// guide term that resolves, or by the Glossary route, never while Beginner mode is off. The chooser in Settings > Packs has its
// own, eager strings (`settings.packs.guides.*`) because the Packs page can be open with the mode off.
// These words describe the app and say where a text came from. They never say what a card or chart means (P2).
export default {
  'help.from.guide': 'the guide: {name}',
  'help.glossary': 'Glossary',

  'glossary.title': 'Glossary',
  'glossary.lead':
    'The words of each tradition, as the guides you have installed explain them. A guide says what a word means in its tradition. It does not read your cards.',
  'glossary.back': 'Decks & spreads',
  'glossary.filter': 'Filter the glossary',
  'glossary.filterHint': 'Matches a term, its other names and its explanation.',
  'glossary.count': '{count, plural, =0 {No terms} one {# term shown} other {# terms shown}}',
  'glossary.clear': 'Clear the filter',
  'glossary.noMatch.title': 'No term matches “{query}”',
  'glossary.noMatch.body': 'Try a shorter word, or clear the filter to see every term.',
  'glossary.empty.title': 'No guide is installed',
  'glossary.empty.body':
    'A guide is a pack that explains the words of a tradition, such as tarot or the I Ching, and names its sources. It explains words; it never reads your cards. Import one in Settings, Packs, and its terms appear here.',
  'glossary.empty.action': 'Open Settings, Packs',
  'glossary.alsoCalled': 'Also called:',
  'glossary.see': 'See also:',
  'glossary.sources': 'Sources',
  'glossary.from': 'From the guide: {name}.',
  'glossary.footer': 'Explains a term, not a reading of your cards.',
  'glossary.review.draft': 'Draft, not yet reviewed',
  'glossary.review.reviewed': 'Reviewed by {name}',

  // The Background section (ADR-0086): a guide's history and sources for a deck, card, spread or method. The guide's own words, shown as
  // written with their sources; these words only label them. They never say what a card or chart means (P2).
  'background.title': 'Background',
  'background.lead.cards': 'History and sources. Not a reading of your cards.',
  'background.lead.chart': 'History and sources. Not a reading of your chart.',
  'background.position': 'Position: {name}',
  'background.kind.history': 'History',
  'background.kind.provenance': 'Provenance',
  'background.kind.culture': 'Culture',
  'background.kind.iconography': 'Iconography',
  'background.kind.etymology': 'Etymology',
  'background.kind.method': 'Method',
  'background.certainty.documented': 'Well documented',
  'background.certainty.traditional': 'Traditional account',
  'background.certainty.disputed': 'Disputed',
  'background.certainty.unknown': 'Origin unknown',
  'background.accessed': 'accessed {date}',
  'background.quote': 'Quotation (licence: {license})',
};
