// People and things (SPEC §5.9, §9): entity list, form, birth data, page, consent, purge.
export default {
  'entities.title': 'People and things',
  'entities.new': 'New person or thing',
  'entities.type':
    '{type, select, person {Person} pet {Pet} property {Property} project {Project} event {Event} organization {Organization} other {Other}}',
  'entities.typePlural':
    '{type, select, person {People} pet {Pets} property {Properties} project {Projects} event {Events} organization {Organizations} other {Other}}',
  'entities.gender': '{gender, select, female {Female} male {Male} other {Other}}',
  'entities.gender.none': 'Not recorded',
  'entities.privacy':
    '{p, select, private {Private} client {Client} public_figure {Public figure} other {{p}}}',
  'entities.privacyHint':
    '{p, select, private {Someone or something from your own life. The usual choice.} client {Someone you read for professionally. Also turn on “This is a client” below.} public_figure {A person or organisation whose name is already widely known.} other {}}',
  'entities.role':
    '{role, select, querent {Querent} reader {Reader} mentioned {Mentioned} other {{role}}}',

  // List
  'entities.list.lead':
    'The people, pets, places and projects your readings are about. Write @Name in a question or a note to link one.',
  'entities.list.search': 'Search people and things',
  'entities.list.searchHint': 'Names, aliases, summaries and stories.',
  'entities.list.typeFilter': 'Show only',
  'entities.list.clientsOnly': 'Clients only',
  'entities.list.view': 'View',
  'entities.list.viewLive': 'Entries',
  'entities.list.viewTrash': 'Trash',
  'entities.list.results': 'Entries',
  'entities.list.trashResults': 'In the trash',
  'entities.list.summary': '{count, plural, =0 {No entries} one {# entry} other {# entries}}',
  'entities.list.noMatch': 'Nothing matches',
  'entities.list.noMatchBody': 'Try another name or alias, or clear the filters.',
  'entities.list.clear': 'Clear filters',
  'entities.list.trashEmpty': 'The trash is empty',
  'entities.list.trashEmptyBody':
    'Entries you move to the trash wait here until you restore them or delete them forever.',
  'entities.list.emptyTitle': 'No people or things yet',
  'entities.list.emptyBody':
    'Add someone you read for or about, a pet, a home or a project. Then write @Name in a reading to link it: its page gathers every reading that names it.',
  'entities.list.counts':
    '{stories, plural, one {# story} other {# stories}} · {readings, plural, one {# reading} other {# readings}}',
  'entities.list.deletedAt': 'Moved to the trash {when}',
  'entities.list.restoreNamed': 'Restore {name}',

  // Consent status (badge and explanation)
  'entities.consent.badge':
    '{status, select, missing {No consent recorded} refused {Refused LLM export} granted {Agreed to LLM export} not_required {Consent not needed} other {{status}}}',
  'entities.consent.explain':
    '{status, select, missing {{name} is a client and no consent is recorded. Nothing that includes them can be exported for a model until you record what they said.} refused {{name} said no to LLM export. Nothing that includes them can be exported for a model.} granted {{name} agreed to LLM export. Anything that includes them is redacted at least as shown below.} not_required {{name} is not a client and no consent is recorded. Exports follow your redaction settings for each destination.} other {}}',
  'entities.consent.floor': 'Minimum redaction: {profile}',
  'entities.consent.profileHint':
    '{profile, select, none {names and stories go as written} pseudonymize {names and aliases become “{pseudonym}”, birth data is cut to the month} strip {their sections are left out and mentions become a role word in brackets} other {}}',
  'entities.consent.change': 'Change',
  'entities.consent.formTitle': 'Record what they said',
  'entities.consent.formLead':
    'This records {name}’s own statement about their details going to a model, and when they made it. It is not a setting you choose for them. Record a new statement whenever it changes; earlier ones stay in the history.',
  'entities.consent.answer': 'Their answer',
  'entities.consent.yes': 'Agrees to LLM export',
  'entities.consent.yesHint':
    'Their details may be included in text you give a model, redacted at least as chosen below.',
  'entities.consent.no': 'Does not agree',
  'entities.consent.noHint': 'Nothing that includes them can be exported for a model.',
  'entities.consent.redactionMin': 'Minimum redaction',
  'entities.consent.clientFloor':
    'For a client the least is pseudonyms: their name is never sent as written.',
  'entities.consent.floorHint':
    'The least applied to anything about them. Your own settings may be stricter, never looser.',
  'entities.consent.when': 'When they said it',
  'entities.consent.whenHint': 'Date and time in {tz}.',
  'entities.consent.whenRequired': 'Enter the date and time they said it.',
  'entities.consent.note': 'Note',
  'entities.consent.noteHint': 'For example “agreed by email”.',
  'entities.consent.submit': 'Record consent',
  'entities.consent.recorded': 'Recorded what {name} said.',
  'entities.consent.history': 'History',
  'entities.consent.historyEmpty': 'Nothing recorded yet.',
  'entities.consent.agreed': 'Agreed',
  'entities.consent.refused': 'Did not agree',
  'entities.consent.current': 'Current',

  // Form
  'entities.alias.add': 'Add alias',
  'entities.alias.added': 'Added alias {alias}',
  'entities.alias.duplicate': '{alias} is already an alias',
  'entities.alias.max': 'At most {max} aliases',
  'entities.alias.suggestedLabel': 'Suggested aliases',
  'entities.alias.suggestAdd': 'Add alias {alias}',
  'entities.alias.suggestWhy':
    'Redaction only knows names and aliases. Add the short forms people use for them so exports can hide them too.',
  'entities.alias.suggestCaps':
    'Aliases of two or three capital letters such as “{alias}” are matched case-sensitively when redacting: only the exact capitals are replaced. Names and longer aliases match in any case.',
  'entities.alias.removed': 'Removed alias {alias}',
  'entities.form.newTitle': 'New person or thing',
  'entities.form.newLead': 'Only the type and the name are needed. Everything else can wait.',
  'entities.form.editTitle': 'Edit {name}',
  'entities.form.editTitleShort': 'Edit',
  'entities.form.trashedTitle': 'This entry is in the trash',
  'entities.form.trashedBody': 'Restore it on its page before editing it.',
  'entities.form.toPage': 'Go to its page',
  'entities.form.who': 'Who or what',
  'entities.form.type': 'Type',
  'entities.form.name': 'Name',
  'entities.form.renameHint':
    'Renaming does not change text you already wrote (for example @Old Name in a reading).',
  'entities.form.nameRequired': 'Enter a name.',
  'entities.form.nameTooLong': 'Use at most 200 characters.',
  'entities.form.aliases': 'Aliases',
  'entities.form.aliasesHint':
    'First names and nicknames belong here. Redaction only knows the name and the aliases: “Clara” is replaced only when it is an alias of “Clara Client”.',
  'entities.form.relationship': 'Relationship',
  'entities.form.relationshipHint':
    'To you: “sister”, “landlord”, “my condo”. When names are removed it becomes the role word, as in “[a colleague]”.',
  'entities.form.relationshipTooLong': 'Use at most 100 characters.',
  'entities.form.summary': 'Summary',
  'entities.form.summaryHint':
    'Markdown. A lasting description; dated notes go in the stories on its page.',
  'entities.form.gender': 'Gender',
  'entities.form.genderHint':
    'Only later chart providers (紫微斗数, 八字) use it. Nothing else reads it.',
  'entities.form.property': 'The property',
  'entities.form.propertyLead':
    'Two numbers you read yourself. Both are optional, and nothing is filled in for you.',
  'entities.form.facing': 'Facing in degrees (as measured with a compass)',
  'entities.form.facingHint':
    'Clockwise from North: 0 up to but not including 360. Seshatlas corrects nothing for magnetic declination.',
  'entities.form.facingInvalid': 'Use a number from 0 up to but not including 360.',
  'entities.form.period': 'Period',
  'entities.form.periodHint': 'A period from 1 to 9.',
  'entities.form.periodNone': 'Not set',
  'entities.form.periodInvalid': 'Use a whole number from 1 to 9.',
  'entities.form.propertyNotAllowed':
    'Facts about a property can only be saved on an entry of the type Property.',
  'entities.form.spellings': 'Spelling for counting letters',
  'entities.form.spellingLatin': 'Spelling in Latin letters',
  'entities.form.spellingLatinHint':
    'Typed by you. Used only by the numerology and gematria views, to count letters. It never replaces the name.',
  'entities.form.spellingLatinInvalid': 'Use 1 to 200 characters, with no control characters.',
  'entities.form.spellingHebrew': 'Spelling in Hebrew letters',
  'entities.form.spellingHebrewHint':
    'Typed by you, in Hebrew letters. Used only by the numerology and gematria views. It never replaces the name. Points and accents are removed when you save.',
  'entities.form.spellingHebrewInvalid': 'Use Hebrew letters and spaces only.',
  'entities.form.birth': 'Birth or beginning',
  'entities.form.birthLead':
    'A person’s or a pet’s birth, a home’s completion or key handover, a project’s kick-off. Leave it out if you do not know.',
  'entities.form.privacy': 'Privacy and consent',
  'entities.form.privacyClass': 'Privacy class',
  'entities.form.privacyClassHint':
    'A label for you. What may leave the system is decided by the client switch and consent.',
  'entities.form.isClient': 'This is a client',
  'entities.form.isClientHint':
    'A client is never included in anything exported for a model (copied, downloaded or sent to a connected app) until you record their consent on their page. With consent, their names are at least replaced by the pseudonym.',
  'entities.form.pseudonym': 'Pseudonym',
  'entities.form.pseudonymHint':
    'How this entry appears in redacted exports. Leave it empty to get one automatically (“Person A”).',
  'entities.form.pseudonymHintEdit':
    'How this entry appears in redacted exports. Keep it stable, so earlier exports still match.',
  'entities.form.pseudonymRequired': 'Enter a pseudonym.',
  'entities.form.pseudonymShort': 'Use at least 2 characters.',
  'entities.form.pseudonymTooLong': 'Use at most 60 characters.',
  'entities.form.pseudonymTaken': 'Another entry already uses this pseudonym.',
  'entities.form.pseudonymIsName': 'A pseudonym cannot be the name or an alias of any entry.',
  'entities.form.create': 'Save',
  'entities.form.saveChanges': 'Save changes',
  'entities.form.created': 'Added {name}.',
  'entities.form.saved': 'Saved {name}.',

  // Birth data
  'entities.birth.calendar': 'Calendar',
  'entities.birth.calendarNone': 'No birth data',
  'entities.birth.solarName': 'Solar (公历)',
  'entities.birth.lunarName': 'Lunar (农历)',
  'entities.birth.timeKnown': 'How well the time is known',
  'entities.birth.timeKnownHint':
    'Charts that need a time are worked out only for an exact or approximate time.',
  'entities.birth.tk':
    '{k, select, exact {Exact time} approximate {Approximate time} date_only {Date only} unknown {Time not known} other {{k}}}',
  'entities.birth.tkHint':
    '{k, select, exact {Known to the minute, for example from a birth certificate.} approximate {Roughly known, for example “around dawn”.} date_only {Only the day was given; no time is kept.} unknown {Nobody knows the time; only the day is kept.} other {}}',
  'entities.birth.date': 'Date',
  'entities.birth.time': 'Time',
  'entities.birth.dateRequired': 'Enter the date.',
  'entities.birth.timeRequired': 'Enter the time, or choose “Date only”.',
  'entities.birth.lunarDate': '农历 date',
  'entities.birth.lunarYear': 'Year',
  'entities.birth.lunarYearHint': '1901 to 2099',
  'entities.birth.lunarMonth': 'Month',
  'entities.birth.lunarDay': 'Day',
  'entities.birth.leap': '闰月 (leap month)',
  'entities.birth.leapHint': 'The repeated month some years have, for example 闰六月 in 2025.',
  'entities.birth.leapShort': '闰月',
  'entities.birth.lunarTimeHint': 'The local clock time on that day.',
  'entities.birth.yearRange': 'Use a year from 1901 to 2099.',
  'entities.birth.checking': 'Checking the calendar…',
  'entities.birth.lunarPreview': '农历 {date} · {ganzhi}年',
  'entities.birth.solarPreview': '= {date} (公历)',
  'entities.birth.lunarMissing':
    '{date} is not in the calendar: that year has no such 闰月, or the month has only 29 days. Choose another day.',
  'entities.birth.lunarOnSave': 'The 农历 date is worked out when you save.',
  'entities.birth.previewFailed':
    'The date could not be checked just now. It is checked again when you save.',
  'entities.birth.lunarInvalidServer':
    'This 农历 date does not exist: that year has no such 闰月, or the month has only 29 days.',
  'entities.birth.tz': 'Time zone',
  'entities.birth.tzHint': 'Where the clock time was read. Yours unless you change it.',
  'entities.birth.tzInvalid': 'Choose a time zone from the list.',
  'entities.birth.place': 'Place',
  'entities.birth.placeName': 'Place name',
  'entities.birth.lat': 'Latitude',
  'entities.birth.lon': 'Longitude',
  'entities.birth.noLookup':
    'There is no online lookup. Type the coordinates from a map you trust, or leave them empty.',
  'entities.birth.latRange': 'Use a latitude from −90 to 90.',
  'entities.birth.lonRange': 'Use a longitude from −180 to 180.',
  'entities.birth.pair': 'Enter both latitude and longitude, or neither.',
  'entities.birth.locationEmpty': 'Give the place a name or coordinates, or leave it empty.',
  'entities.birth.placeTooLong': 'Use at most 200 characters.',
  'entities.birth.source': 'Source',
  'entities.birth.sourceHint': 'Where it comes from, for example “told me directly”.',
  'entities.birth.sourceTooLong': 'Use at most 500 characters.',
  'entities.birth.storedTitle': 'Stored now',
  'entities.birth.asEntered': 'as entered',

  // Stories
  'entities.story.title': 'Stories',
  'entities.story.add': 'Add a story',
  'entities.story.addSubmit': 'Add story',
  'entities.story.save': 'Save story',
  'entities.story.date': 'Date',
  'entities.story.text': 'Story',
  'entities.story.textHint': 'Markdown. What happened, what they told you.',
  'entities.story.tags': 'Tags',
  'entities.story.dateRequired': 'Enter the date.',
  'entities.story.textRequired': 'Write the story first.',
  'entities.story.added': 'Story added.',
  'entities.story.deleted': 'Story deleted.',
  'entities.story.restored': 'Story restored.',
  'entities.story.editNamed': 'Edit the story of {date}',
  'entities.story.deleteNamed': 'Delete the story of {date}',
  'entities.story.emptyTitle': 'No stories yet',
  'entities.story.emptyBody':
    'Dated notes: what happened and what they told you. They are what a model may need for context, and search finds them.',

  // Entity page
  'entities.page.aliases': 'Also: {aliases}',
  'entities.page.client': 'Client',
  'entities.page.pseudonym': 'Appears as “{pseudonym}” in redacted exports.',
  'entities.page.moveToTrash': 'Move to trash',
  'entities.page.inTrash':
    'This entry is in the trash. It is hidden everywhere else and cannot be changed until you restore it.',
  'entities.page.purge': 'Delete forever',
  'entities.page.trashed': 'Moved {name} to the trash.',
  'entities.page.restored': 'Restored {name}.',
  'entities.page.notFound': 'This entry could not be found. It may have been deleted forever.',
  'entities.page.about': 'About',
  'entities.page.noSummary': 'No summary yet.',
  'entities.page.birth': 'Birth or beginning',
  'entities.page.noBirth': 'No birth data.',
  'entities.readings.title': '{count, plural, =0 {Readings} other {Readings · #}}',
  'entities.readings.emptyTitle': 'No readings name this entry yet',
  'entities.readings.emptyBody':
    'Write @{name} in a reading’s question or notes, or choose them as the querent.',
  'entities.readings.roles': 'Role in this reading:',
  'entities.charts.title': 'Derived charts',
  'entities.charts.recompute': 'Recompute',
  'entities.charts.recomputed': 'Charts recomputed.',
  'entities.charts.provider': '{id, select, lunar {农历 calendar} moon {Moon} other {{id}}}',
  'entities.charts.footer':
    'Computed by {provider} v{version}. This is a calculation, not an interpretation.',
  'entities.charts.emptyTimed':
    'No charts yet. They are worked out from the birth data when its time is exact or approximate.',
  'entities.charts.emptyNoBirth': 'Charts are worked out from birth data. Add it with Edit.',

  // Related
  'entities.related.title': 'Related',
  'entities.related.edit': 'Edit links',
  'entities.related.empty': 'Nothing linked yet.',
  'entities.related.incoming': 'links here as “{relation}”',
  'entities.related.unavailable': 'An entry in the trash',
  'entities.related.editorLabel': 'Links from {name}',
  'entities.related.editorLead':
    'Links from {name} to other entries. Links to {name} are edited on the other entry’s page.',
  'entities.related.none': 'No links yet.',
  'entities.related.relationFor': 'Relation to {name}',
  'entities.related.noteFor': 'Note on the link to {name}',
  'entities.related.remove': 'Remove the link to {name}',
  'entities.related.addTitle': 'Add a link',
  'entities.related.target': 'Entry',
  'entities.related.targetHint': 'Type a name or alias, then choose.',
  'entities.related.relation': 'Relation',
  'entities.related.relationHint': 'For example “partner of”, “owned by”, “part of”.',
  'entities.related.note': 'Note',
  'entities.related.add': 'Add link',
  'entities.related.added': 'Link to {name} added. Save the links to keep it.',
  'entities.related.save': 'Save links',
  'entities.related.saved': 'Links saved.',
  'entities.related.chooseFirst': 'Choose an entry from the list.',
  'entities.related.relationRequired': 'Say how they relate.',
  'entities.related.self': 'An entry cannot link to itself.',
  'entities.related.unknown': 'This entry no longer exists or is in the trash. Remove the link.',

  // What has left the system (SPEC §10.5)
  'entities.left.title': 'What has left the system about this entry',
  'entities.left.emptyTitle': 'Nothing about {name} has left the system',
  'entities.left.emptyBody':
    'Copies and downloads for a model that include this entry, and downloads of this entry, are listed here.',
  'entities.left.exports': 'Exports for a model',
  'entities.left.downloads': 'Downloads of this entry',
  'entities.left.redaction': 'Redaction: {profile}',
  'entities.left.chartCopy': 'Birth chart as Markdown: {chart}, read as of {date}, {language}',
  'entities.left.openReading': 'Open the reading',
  'entities.left.download':
    '{readings, plural, one {# reading} other {# readings}}, {attachments, plural, one {# photo} other {# photos}}, {size}',
  'entities.left.downloadTransfer':
    'For another instance: {readings, plural, one {# reading} other {# readings}}, {attachments, plural, one {# photo} other {# photos}}, {size}',
  'entities.left.exportLink': 'Download the full subject-access file for {name} (.zip)',
  'entities.left.exportHint':
    'The zip holds the entry (YAML and Markdown, with its stories and consent history), every reading that names it, including those in the trash, and their photos, as stored and without redaction. Each download is listed above.',

  // In exports (ADR-0024)
  'entities.exports.title': 'In exports',
  'entities.exports.lead':
    'How {name} appears in text you copy or save for a model. The strictest of this, your Settings default for the destination and your choice in the export dialog applies.',
  'entities.exports.formHint': 'Starts from your Settings default for new people.',
  'entities.exports.none': 'Show the real name',
  'entities.exports.noneHint': 'The name and aliases go out as you wrote them.',
  'entities.exports.pseudonymize': 'Use a pseudonym',
  'entities.exports.pseudonymizeHint':
    'The name and aliases become “{pseudonym}”; emails and phone numbers are removed.',
  'entities.exports.strip': 'Remove',
  'entities.exports.stripHint':
    'The name and aliases become a plain role word such as “[a colleague]”; birth data and places are left out.',
  'entities.exports.save': 'Save',
  'entities.exports.saved': 'Saved how {name} appears in exports.',
  'entities.exports.savedPartly':
    'Saved, but how it appears in exports was not recorded: {message} Set it on the page.',
  'entities.exports.now': 'In exports: {profile}, {hint}.',

  // Delete forever
  'entities.purge.title': 'Delete forever',
  'entities.purge.body':
    'This removes the entry with its stories, links, consent history and charts. It cannot be undone; only a note that something was deleted stays.',
  'entities.purge.previewTitle': 'What will change in your diary',
  'entities.purge.counting': 'Counting…',
  'entities.purge.willChange':
    'This will change {readings, plural, one {# reading} other {# readings}} and {revisions, plural, one {# earlier revision} other {# earlier revisions}}.',
  'entities.purge.asQuerent':
    '{count, plural, one {# reading has} other {# readings have}} them as the querent.',
  'entities.purge.asReader':
    '{count, plural, one {# reading has} other {# readings have}} them as the reader.',
  'entities.purge.mentionedIn':
    '{count, plural, one {# reading mentions} other {# readings mention}} them; the link is removed.',
  'entities.purge.interpretations':
    '{count, plural, one {# interpretation (written or pasted) is} other {# interpretations (written or pasted) are}} edited.',
  'entities.purge.notesAfter':
    '{count, plural, one {# prediction or follow-up note is} other {# prediction and follow-up notes are}} edited.',
  'entities.purge.otherEntries':
    '{count, plural, one {# other entry is} other {# other entries are}} edited ({stories, plural, one {# story} other {# stories}} among them).',
  'entities.purge.captions':
    '{count, plural, one {# photo caption is} other {# photo captions are}} edited.',
  'entities.purge.cases':
    '{count, plural, one {# Reverse engineer case is} other {# Reverse engineer cases are}} kept, but no longer linked to this person; a saved earlier birth record in them is dropped.',
  'entities.purge.casesScrub': 'Their titles, notes and event notes are rewritten too.',
  'entities.purge.skipped':
    '{count, plural, one {# name or alias is} other {# names or aliases are}} also used by another entry and will not be rewritten.',
  'entities.purge.replaceLegend': 'Where {name} is the querent or reader, show them as',
  'entities.purge.placeholder': 'A placeholder: {code}',
  'entities.purge.placeholderHint':
    'Keeps {name} recognisable as one anonymous participant across your readings, so patterns survive. This is pseudonymisation, not anonymity: someone who holds an old backup or export that contains their id, together with your server’s secret, could link the placeholder back to them.',
  'entities.purge.anonymous': 'The word “anonymous”',
  'entities.purge.anonymousHint':
    'Cannot be linked across readings, so continuity is lost. The stronger privacy choice.',
  'entities.purge.replaceRequired': 'Choose one to continue.',
  'entities.purge.noReplace':
    '{name} is not the querent or reader of any reading, so there is nothing to replace.',
  'entities.purge.scrubLegend': 'Also clean up your own words (optional)',
  'entities.purge.scrubMentions': 'Replace “@{name}” and “@alias” in my text',
  'entities.purge.scrubMentionsHint':
    'Edits your questions, notes and card notes and their earlier revisions, interpretations you wrote or pasted (replies from a model too), follow-ups, other entries’ summaries and stories, and photo captions.',
  'entities.purge.scrubPlain': 'Also replace the name and aliases of {name} written without “@”',
  'entities.purge.scrubPlainHint':
    'Whole words in any capitalisation for Latin letters; every occurrence for Chinese, Japanese and Korean. For a name like “Will” or “Hope” this also changes ordinary words, so check the counts above. Someone else’s longer name that contains it (“Alex Wong” around “Alex”) is left alone.',
  'entities.purge.scrubWarning':
    'This rewrites history, earlier revisions included, and none of it can be undone. Backups and mirror files you made earlier still contain the old text. Tags and saved searches are not edited.',
  'entities.purge.codeLead': 'To confirm, type its short id:',
  'entities.purge.input': 'Short id',
  'entities.purge.confirm': 'Delete forever',
  'entities.purge.mismatch': 'This does not match the short id.',
  'entities.purge.notDeleted':
    'It is no longer in the trash (restored elsewhere). Move it to the trash first.',
  'entities.purge.done': 'Deleted {name} forever.',
  'entities.purge.doneReplaced':
    'Where they were the querent or reader, your readings now show {label}.',
  'entities.purge.doneKept':
    'Backups, mirror files and exports you made earlier still contain what they contained. Delete or replace those if it matters.',
  'entities.purge.count.stories': '{count, plural, one {# story} other {# stories}}',
  'entities.purge.count.links': '{count, plural, one {# link} other {# links}}',
  'entities.purge.count.consent_records':
    '{count, plural, one {# consent record} other {# consent records}}',
  'entities.purge.count.snapshots': '{count, plural, one {# chart} other {# charts}}',
  'entities.purge.count.readings_unlinked':
    '{count, plural, one {# reading no longer linked} other {# readings no longer linked}}',
  'entities.purge.count.rewrittenReadings':
    '{count, plural, one {# reading rewritten} other {# readings rewritten}}',
  'entities.purge.count.rewrittenRevisions':
    '{count, plural, one {# earlier revision rewritten} other {# earlier revisions rewritten}}',

  // Moving one entry to another instance or account (ET, ADR-0117): the export dialog, on the entry page
  'entities.transfer.export.button': 'Export for another instance',
  'entities.transfer.export.buttonHint':
    'A smaller file made to be imported into another Seshatlas, or into another account on this one: this entry, the readings it is in and their photos. You choose what happens to the other entries connected to it.',
  'entities.transfer.export.title': 'Export for another instance',
  'entities.transfer.export.lead':
    'Makes a file that another Seshatlas, or another account here, can import. It holds {name} and what you choose below. The file is not encrypted: keep it as private as the diary itself.',
  'entities.transfer.export.loading': 'Looking for the entries connected to this one…',
  'entities.transfer.export.readings': 'Include readings and photos',
  'entities.transfer.export.readingsOn':
    '{readings, plural, one {# reading names this entry} other {# readings name this entry}}, with {attachments, plural, one {# photo} other {# photos}}. Interpretations, predictions and follow-ups go with them. Earlier revisions, export records and the trash do not.',
  'entities.transfer.export.readingsOff':
    'Only the entry and the entries it links to are in the file.',
  'entities.transfer.export.sessions':
    '{count, plural, one {# client session that names this entry is not included in a transfer.} other {# client sessions that name this entry are not included in a transfer.}}',
  'entities.transfer.export.relatedTitle': 'Connected entries',
  'entities.transfer.export.relatedLead':
    'Choose, for each connected entry, what goes in the file. A placeholder is a stand-in with only the name you give it.',
  'entities.transfer.export.none':
    'No other entry is connected to this one, so nothing else needs a choice.',
  'entities.transfer.export.why':
    '{why, select, link {Linked from this entry} querent {Asked a reading} reader {Read a reading} mentioned {Mentioned in a reading} other {Connected}}',
  'entities.transfer.export.trashed': 'In the trash',
  'entities.transfer.export.choiceLegend': 'What goes in the file for {name}',
  'entities.transfer.export.placeholder': 'Replace with a placeholder',
  'entities.transfer.export.placeholderHint':
    'The file holds only a stand-in with the name below and the kind of entry. Its name and aliases are replaced where the app knows them.',
  'entities.transfer.export.bring': 'Bring along',
  'entities.transfer.export.bringHint':
    'The file holds the whole entry: name, aliases, summary, birth data, stories, links and consent history.',
  'entities.transfer.export.bringClientHint':
    'This entry is a client, so the file would also hold the client record: notes and referral source as written, and contact details encrypted with this server’s key.',
  'entities.transfer.export.nameLabel': 'Placeholder name for {name}',
  'entities.transfer.export.nameHint':
    'Starts as the pseudonym this app already uses for the entry, so nothing real leaves unless you type it.',
  'entities.transfer.export.nameRequired': 'Give the placeholder a name.',
  'entities.transfer.export.nameTaken':
    'Another entry in this file already has this name. Give each placeholder a name of its own.',
  'entities.transfer.export.noteTitle': 'A placeholder is not anonymisation',
  'entities.transfer.export.note':
    'It replaces the names and aliases this app knows. A different spelling, a nickname that is not saved as an alias, a name written inside a photo or a detail that points to the person can still be in the file.',
  'entities.transfer.export.clientWarn':
    'This file would hold a client’s record. Treat it as you would the client’s own file: send it only where you would send that record, and delete it once it has been imported.',
  'entities.transfer.export.submit': 'Make the file',
  'entities.transfer.export.making': 'Making the file…',
  'entities.transfer.export.doneTitle': 'The file was made',
  'entities.transfer.export.doneBody':
    'Your browser saved {file}. Import it from People and things on the other side. Keep it private, and delete it when it has been imported.',
  'entities.transfer.export.doneSkipped':
    'The placeholders could not clear everything: {count, plural, one {# place in the file may still show a name} other {# places in the file may still show a name}}. A word that another entry shares is left alone, and a last check can still find a name. Look through the file before you send it.',

  // The import dialog, opened from People and things
  'entities.transfer.import.open': 'Import',
  'entities.transfer.import.title': 'Import an entry',
  'entities.transfer.import.lead':
    'Choose a file made with “Export for another instance”. Nothing is written until you have seen what would happen and press Import.',
  'entities.transfer.import.file': 'Transfer file (.zip)',
  'entities.transfer.import.fileHint':
    'The “everything about this entry” download from an entry page is for subject access and cannot be imported.',
  'entities.transfer.import.checking': 'Checking the file…',
  'entities.transfer.import.checkAgain': 'Check again',
  'entities.transfer.import.reportLead':
    '{count, plural, one {# entry} other {# entries}} in the file. This is what an import would do. Nothing has been written yet.',
  'entities.transfer.import.blocking':
    'Some points must be settled before you can import. They are marked “Must settle”.',
  'entities.transfer.import.stale':
    'You changed a choice. Check again to see what it would do before you import.',
  'entities.transfer.import.needTarget': 'Choose the entry to merge into before you check again.',
  'entities.transfer.import.changed':
    'Something changed while the import was being prepared, or a point is still open. Nothing was imported. Check again, then import.',
  'entities.transfer.import.again': 'Import this file again anyway',
  'entities.transfer.import.importing': 'Importing…',
  'entities.transfer.import.entries': 'Entries in the file',
  'entities.transfer.import.role':
    '{role, select, root {The exported entry} bring {Brought along} placeholder {Placeholder} other {{role}}}',
  'entities.transfer.import.action': 'What to do with {name}',
  'entities.transfer.import.action.create': 'Create',
  'entities.transfer.import.action.create_new_id': 'Create with a new id',
  'entities.transfer.import.action.merge': 'Merge into…',
  'entities.transfer.import.action.skip': 'Skip',
  'entities.transfer.import.actionHelp':
    '{action, select, create {A new entry is made from this one.} create_new_id {A new entry is made, with an id of its own.} merge {The two are joined. Nothing of yours is removed.} skip {Nothing of this entry is imported. Readings that need it as their querent or reader are not imported either.} other {}}',
  'entities.transfer.import.mergePick': 'Merge {name} into',
  'entities.transfer.import.mergePickHint':
    'Search your entries by name or alias. Entries in the trash are not offered.',
  'entities.transfer.import.mergeInto': 'Merges into {name}.',
  'entities.transfer.import.mergeTarget': 'Choose an entry to merge into.',
  'entities.transfer.import.prefer': 'When they differ',
  'entities.transfer.import.preferMine': 'Keep mine',
  'entities.transfer.import.preferTheirs': 'Take theirs',
  'entities.transfer.import.preferHelp':
    'Either way, what is only on one side is added: aliases, stories and links. This decides the single values that differ, such as the summary.',
  'entities.transfer.import.preferTheirsWarn':
    'Taking theirs replaces your values, the ones marked “Mine”, with the file’s. This cannot be undone, except by editing them back by hand.',
  'entities.transfer.import.candidates': 'Entries of yours with the same name or alias',
  'entities.transfer.import.mergeThis': 'Merge into this',
  'entities.transfer.import.mergeThisNamed': 'Merge into {name}',
  'entities.transfer.import.rename': 'New name for this entry',
  'entities.transfer.import.renameHint':
    'Choose a name that is not the pseudonym of another of your entries.',
  'entities.transfer.import.diffs': 'Where they differ',
  'entities.transfer.import.diffField':
    '{field, select, name {Name} relationship {Relationship} summary {Summary} gender {Gender} spellings {Spelling for counting letters} birth {Birth} property {Property facts} privacy_class {Privacy} other {{field}}}',
  'entities.transfer.import.mine': 'Mine',
  'entities.transfer.import.theirs': 'In the file',
  'entities.transfer.import.empty': '(empty)',
  'entities.transfer.import.adds':
    'Adds {stories, plural, one {# story} other {# stories}}, {aliases, plural, one {# alias} other {# aliases}} and {links, plural, one {# link} other {# links}}.',
  'entities.transfer.import.totals': 'Readings and photos',
  'entities.transfer.import.totalsNone': 'The file holds no readings.',
  'entities.transfer.import.totalsToImport':
    '{count, plural, one {# reading will be imported.} other {# readings will be imported.}}',
  'entities.transfer.import.totalsHere':
    '{count, plural, one {# reading is already here and is not imported again.} other {# readings are already here and are not imported again.}}',
  'entities.transfer.import.totalsLeftOut':
    '{count, plural, one {# reading is left out, because its querent or reader is skipped.} other {# readings are left out, because their querent or reader is skipped.}}',
  'entities.transfer.import.totalsPhotos':
    '{count, plural, one {# photo} other {# photos}} ({size}) will be added.',
  'entities.transfer.import.totalsStatus':
    'An interpretation keeps its status: text from an app stays pending until you accept it.',
  'entities.transfer.import.severity':
    '{severity, select, info {Note} warning {Warning} blocking {Must settle} other {{severity}}}',
  'entities.transfer.import.issues': 'About the file',
  'entities.transfer.import.issue.unknown':
    'Something in this file needs your attention (code {code}).',
  'entities.transfer.import.issue.ID_EXISTS_HERE':
    'This entry is already in your journal. By default it is merged into the one you have, keeping your values where they differ.',
  'entities.transfer.import.issue.NAME_MATCH_OTHER':
    'You have an entry with the same name or alias. If it is the same person or thing, merge into it.',
  'entities.transfer.import.issue.NAME_IS_PSEUDONYM':
    'The name in the file is the pseudonym of another of your entries, so the two would be confused. Give this entry another name.',
  'entities.transfer.import.issue.NAME_IS_PSEUDONYM.alias':
    '{count, plural, one {# alias was left out, because it is the pseudonym of another of your entries.} other {# aliases were left out, because they are pseudonyms of other entries of yours.}}',
  'entities.transfer.import.issue.TYPE_MISMATCH':
    'The entry you chose is a different kind of entry. Choose another, or create this one as new.',
  'entities.transfer.import.issue.TARGET_TRASHED':
    'The entry you chose is in the trash. Restore it first, or choose another.',
  'entities.transfer.import.issue.TARGET_UNKNOWN':
    'The entry you chose does not exist here. Choose another.',
  'entities.transfer.import.issue.DECISION_UNKNOWN':
    'A choice names an entry that is not in this file. Close this window and choose the file again.',
  'entities.transfer.import.issue.PURGED_HERE':
    'An entry with this id was deleted forever from your journal earlier. It is created again as a new entry with a new id.',
  'entities.transfer.import.issue.PLACEHOLDER_STUB':
    'This is a stand-in that the exporting side named: it holds only a name and a kind. The real entry may already be here. If it is, choose Merge into and pick it.',
  'entities.transfer.import.issue.CONSENT_RESET':
    'Consent for sharing with a model starts as “not recorded” and has to be asked for again. The consent history comes along.',
  'entities.transfer.import.issue.CLIENT_NOT_MERGED':
    'This is a client in the file, but the entry you merge into is not. The client record is not copied.',
  'entities.transfer.import.issue.CLIENT_NOT_IMPORTED':
    'This is a client in the file, but professional mode is off here. It is imported as an ordinary private entry, without the client record.',
  'entities.transfer.import.issue.CONTACT_NOT_IMPORTED':
    'The client’s contact details are encrypted with a key this server does not have, so they are left out. The rest of the client record is imported.',
  'entities.transfer.import.issue.ALIASES_TRUNCATED':
    '{count, plural, one {# alias was left out, because an entry holds at most 50.} other {# aliases were left out, because an entry holds at most 50.}}',
  'entities.transfer.import.issue.LINKS_DROPPED':
    '{count, plural, one {# link was left out, because the entry it points to is not imported.} other {# links were left out, because the entries they point to are not imported.}}',
  'entities.transfer.import.issue.MENTIONS_DROPPED':
    '{count, plural, one {# mention in a reading was dropped, because the entry it names is skipped.} other {# mentions in readings were dropped, because the entries they name are skipped.}}',
  'entities.transfer.import.issue.PACK_MISSING':
    '{count, plural, one {# reading uses a deck or spread that is not installed here. It is imported as written and shows fully once the pack is installed.} other {# readings use a deck or spread that is not installed here. They are imported as written and show fully once the pack is installed.}}',
  'entities.transfer.import.issue.QUOTA_EXCEEDED':
    'The photos in this file would take you over your storage limit. Free some space first.',
  'entities.transfer.import.issue.ALREADY_IMPORTED':
    'This same file was imported before ({at}). Importing it again may add the same entries a second time.',
  'entities.transfer.import.issue.AGENT_TEXT_PENDING':
    '{count, plural, one {# interpretation written by an assistant arrives as pending. You have to accept it again.} other {# interpretations written by an assistant arrive as pending. You have to accept them again.}}',
  'entities.transfer.import.issue.CONSENT_REFUSAL_KEPT':
    'A refusal to share this entry with a model is kept. A grant is not carried over: if you want one, record it again.',
  'entities.transfer.import.issue.SESSIONS_NOT_IMPORTED':
    'The file holds client sessions. They are not imported: sessions never travel in a transfer.',
  'entities.transfer.import.issue.PHOTO_SKIPPED':
    '{count, plural, one {# photo will not be added.} other {# photos will not be added.}}',
  'entities.transfer.import.invalid.NOT_A_ZIP':
    'This is not a zip this app can read, or it is larger than the limits allow.',
  'entities.transfer.import.invalid.NO_MANIFEST':
    'This zip was not made by “Export for another instance”. Export the entry again with that option; the subject-access download cannot be imported.',
  'entities.transfer.import.invalid.MANIFEST':
    'The list of files inside does not match the files that are there. The zip may be damaged or edited.',
  'entities.transfer.import.invalid.FILE':
    'A file inside is not in the expected format. The zip may be damaged or edited.',
  'entities.transfer.import.invalid.MISMATCH':
    'The files inside do not agree with each other. The zip may be damaged or edited.',
  'entities.transfer.import.invalid.REFERENCE':
    'A reading in the file names an entry that is not in the file. Export the entry again.',
  'entities.transfer.import.invalid.ATTACHMENT':
    'A photo in the file does not match its record. The zip may be damaged.',
  'entities.transfer.import.invalid.other':
    'This file is not a valid transfer file, or it is too large.',
  'entities.transfer.import.busy':
    'Another import is running on this server. Try again in a minute.',
  'entities.transfer.import.doneTitle': 'Import finished',
  'entities.transfer.import.doneCreated':
    '{count, plural, one {# entry created} other {# entries created}}',
  'entities.transfer.import.doneMerged':
    '{count, plural, one {# entry merged into one of yours} other {# entries merged into yours}}',
  'entities.transfer.import.doneReadings':
    '{count, plural, one {# reading imported} other {# readings imported}}',
  'entities.transfer.import.donePhotos':
    '{count, plural, one {# photo added} other {# photos added}}',
  'entities.transfer.import.openRoot': 'Open the imported entry',
  'entities.transfer.import.rootSkipped':
    'The exported entry itself was skipped, so there is no entry to open.',
};
