// M9 Professional, Settings (slice W2, docs/handoffs/m9-contracts.md sections 1 and 10): the switch, the practitioner's name, the
// disclaimers library and the consent texts page. Mechanics only (P2): every text a report or a client sees is the person's own wording.
// The three starter disclaimers are starter wording the person must review for their jurisdiction (SPEC 13, OPEN-QUESTIONS M9-8).
export default {
  // The section in Settings.
  'professionalSettings.title': 'Professional',
  'professionalSettings.lead':
    'For people who read for clients. It is off by default, and a diary kept by one person never needs it.',
  'professionalSettings.enabled': 'Use the professional features',
  'professionalSettings.enabledHint':
    'Turns on client details on a person’s page, sessions with a client, a consent text with a version and a channel for each client, and printable reports. While it is off, nothing changes for a one-person diary: no new screens and no new required fields. Turning it off again deletes nothing.',
  'professionalSettings.practitioner': 'Your name on reports',
  'professionalSettings.practitionerHint':
    'Printed at the top of a report. Leave it empty to print no name. Up to 200 characters.',

  // Disclaimers.
  'professionalSettings.disclaimers.title': 'Disclaimers',
  'professionalSettings.disclaimers.lead':
    'Short notices a report can carry. You write them and the app adds nothing of its own. When you make a report you choose which ones it prints; “Included in reports by default” only decides which are ticked to start with. Removing one here does not change reports already made: they keep the text they were made with.',
  'professionalSettings.disclaimers.count': '{count} of {max} used',
  'professionalSettings.disclaimers.emptyTitle': 'No disclaimers yet',
  'professionalSettings.disclaimers.emptyBody':
    'Write your own, or start from the three starter texts and edit them. A report can be made without any.',
  'professionalSettings.disclaimers.add': 'Add a disclaimer',
  'professionalSettings.disclaimers.full':
    'The limit of {max} disclaimers is reached. Remove one to add another.',
  'professionalSettings.disclaimers.starters': 'Add the three starter texts',
  'professionalSettings.disclaimers.startersNote':
    'Adds three short texts to the list below: for reflection and entertainment only, no medical, legal or financial advice, and adults only. Nothing is saved until you press Save, and you can edit or remove each one. They are starter wording, not legal advice: review them against the rules where you work before you rely on them.',
  'professionalSettings.disclaimers.startersNoRoom':
    'The three starter texts need room for three more disclaimers.',
  'professionalSettings.disclaimers.startersPresent': 'The starter texts are already in the list.',
  'professionalSettings.disclaimers.startersAdded':
    '{count, plural, one {# starter text added} other {# starter texts added}} at the end of the list. Review and edit them, then press Save.',

  // One disclaimer.
  'professionalSettings.row.legend': 'Disclaimer {n}',
  'professionalSettings.row.title': 'Title',
  'professionalSettings.row.titleHint': 'Up to 120 characters.',
  'professionalSettings.row.titleRequired': 'Give the disclaimer a title.',
  'professionalSettings.row.body': 'Text',
  'professionalSettings.row.bodyHint': 'Up to 2000 characters.',
  'professionalSettings.row.bodyRequired': 'Write the text of the disclaimer.',
  'professionalSettings.row.inReports': 'Included in reports by default',
  'professionalSettings.row.id': 'Identifier: {id}',
  'professionalSettings.row.idHint':
    'Saved reports refer to a disclaimer by this identifier, so it stays the same when you change the title.',
  'professionalSettings.row.idPending':
    'The identifier is made from the title when you save. After that it does not change.',
  'professionalSettings.row.duplicate':
    'Another disclaimer already has the identifier “{id}”. Remove this one and add it again with a different title.',
  'professionalSettings.row.up': 'Move disclaimer {n} up',
  'professionalSettings.row.down': 'Move disclaimer {n} down',
  'professionalSettings.row.remove': 'Remove disclaimer {n}',
  'professionalSettings.row.moved': 'Disclaimer moved to place {n} of {count}.',
  'professionalSettings.row.removed':
    'Disclaimer removed from the list. Press Save to keep this change.',

  // Consent texts and the field key, inside the section.
  'professionalSettings.consent.title': 'Consent texts',
  'professionalSettings.consent.lead':
    'The wording a client agrees to before anything that includes them is exported for a model. It is kept in numbered versions, and a version never changes.',
  'professionalSettings.consent.open': 'Open consent texts',
  'professionalSettings.key':
    'A client’s contact is stored encrypted. Saving one needs the server to be started with SESHATLAS_FIELD_KEY (see docs/DEPLOY.md); without it a contact cannot be saved. If the key is lost, the saved contacts cannot be read again. Nothing else is affected.',

  // The starter wording (it goes into the list as editable text).
  'professionalSettings.starter.reflection.title': 'For reflection and entertainment',
  'professionalSettings.starter.reflection.body':
    'This session is offered for reflection and entertainment only. It does not predict the future, and nothing said in it is certain.',
  'professionalSettings.starter.noAdvice.title': 'No medical, legal or financial advice',
  'professionalSettings.starter.noAdvice.body':
    'Nothing in this session or report is medical, legal or financial advice. For those matters, please consult a qualified professional.',
  'professionalSettings.starter.adults.title': 'Adults only',
  'professionalSettings.starter.adults.body':
    'This session is for adults only. By taking part you confirm that you are an adult where you live.',

  // The consent texts page.
  'professionalSettings.ct.title': 'Consent texts',
  'professionalSettings.ct.lead':
    'The wording a client agrees to before anything that includes them is exported for a model. Each wording is kept as a numbered version.',
  'professionalSettings.ct.back': 'Back to Settings',
  'professionalSettings.ct.off':
    'The professional features are off, so nothing asks for a consent text yet. You can still write one here.',
  'professionalSettings.ct.offLink': 'Open the Professional settings',
  'professionalSettings.ct.never.title': 'A version never changes',
  'professionalSettings.ct.never.body':
    'Once saved, a version cannot be edited or deleted. To change the wording, write a new version. A client’s consent stays tied to the version they accepted: after a new version their page shows that the consent text changed, and you can record their consent again.',
  'professionalSettings.ct.count': '{count, plural, one {# version} other {# versions}}',
  'professionalSettings.ct.list': 'Versions of the consent text, newest first',
  'professionalSettings.ct.emptyTitle': 'No consent text yet',
  'professionalSettings.ct.emptyBody':
    'This is the text you show a client, in your own words, before you record what they agreed to about export for a model. It is your wording and not legal advice; the app does not write it for you.',
  'professionalSettings.ct.version': 'v{n}',
  'professionalSettings.ct.latest': 'Latest',
  'professionalSettings.ct.written': 'Written {date}',
  'professionalSettings.ct.hash': 'Hash {hash}',
  'professionalSettings.ct.show': 'Text of v{n}',
  'professionalSettings.ct.fullHash':
    'Full hash (SHA-256 of the text, recorded with each consent): {hash}',
  'professionalSettings.ct.form.title': 'Write version {n}',
  'professionalSettings.ct.form.titleLabel': 'Title',
  'professionalSettings.ct.form.titleHint': 'A name for this version. Up to 200 characters.',
  'professionalSettings.ct.form.titleRequired': 'Give the version a title.',
  'professionalSettings.ct.form.bodyLabel': 'Text',
  'professionalSettings.ct.form.bodyHint':
    'In your own words. Up to 20000 characters. The same text as the latest version is not saved again.',
  'professionalSettings.ct.form.bodyRequired': 'Write the text.',
  'professionalSettings.ct.form.submit': 'Save as version {n}',
  'professionalSettings.ct.unchanged':
    'This is the same as the latest version. Change the text, or keep using that version.',
  'professionalSettings.ct.confirm.title': 'Save as version {n}?',
  'professionalSettings.ct.confirm.first':
    'This becomes version 1. It cannot be edited or deleted afterwards. To change the wording later you write a new version.',
  'professionalSettings.ct.confirm.next':
    'This becomes version {n}. It cannot be edited or deleted afterwards. Existing consents stay with the version they accepted; those clients will show that the consent text changed, until you record their consent again.',
  'professionalSettings.ct.confirm.save': 'Save version {n}',
  'professionalSettings.ct.saved': 'Version {n} saved.',
};
