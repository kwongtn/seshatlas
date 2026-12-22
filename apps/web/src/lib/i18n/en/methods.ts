// Divination methods other than cards-only tarot (SPEC §7.3-7.7): I Ching entry and display, the
// "Method facts" panel, the Library's methods tab. Loaded with those screens (`loadArea('methods')`).
export default {
  'methods.placeholder': 'Methods',

  // I Ching entry (IChingEntry)
  'iching.technique.label': 'How you cast',
  'iching.technique.hint':
    'For your record only. Cast the lines yourself, any way you like, then enter what came up.',
  'iching.technique':
    '{technique, select, three-coin {Three coins} yarrow {Yarrow stalks} marbles {Marbles} dice {Dice} other {Other}}',
  'iching.requiredTechnique': 'Choose how you cast.',
  'iching.lines.label': 'Your six lines',
  'iching.lines.hint':
    '{from, select, top {Start with the top line.} other {Start with the bottom line.}} {mode, select, none {Choose yin or yang for each line} other {Choose a value for each line}}, or press 6, 7, 8 or 9 on a line to set it and move {from, select, top {down} other {up}} to the next one.',
  'iching.lineName': 'Line {n}{pos, select, bottom { (bottom)} top { (top)} other {}}',
  'iching.value':
    '{v, select, 6 {Old yin (changing)} 7 {Young yang} 8 {Young yin} 9 {Old yang (changing)} other {}}',
  'iching.plain': '{v, select, 7 {Yang} 8 {Yin} other {}}',
  'iching.order':
    '{order, select, fu-xi {Fu Xi order} mawangdui {Mawangdui order} other {King Wen order}}',
  'iching.requiredLine': 'Choose a value for this line.',
  'iching.announce':
    'Line {n} set to {v}, {name}. {left, plural, =0 {All six lines are set.} one {1 line left.} other {# lines left.}}',
  'iching.announcePlain':
    'Line {n} set to {name}. {left, plural, =0 {All six lines are set.} one {1 line left.} other {# lines left.}}',
  'iching.announceHex': 'Primary hexagram {n}.',
  'iching.announceHexNamed': 'Primary hexagram {n}, {name}.',
  'iching.left':
    '{left, plural, =0 {All six lines are set.} one {1 line left.} other {# lines left.}}',
  'iching.note.label': 'Your note',
  'iching.note.hint': 'In your own words: when you cast, what you asked. Up to 500 characters.',
  'iching.preview': 'Your hexagram',
  'iching.partial': 'The hexagram appears once all six lines are set.',
  'iching.changing':
    '{count, plural, =0 {No changing lines.} one {Changing line: {lines}.} other {Changing lines: {lines}.}}',
  'iching.noTable':
    'The hexagram table could not be loaded, so names are not shown. You can still save the six lines.',

  // Typed entry (IChingTyped)
  'iching.typed.help': 'How to type your cast',
  'iching.typed.intro':
    'Already have the result of your cast? Type it in one of these three ways, and the six lines are set from it. Check them, and change any line you like.',
  'iching.typed.set': 'Set the lines',
  'iching.typed.applied': 'The six lines are set from what you typed.',
  'iching.typed.field': 'Your cast',
  'iching.typed.hint': 'Separate the parts with spaces or commas.',
  'iching.typed.read': 'Reading as: {kind}',
  'iching.typed.got.trigrams': 'upper trigram {upper}, lower trigram {lower}, moving line {moving}',
  'iching.typed.got.hexagram':
    'hexagram {n}, {count, plural, =0 {no changing lines} one {changing line {lines}} other {changing lines {lines}}}',
  'iching.typed.values.label':
    '{from, select, top {Six line values, top line first} other {Six line values}}',
  'iching.typed.values.shape':
    '{from, select, top {Top line first} other {Bottom line first}}, each 6, 7, 8 or 9. No separators needed.{mode, select, none { Only yin and yang count: 6 and 8 are yin, 7 and 9 are yang.} reversed { By your setting 7 and 8 are the lines that change.} other {}}',
  'iching.typed.trigrams.label': 'Two trigrams and a moving line',
  'iching.typed.trigrams.shape':
    'Upper trigram, lower trigram, then the moving line from 1 (bottom) to 6. A trigram is its number or its name (乾, qian).',
  'iching.typed.trigrams.numbers': 'Trigram numbers',
  'iching.typed.hexagram.label': 'A hexagram and its changing lines',
  'iching.typed.hexagram.shape':
    'The hexagram, 1 to 64 ({order}), then its changing lines from 1 to 6 written together (25 is lines 2 and 5). The lines may be left out.',
  'iching.typed.error.values':
    'Six values are needed, each 6, 7, 8 or 9, {from, select, top {top line first} other {bottom line first}}: for example 789867.',
  'iching.typed.error.upper':
    'The upper trigram is a number from 1 to 8 or a name such as 乾 or qian.',
  'iching.typed.error.lower':
    'The lower trigram is a number from 1 to 8 or a name such as 乾 or qian.',
  'iching.typed.error.moving': 'The moving line is a number from 1 (bottom) to 6 (top).',
  'iching.typed.error.hexagram': 'The hexagram number is from 1 to 64.',
  'iching.typed.error.changing':
    'Changing lines are numbers from 1 to 6, each once, written together: for example 25. Leave them out when none change.',
  'iching.typed.error.none':
    'Your settings say that no line changes, so a moving or changing line cannot be set. Leave it out, or change this in Settings.',
  'iching.typed.error.shape':
    'This is not one of the three ways: six line values (789867), two trigrams and a moving line (3 5 2), or a hexagram and its changing lines (11 25).',

  // Hexagram figure and summary (HexagramFigure, HexagramSummary)
  'hexagram.figure': 'Hexagram figure, top line to bottom: {lines}',
  'hexagram.figureLine':
    '{kind, select, yang {yang} yin {yin} yangChanging {yang, changing} yinChanging {yin, changing} unset {not set} other {}}',
  'hexagram.figureSep': '; ',
  'hexagram.primary': 'Primary hexagram',
  'hexagram.relating': 'Relating hexagram',
  'hexagram.nuclear': 'Nuclear hexagram',
  'hexagram.number': 'Hexagram {n}',
  'hexagram.numberIn': 'Hexagram {n} ({order})',
  'hexagram.unknown': 'Not found in the hexagram table',
  'hexagram.lower': 'Lower trigram',
  'hexagram.upper': 'Upper trigram',
  'hexagram.changingLines': 'Changing lines',
  'hexagram.noChanging': 'none',

  // The cast on the reading page (CastPanel)
  'cast.title': 'I Ching cast',
  'cast.technique': 'How you cast',
  'cast.values': 'Lines, bottom to top',
  'cast.note': 'Your note',
  'cast.noTable':
    'The hexagram table is not available right now, so only the line values are shown.',
  'cast.classical':
    'Classical text (public domain, from the method pack; not written by Seshatlas)',
  'cast.judgment': 'Judgment of the primary hexagram (卦辞)',
  'cast.lineText': 'Changing line {n} (爻辞)',
  'cast.extraLine': 'All six lines changing (用九 / 用六)',
  'cast.derived': 'Derived facts (not an interpretation)',

  // Method facts panel (MethodFactsPanel): card methods, plain tables
  'facts.title': 'Method facts',
  'facts.lead':
    'Derived from the cards you recorded. These are facts about where cards lie, not an interpretation.',
  'facts.summary': '{caption} ({count, plural, one {# row} other {# rows}})',
  'facts.yes': 'Yes',
  'facts.no': 'No',
  'facts.notLaid': '(not in the layout)',
  'facts.sigNone': 'No significator designated.',
  'facts.noGrid': 'This spread has no grid or line, so there are no facts about neighbours.',
  'facts.gridSize': '{rows} rows × {cols} columns',
  'facts.mirrorCentre':
    '{source, select, significator {Centre: the significator, at row {row}, column {col}.} grid_centre {Centre: the middle of the grid, at row {row}, column {col}.} other {Centre: row {row}, column {col}.}}',
  'facts.aettNone': 'No aett (blank rune)',
  'facts.orientation':
    '{key, select, upright {Upright} reversed {Reversed} merkstave {Merkstave} other {{key}}}',
  'facts.colour': '{colour, select, red {Red} black {Black} other {{colour}}}',
  'facts.repeat':
    '{kind, select, pair {Pair} triple {Three of a kind} quad {Four of a kind} set {More than four} other {{kind}}}',
  'facts.n.cards': 'Cards laid',
  'facts.n.runes': 'Runes laid',
  'facts.n.grid': 'Grid',
  'facts.n.jokers': 'Jokers',
  'facts.n.courts': 'Court cards (J, Q, K)',
  'facts.n.faceDown': 'Face down',
  'facts.n.unknown': 'Not found in the deck data',
  'facts.col.fact': 'Fact',
  'facts.col.value': 'Value',
  'facts.col.card': 'Card',
  'facts.col.position': 'Position',
  'facts.col.first': 'First card',
  'facts.col.second': 'Second card',
  'facts.col.house': 'House',
  'facts.col.number': 'Card number',
  'facts.col.ownHouse': 'In its own house',
  'facts.col.chebyshev': 'Chebyshev (diagonal counts one step)',
  'facts.col.manhattan': 'Manhattan (straight steps only)',
  'facts.col.count': 'Count',
  'facts.col.rank': 'Rank',
  'facts.col.kind': 'Kind',
  'facts.col.suits': 'Suits',
  'facts.col.suit': 'Suit',
  'facts.col.colour': 'Colour',
  'facts.col.aett': 'Aett',
  'facts.col.orientation': 'Orientation',
  'facts.col.theme': 'Theme',
  'facts.col.element': 'Element',
  'facts.cap.layout': 'Layout',
  'facts.cap.significator': 'Significator (designated by you)',
  'facts.cap.adjacent': 'Adjacent pairs (side by side, or above and below)',
  'facts.cap.diagonal': 'Diagonal pairs (touching at a corner)',
  'facts.cap.knight': 'Knight-move pairs (two steps one way, one the other)',
  'facts.cap.mirror': 'Mirror pairs (opposite sides of the centre)',
  'facts.cap.houses': 'Houses',
  'facts.cap.distances': 'Distance from the significator',
  'facts.cap.counts': 'Counts',
  'facts.cap.suits': 'Suits',
  'facts.cap.colours': 'Red and black',
  'facts.cap.repeated': 'Ranks laid more than once',
  'facts.cap.orientations': 'Orientations',
  'facts.cap.aetts': 'Aettir',
  'facts.cap.nonReversible': 'Runes that cannot be reversed',
  'facts.cap.themes': 'Themes',
  'facts.cap.elements': 'Elements',

  // Rule packs on the reading page, and the regrouped halves of a cast
  'rules.matched': 'Matched rules',
  'rules.fromPack': 'From the pack {name}',
  'regroup.title': 'Regrouped halves (半相重组)',
  'regroup.half': 'Half to regroup',
  'regroup.lower': 'Lower half',
  'regroup.upper': 'Upper half',
  'regroup.choose': 'Changing lines are in both halves: choose the half to regroup.',
  'regroup.legend':
    '1 is the primary, 2 the nuclear and 3 the relating hexagram. In each pair the first digit gives the upper trigram and the second the lower.',

  // Library: methods tab and the hexagram table (routes/library)
  'library.methods': 'Methods',
  'library.none': 'No methods installed',
  'library.noneBody':
    'Method packs add ways of recording a reading, such as the I Ching. None is installed and enabled.',
  'library.version': 'Version {version}',
  'library.adapter': 'Adapter: {adapter}',
  'library.inputKind':
    'Input: {kind, select, cards {cards} cast {cast lines} chart {chart} freeform {free text} none {none} other {{kind}}}',
  'library.browse': 'Browse the 64 hexagrams',
  'library.back': 'Back to methods',
  'library.noTable': 'This method has no table to browse.',
  'library.hex.title': 'Hexagrams',
  'library.hex.lead':
    'The 64 hexagrams in King Wen order, from the method pack. Names and texts are the pack’s, not written by Seshatlas.',
  'library.hex.search': 'Search hexagrams',
  'library.hex.hint': 'By number, Chinese name, pinyin or English name.',
  'library.hex.caption': 'The 64 hexagrams, in King Wen order',
  'library.hex.count': '{shown} of {total} hexagrams',
  'library.hex.none': 'No hexagram matches your search.',
  'library.hex.col.number': 'No.',
  'library.hex.col.figure': 'Figure',
  'library.hex.col.name': 'Name',
  'library.hex.col.gloss': 'English',
  'library.hex.classical': 'Classical text',
  'library.hex.classicalNote': 'Judgment (卦辞). Public domain, from the method pack.',
  'library.method.active': 'In use for new readings',
  'iching.pack.substituted': 'Recorded with {recorded}, showing {shown}.',
  'iching.pack.source': 'Names from {name}.',
};
