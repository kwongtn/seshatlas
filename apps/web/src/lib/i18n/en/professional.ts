// M9 Professional, clients and consent (slice W1a, docs/handoffs/m9-contracts.md sections 1 to 3): the client fields of a
// person, the consent flow of a client (a consent text version and a channel), and the clients list. Mechanics only (P2):
// nothing here says what a card, a chart or a client's words mean. Loaded with the people screens and the clients route.
export default {
  // Client fields (the person form and the person page).
  'professional.client.title': 'Client details',
  'professional.client.lead':
    'Kept with this person only. They are never added to what you send to a model, to a connected app or to the statistics. Every field is optional.',
  'professional.client.contact': 'Contact',
  'professional.client.contactHint':
    'An email, a phone number or an address, up to 500 characters. Stored encrypted with the server’s field key. Empty the box to remove it.',
  'professional.client.contactLocked': 'Locked: this server has no usable SESHATLAS_FIELD_KEY',
  'professional.client.contactLockedHelp':
    'A contact is saved for this person but cannot be opened. Set SESHATLAS_FIELD_KEY to the key it was saved with and restart the server (see “Client contacts and the field key” in docs/DEPLOY.md). Until then it stays as it is and cannot be edited here.',
  'professional.client.contactTooLong': 'A contact can be up to 500 characters.',
  'professional.client.keyRequired':
    'To save a contact, the server needs SESHATLAS_FIELD_KEY (see “Client contacts and the field key” in docs/DEPLOY.md). Nothing was saved. Empty this box to save the rest.',
  'professional.client.language': 'Preferred language',
  'professional.client.languageHint':
    'A language tag such as en, zh-CN or ms: the language to write to them in.',
  'professional.client.languageInvalid': 'Use a language tag such as en or zh-CN.',
  'professional.client.intake': 'Intake notes',
  'professional.client.intakeHint': 'What you learned at the start. Up to 5,000 characters.',
  'professional.client.intakeTooLong': 'Intake notes can be up to 5,000 characters.',
  'professional.client.referral': 'Referral source',
  'professional.client.referralHint': 'Who or what sent them to you. Up to 200 characters.',
  'professional.client.referralTooLong': 'A referral source can be up to 200 characters.',
  'professional.client.retention': 'Review after (months)',
  'professional.client.retentionHint':
    'How many months after the last contact they are listed as due for review, from 1 to 240. Empty means never. The list only shows who is due; nothing is ever deleted for you.',
  'professional.client.retentionRange':
    'Enter a whole number of months from 1 to 240, or leave it empty.',

  // Refusals the server can answer when the page is out of date.
  'professional.client.errRequired': 'Client details need “This is a client” to be on.',
  'professional.client.errPresent':
    'Client details were added to this person elsewhere. Reload the page to see them, then turn this off.',

  // The person page, read only.
  'professional.client.empty': 'Nothing is recorded yet. Add details with Edit.',
  'professional.client.locked': 'Locked (no usable SESHATLAS_FIELD_KEY)',
  'professional.client.retentionValue':
    '{months, plural, one {# month after the last contact} other {# months after the last contact}}',

  // Professional is off.
  'professional.client.offLead': 'Client details are hidden while Professional is off.',
  'professional.client.offLink': 'Open Settings > Professional',

  // Turning "This is a client" off while details are kept.
  'professional.client.removeTitle': 'Remove the client details?',
  'professional.client.removeLead':
    '{name} will no longer be a client. Saving removes what is kept for them as a client:',
  'professional.client.removes':
    '{item, select, contact {The contact} language {The preferred language} intake {The intake notes} referral {The referral source} retention {The retention policy} other {}}',
  'professional.client.removeWarn': 'This cannot be undone. Nothing else about them changes.',
  'professional.client.removeConfirm': 'Remove the details and save',
  'professional.client.removeBack': 'Go back',

  // The consent form of a client (Change in the exports and consent card).
  'professional.consent.version': 'Consent text version',
  'professional.consent.versionHint':
    'The text they agreed to. The latest is chosen; pick an earlier one if that is what they were shown.',
  'professional.consent.versionOption': 'Version {version}: {title}',
  'professional.consent.versionOptionLatest': 'Version {version} (latest): {title}',
  'professional.consent.read': 'Read this version',
  'professional.consent.noText':
    'No consent text is written yet. Write one first, then record their agreement against it.',
  'professional.consent.noTextLink': 'Write the consent text',
  'professional.consent.textsFailed': 'The consent texts could not be loaded.',
  'professional.consent.textsRetry': 'Try again',
  'professional.consent.versionRequired': 'Choose the consent text they agreed to.',
  'professional.consent.channel': 'How it was given',
  'professional.consent.channelHint': 'Where they said it.',
  'professional.consent.channelChoose': 'Choose…',
  'professional.consent.channelRequired': 'Choose how the consent was given.',
  'professional.consent.channelName':
    '{channel, select, in_person {In person} online {Online} email {By email} paper {On paper} other {Other}}',
  'professional.consent.changed':
    'The consent text changed since {name} accepted version {from} (now version {to}). Their consent still counts; record it again if they should agree to the new text.',
  'professional.consent.again': 'Record consent again',
  'professional.consent.historyText': 'Consent text version {version} · {hash}',

  // The clients list.
  'professional.clients.title': 'Clients',
  'professional.clients.lead':
    'The people you read for professionally, and where their consent stands.',
  'professional.clients.new': 'New client',
  'professional.clients.results': 'Clients',
  'professional.clients.count': '{count, plural, one {# client} other {# clients}}',
  'professional.clients.emptyTitle': 'No clients yet',
  'professional.clients.emptyBody':
    'A client is a person you read for professionally. Add one to keep their consent and details together.',
  'professional.clients.textChanged': 'Consent text changed',
  'professional.clients.textChangedMeta': 'Accepted version {from}; the latest is version {to}.',
  'professional.clients.offTitle': 'Professional is off',
  'professional.clients.offBody':
    'Turn it on in Settings to keep client details and consent texts. Until then this list stays empty.',
  'professional.clients.offLink': 'Open Settings > Professional',
} as const;
