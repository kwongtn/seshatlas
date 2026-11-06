// The personal annotation layer (ADR-0043): the person's own wording, note and review flag on pack content,
// the review list and the library link. Loaded with those screens (`loadArea('annotations')`).
export default {
  // The panel (AnnotationPanel)
  'annotations.section': 'Your wording and notes',
  'annotations.lead':
    'Rename this, add a private note or flag it for review. The pack itself is never changed.',
  'annotations.toggle': 'Edit wording, add a note or flag for review',
  'annotations.toggleFor': 'Edit wording or flag for review: {label}',
  'annotations.packWording': 'Pack wording: {label}',
  'annotations.language': 'Language',
  'annotations.languageHint':
    '{all, select, true {Your wording applies in every language.} other {Your wording applies when you read in this language.}}',
  'annotations.allLanguages': 'All languages',
  'annotations.name': 'Your wording',
  'annotations.nameHint': 'Shown instead of the pack’s wording. Leave empty to keep the pack’s.',
  'annotations.note': 'Your note',
  'annotations.noteHint': 'Private to you. Shown only here and in the review list.',
  'annotations.remaining': '{count, plural, one {# character left} other {# characters left}}',
  'annotations.reviewLabel': 'Review',
  'annotations.reviewState':
    '{state, select, needs_review {Needs review} approved {Approved} other {No flag}}',
  'annotations.reviewNote': 'Review note',
  'annotations.reviewNoteHint': 'Why this needs a second look (optional).',
  'annotations.saved': 'Saved. Your wording shows from now on.',
  'annotations.remove': 'Remove my wording and note',
  'annotations.removed': 'Removed. The pack’s own wording is back.',
  'annotations.restored': 'Restored.',

  // The badge (ReviewBadge)
  'annotations.badge': 'Needs review',

  // Names of what can be annotated
  'annotations.kind':
    '{kind, select, card {Card} deck {Deck} spread {Spread} position {Position} hexagram {Hexagram} trigram {Trigram} method {Method} other {{kind}}}',

  // Method page extras
  'annotations.trigrams': 'Trigrams',
  'annotations.col.own': 'Your wording',

  // Review list (Library > Items I flagged for review)
  'annotations.review.title': 'Items I flagged for review',
  'annotations.review.lead':
    'Wording and notes you marked as needing a second look. Nothing here changes the packs.',
  'annotations.review.back': 'Back to the library',
  'annotations.review.pack': 'Pack',
  'annotations.review.allPacks': 'All packs',
  'annotations.review.language': 'Language',
  'annotations.review.count': '{count, plural, one {# item} other {# items}}',
  'annotations.review.empty': 'Nothing is flagged for review',
  'annotations.review.emptyBody':
    'When you flag a card, deck, spread or method for review, it appears here.',
  'annotations.review.noMatch': 'Nothing matches these filters.',
  'annotations.review.yourWording': 'Your wording: {name}',
  'annotations.review.reviewNote': 'Review note: {note}',
  'annotations.review.note': 'Note: {note}',
  'annotations.review.approve': 'Mark approved',
  'annotations.review.approveFor': 'Mark approved: {label}',
  'annotations.review.approvedStatus': 'Marked approved. It leaves this list.',
  'annotations.review.notInstalled': '{ref} (pack not installed)',

  // Library page
  'annotations.library.link': 'Items I flagged for review',
  'annotations.library.sentence': 'Wording and notes you marked for a second look.',
  'annotations.library.count':
    '{count, plural, =0 {Nothing flagged.} one {# item flagged.} other {# items flagged.}}',
};
