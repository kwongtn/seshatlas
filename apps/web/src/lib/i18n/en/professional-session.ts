// M9 Professional, sessions in the reading screens (slice W1b, docs/handoffs/m9-contracts.md sections 1 D9 and 10): the choice of a session,
// its fields, the client picker and the session card. Mechanics only (P2): labels, hints and errors. The summary and the booking reference
// are the person's own words; the app writes none of them.
export default {
  // The Session badge on a reading page and in lists.
  'professionalSession.badge': 'Session',

  // The choice in the new and edit reading form, shown only while Professional is on.
  'professionalSession.kind.label': 'Kind of entry',
  'professionalSession.kind.reading': 'Reading',
  'professionalSession.kind.session': 'Session',
  'professionalSession.kind.hint':
    'A session is a reading you did for a client. It also records the length, the fee and a summary your client may read in a report. Reports are made later, from the saved session; nothing is sent anywhere.',

  // The session fields.
  'professionalSession.fields.legend': 'Session details',
  'professionalSession.client.label': 'Client',
  'professionalSession.client.find': 'Find a client',
  'professionalSession.client.findHint': 'Only people marked as clients are listed.',
  'professionalSession.client.change': 'Change client',
  'professionalSession.client.none':
    'You have not added a client yet. A session is always for a client.',
  'professionalSession.client.add': 'Add a client',
  'professionalSession.client.addNote':
    'What you have entered here is kept on this device while you do.',
  'professionalSession.client.required': 'Choose the client this session is for.',
  'professionalSession.client.notClient':
    'This person is not marked as a client. Choose a client, or mark them as a client on their own page first.',
  'professionalSession.duration.label': 'Length in minutes',
  'professionalSession.duration.hint': 'Optional. Whole minutes, from 1 to 1440.',
  'professionalSession.duration.error': 'Enter whole minutes from 1 to 1440, or leave it empty.',
  'professionalSession.mode.label': 'How it was held',
  'professionalSession.mode':
    '{mode, select, in_person {In person} online {Online} email {By email} recorded {Recorded} other {{mode}}}',
  'professionalSession.fee.label': 'Fee',
  'professionalSession.fee.hint':
    'Optional. You see it here; a report shows it only if you include it.',
  'professionalSession.fee.error':
    'Enter an amount of 0 or more with at most two decimals, or leave it empty.',
  'professionalSession.currency.label': 'Currency',
  'professionalSession.currency.hint': 'Three letters, such as EUR or MYR.',
  'professionalSession.currency.error': 'Use a three-letter currency code, such as EUR.',
  'professionalSession.booking.label': 'Booking reference or link',
  'professionalSession.booking.hint':
    'Optional. Free text or a web link, for example to your booking tool. Seshatlas only keeps it.',
  'professionalSession.summary.label': 'Summary for the client',
  'professionalSession.summary.hint':
    'Optional. Your own words, as you want your client to read them. A report for this client prints this text as written; Seshatlas never writes or changes it.',

  // The session card on the reading page.
  'professionalSession.card.title': 'Session',
  'professionalSession.card.duration': 'Length',
  'professionalSession.card.minutes': '{count, plural, one {# minute} other {# minutes}}',
  'professionalSession.card.mode': 'Held',
  'professionalSession.card.fee': 'Fee',
  'professionalSession.card.feeNote':
    'Only you see this. A report includes it only if you choose to.',
  'professionalSession.card.booking': 'Booking reference',
  'professionalSession.card.summary': 'Shared with the client in reports',
  'professionalSession.card.summaryEmpty': 'No summary written yet.',
  'professionalSession.card.report': 'Create a report',
};
