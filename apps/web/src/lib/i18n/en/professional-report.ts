// M9 Professional, reports and the client lifecycle (slice W3, docs/handoffs/m9-contracts.md sections 5 to 8): the report builder, the print
// view, the retention banner and the audit and subject access cards of a client's page. Mechanics only (P2): a report holds the person's own
// words (the session summary, the interpretations they accepted and ticked, their follow-up notes and disclaimers); the app adds no sentence
// to it except fixed headings. Printing is the browser's and records nothing.
export default {
  // ---- The builder (/readings/<id>/report) ----
  'professionalReport.builder.title': 'Report for this session',
  'professionalReport.builder.lead':
    'A report is a frozen copy of what you choose below, made to print or to save as a PDF for your client. It holds only your own words: the session summary, the interpretations you accepted and tick here, your follow-up notes and the disclaimers you choose. The app adds nothing of its own.',
  'professionalReport.builder.back': 'Back to the reading',
  'professionalReport.builder.notSession.title': 'Reports are for sessions',
  'professionalReport.builder.notSession.body':
    'A report is made from a session with a client. This reading is not a session, so there is nothing to make a report from.',

  'professionalReport.builder.summary.title': 'Session summary',
  'professionalReport.builder.summary.hint':
    'The summary your client may see. It is printed as you wrote it. It is changed on the session itself.',
  'professionalReport.builder.summary.empty':
    'This session has no summary yet. A report can still be made from interpretations you tick below.',
  'professionalReport.builder.summary.edit': 'Edit the session',

  'professionalReport.builder.interp.title': 'Interpretations',
  'professionalReport.builder.interp.lead':
    'Only interpretations you have accepted are listed. Tick the ones to print.',
  'professionalReport.builder.interp.empty':
    'This session has no accepted interpretation. An interpretation is printed only after you have accepted it on the reading page.',
  'professionalReport.builder.interp.label': 'Interpretation {n}, {author}, {date}',
  'professionalReport.builder.interp.untitled': '(no text)',

  'professionalReport.builder.options.title': 'Also in the report',
  'professionalReport.builder.followups.label': 'Include the follow-up plan',
  'professionalReport.builder.followups.hint':
    '{count, plural, one {# follow-up note with text is printed, oldest first.} other {# follow-up notes with text are printed, oldest first.}}',
  'professionalReport.builder.followups.none':
    'There are no follow-up notes with text on this session yet.',
  'professionalReport.builder.fee.label': 'Include the fee',
  'professionalReport.builder.fee.hint': 'Prints {amount}. It is off unless you tick it.',
  'professionalReport.builder.fee.none': 'No fee is recorded on this session.',

  'professionalReport.builder.disclaimers.title': 'Disclaimers',
  'professionalReport.builder.disclaimers.lead':
    'Ticked disclaimers are printed. The ones marked “Included in reports by default” in Settings start ticked.',
  'professionalReport.builder.disclaimers.none':
    'No disclaimers are defined. A report does not need one.',
  'professionalReport.builder.disclaimers.link': 'Add them in Settings, under Professional',

  'professionalReport.builder.create': 'Create report',
  'professionalReport.builder.creating': 'Creating the report',
  'professionalReport.builder.blocked':
    'Nothing to print yet. Add a summary to the session or tick an interpretation.',
  'professionalReport.builder.saved':
    'The report is saved as a frozen copy. You can delete it later; the session is not touched.',

  'professionalReport.error.nothingSelected':
    'The report would be empty. Add a summary to the session or tick at least one interpretation.',
  'professionalReport.error.notAccepted':
    'One of the ticked interpretations is no longer accepted. Reload the page and tick again.',
  'professionalReport.error.notSession':
    'This reading is not a session, so no report can be made from it.',
  'professionalReport.error.clientRequired':
    'The client of this session is in the trash, no longer marked as a client, or deleted. Restore or fix the client first.',
  'professionalReport.error.disclaimerUnknown':
    'A disclaimer was removed in Settings. Reload the page and tick again.',

  // The reports already made
  'professionalReport.list.title': 'Reports already made',
  'professionalReport.list.lead':
    'Each report is a frozen copy. It does not change when the session or a disclaimer changes.',
  'professionalReport.list.empty': 'No report has been made from this session yet.',
  'professionalReport.list.made': 'Made {when}',
  'professionalReport.list.version': 'Template version {version}',
  'professionalReport.list.open': 'Open',
  'professionalReport.list.openLabel': 'Open the report made {when}',
  'professionalReport.list.delete': 'Delete',
  'professionalReport.list.deleteLabel': 'Delete the report made {when}',
  'professionalReport.list.deleteTitle': 'Delete this report?',
  'professionalReport.list.deleteBody':
    'This deletes only this saved copy of the report. The session, its summary and its interpretations stay as they are, and you can make a new report at any time.',
  'professionalReport.list.deleteConfirm': 'Delete the report',
  'professionalReport.list.deleted': 'Report deleted.',

  // ---- The print view (/readings/<id>/report/<report id>) ----
  'professionalReport.print.back': 'Back to the reports of this session',
  'professionalReport.print.button': 'Print or save as PDF',
  'professionalReport.print.note':
    'Use Print, then Save as PDF. Printing is not an export: nothing is recorded and nothing is sent.',
  'professionalReport.print.notFound': 'This report was not found. It may have been deleted.',
  'professionalReport.print.loading': 'Loading the report',
  'professionalReport.print.practitioner': 'Prepared by',
  'professionalReport.print.client': 'Client',
  'professionalReport.print.when': 'Date and time',
  'professionalReport.print.duration': 'Duration',
  'professionalReport.print.durationValue': '{minutes} min',
  'professionalReport.print.mode': 'Format',
  'professionalReport.print.fee': 'Fee',
  'professionalReport.print.mode.in_person': 'In person',
  'professionalReport.print.mode.online': 'Online',
  'professionalReport.print.mode.email': 'By email',
  'professionalReport.print.mode.recorded': 'Recorded',
  'professionalReport.print.cards': 'Cards',
  'professionalReport.print.spread': 'Spread: {name}',
  'professionalReport.print.noCards': 'No cards were recorded for this session.',
  'professionalReport.print.empty': 'Empty position',
  'professionalReport.print.position': 'Position {n}',
  'professionalReport.print.upright': 'Upright',
  'professionalReport.print.reversed': 'Reversed',
  'professionalReport.print.summary': 'Summary',
  'professionalReport.print.interpretations': 'Interpretations',
  'professionalReport.print.followups': 'Follow-up plan',
  'professionalReport.print.noFollowups': 'No follow-up notes were recorded.',
  'professionalReport.print.disclaimers': 'Disclaimers',
  'professionalReport.print.version': 'Template version {version}',

  // ---- The retention banner ----
  'professionalReport.retention.title': 'Clients to review',
  'professionalReport.retention.lead':
    'These clients reached the retention period you set for them. This list only shows who they are. Seshatlas never deletes anything by itself: you decide, one client at a time.',
  'professionalReport.retention.due': 'Due now',
  'professionalReport.retention.upcoming': 'Due within 60 days',
  'professionalReport.retention.dueOn': 'Review by {date}',
  'professionalReport.retention.months':
    '{months, plural, one {# month after the last contact} other {# months after the last contact}}',
  'professionalReport.retention.review': 'Review',
  'professionalReport.retention.reviewLabel': 'Review {name}',

  // ---- The audit card ----
  'professionalReport.audit.title': 'Access and activity',
  'professionalReport.audit.lead':
    'What has happened with this person’s record: exports, reads by connected apps, reports, consent and downloads. Newest first. Only a fixed description is shown for each line, never the text of a reading.',
  'professionalReport.audit.empty': 'Nothing has been recorded for this person yet.',
  'professionalReport.audit.more': 'Show more',
  'professionalReport.audit.loading': 'Loading the activity',
  'professionalReport.audit.openReading': 'Open the reading',
  'professionalReport.audit.actor.user': 'You',
  'professionalReport.audit.actor.system': 'Seshatlas',
  'professionalReport.audit.actor.mcp': 'A connected app',
  'professionalReport.audit.actor.other': 'Another actor',
  'professionalReport.audit.export.bundle':
    'A bundle for a model was exported with this person in it.',
  'professionalReport.audit.export.chart': 'A chart of this person was exported.',
  'professionalReport.audit.mcp.read': 'A connected app read a reading that includes this person.',
  'professionalReport.audit.consent.granted': 'Consent was recorded: this person agreed.',
  'professionalReport.audit.consent.refused': 'Consent was recorded: this person did not agree.',
  'professionalReport.audit.report.created': 'A report was created.',
  'professionalReport.audit.report.deleted': 'A report was deleted.',
  'professionalReport.audit.subject_export.created': 'Everything about this person was downloaded.',
  'professionalReport.audit.retention.due':
    'The retention period passed and this person was listed for review.',
  'professionalReport.audit.other': 'Other activity.',

  // ---- The subject access card ----
  'professionalReport.subject.title': 'Subject access',
  'professionalReport.subject.lead':
    'If {name} asks what you hold about them, or asks you to delete it, both can be done from here.',
  'professionalReport.subject.download.title': 'Download everything about this person',
  'professionalReport.subject.download.body':
    'A zip file written for {name}: their details with the contact in clear text, the consent history with the consent texts it cites, every session and reading they are part of as you keep it, their reports, their photos and the activity list. Names of other people who are not linked to {name} are replaced by pseudonyms. Keep the file safe: it holds personal data. The download is listed in the activity.',
  'professionalReport.subject.download.link': 'Download everything about {name} (.zip)',
  'professionalReport.subject.delete.title': 'Delete everything about this person',
  'professionalReport.subject.delete.lead':
    'Deleting takes two steps. The first can be undone, the second cannot.',
  'professionalReport.subject.delete.step1':
    'Move {name} to the trash. Nothing is deleted yet; the person is hidden and can be restored.',
  'professionalReport.subject.delete.step2':
    'In the trash, choose Delete forever. You will see what will change, choose how {name} appears in readings, and type a code to confirm. This deletes their details, notes, links, consent records and every report made for them. A note that something was deleted stays, without the name.',
  'professionalReport.subject.delete.trash': 'Move to trash',
  'professionalReport.subject.delete.inTrash': '{name} is in the trash.',
  'professionalReport.subject.delete.purge': 'Delete forever',
  'professionalReport.subject.delete.kept':
    'Backups, mirror files and files you downloaded earlier keep what they held. Delete or replace those too if it matters.',

  // ---- The purge dialog, additions for a client ----
  'professionalReport.purge.reports':
    '{count, plural, one {# report made for this client is deleted} other {# reports made for this client are deleted}}, whatever you choose below. A report holds the client’s name.',
  'professionalReport.purge.sessions':
    'A session’s summary and booking reference are rewritten only when a rewrite option below is on. With both off they stay as you wrote them.',
  'professionalReport.purge.done.reports':
    '{count, plural, one {# report deleted} other {# reports deleted}}',
};
