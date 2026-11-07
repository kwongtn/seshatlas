// Beginner mode (ADR-0078): the words of the (i) popover and the explanations of the app's own terms (tier U).
// Loaded only while Beginner mode is on (`loadArea('help')`, from the first <Hint>). These texts say what a word in the
// APP means. They never say what a card, chart or reading means (P2); a tradition's terms come from guide packs (M8.1).
// A term is `help.app.<id>.term`, `.short` (plain text, 200 characters at most) and optionally `.body` (Markdown subset:
// paragraphs, emphasis, strong, lists, quotes, http(s) links).
export default {
  'help.open': 'About {term}',
  'help.close': 'Close',
  'help.more': 'More',
  'help.less': 'Less',
  'help.moreOf': 'More about {term}',
  'help.from': 'From {from}.',
  'help.from.app': 'the app',
  'help.footer': 'Explains a term, not a reading of your cards.',

  'help.app.bundle.term': 'Bundle',
  'help.app.bundle.short':
    'The text Seshatlas puts together from a reading, so that you can paste it into an AI assistant yourself.',
  'help.app.bundle.body':
    'A bundle holds the question, the cards in their positions, your notes and any extra context you ticked. You can read it before it goes anywhere.\n\nNothing is sent for you. You copy it or save it as a file, and **each export is recorded** under the reading.',

  'help.app.redaction.term': 'Redaction',
  'help.app.redaction.short':
    'Hides the names of people in a bundle before it leaves the app. Your saved readings are not changed.',
  'help.app.redaction.body':
    'There are three levels:\n\n- **None**: the text as you wrote it.\n- **Pseudonyms for people**: names are replaced by stand-ins.\n- **Remove people**: their details are left out.\n\nA stricter level from your defaults or from a person’s consent always wins over the one you pick here.',

  'help.app.scope.term': 'Scope',
  'help.app.scope.short':
    'One kind of access an app can ask for, such as reading your accepted interpretations. You decide which to grant.',
  'help.app.scope.body':
    'An app that connects starts with a small set of scopes that hold nothing personal. When it needs more, it asks, and you grant or deny each one.\n\nThe most sensitive scopes are never ticked for you.',

  'help.app.pending.term': 'Pending',
  'help.app.pending.short':
    'Text that an app proposed and that waits for your decision. It does not count anywhere until you accept it.',
  'help.app.pending.body':
    'While it is pending, the text stays out of your readings’ record, search, bundles and statistics. Accepting it asks you to confirm.',

  'help.app.export-record.term': 'Export record',
  'help.app.export-record.short':
    'A note the app keeps each time you copy or save a bundle: when, where it went and which redaction was used.',
  'help.app.export-record.body':
    'The record is how you can see what left the app, and a pasted-back answer can point to the export it answers. It is kept with the reading.',
};
