// English messages for the settings screens. Keys are 'settings.<name>'; values are ICU (format.ts).
export default {
  'settings.title': 'Settings',
  'settings.lead': 'How Seshatlas looks and works for you. Each section saves on its own.',
  'settings.nav': 'Settings sections',
  'settings.more.title': 'More',
  'settings.apps.title': 'Connected apps',
  'settings.apps.lead':
    'Let Claude Desktop, Claude Code or another program read your journal and propose interpretations. They wait for you in Pending; nothing they write counts until you accept it.',
  'settings.apps.open': 'Connected apps',
  'settings.apps.pending': 'Pending',
  'settings.apps.permissions': 'Permissions',
  'settings.apps.audit': 'Audit log',
  'settings.saved': 'Settings saved',
  'settings.saveSection': 'Save: {section}',

  'settings.profile.title': 'Profile',
  'settings.profile.lead': 'Your name, your time zone, and how the app looks.',
  'settings.profile.name': 'Your name',
  'settings.profile.nameRequired': 'Please enter a name.',
  'settings.profile.tz': 'Time zone',
  'settings.profile.tzHint':
    'New readings start in this zone. Each reading keeps the zone it was recorded in.',
  'settings.profile.uiLocale': 'App language',
  'settings.profile.displayNote':
    'Language and theme change at once. The theme is remembered on this device only.',

  'settings.cardLang.title': 'Card language',
  'settings.cardLang.lead':
    'The language of card names, meanings and spread positions, on screen and in exports.',
  'settings.cardLang.label': 'Card language',
  'settings.cardLang.auto': 'Same as interface',
  'settings.cardLang.hint':
    'Used where the deck has it; otherwise English, then the deck’s first language. Search finds cards by name in every installed language.',

  'settings.defaults.title': 'Defaults',
  'settings.defaults.lead':
    'What a new reading, a copy or an export starts with. You can change each one at the time.',
  'settings.defaults.deck': 'Default deck',
  'settings.defaults.spread': 'Default spread',
  'settings.defaults.newestHint': 'New readings use the newest installed version.',
  'settings.defaults.none': 'None, choose each time',
  'settings.defaults.missing': '{id} (not installed)',
  'settings.defaults.streaks': 'Show streak counters',
  'settings.defaults.streaksHint':
    'Counts the days in a row with a daily card. Off unless you turn it on.',
  'settings.defaults.redaction': 'Redaction when text leaves Seshatlas',
  'settings.defaults.redactionLead':
    'How the people in your readings are hidden when you copy or export. A person’s own consent setting can make it stricter.',
  'settings.defaults.clipboard': 'Copy to the clipboard',
  'settings.defaults.file': 'Export to a file',
  'settings.defaults.bundle': 'Context bundles',
  'settings.defaults.bundleLead':
    'The starting point when you prepare a reading for a language model.',
  'settings.defaults.template': 'Prompt template',
  'settings.defaults.templateNone': 'The method’s default template',
  'settings.defaults.maxTokens': 'Size limit (tokens)',
  'settings.defaults.maxTokensHint':
    'From {min, number} to {max, number}. Longer bundles are shortened to fit.',
  'settings.defaults.maxTokensError': 'Enter a whole number from 500 to 60,000.',

  'settings.redaction.none': 'None',
  'settings.redaction.pseudonymize': 'Pseudonymise',
  'settings.redaction.strip': 'Strip',
  'settings.redaction.noneHint': 'Text as you wrote it.',
  'settings.redaction.pseudonymizeHint':
    'Names become pseudonyms; emails, phone numbers and places are removed; birth dates keep only the year and month.',
  'settings.redaction.stripHint':
    'Sections about people are left out; each mention becomes a role word, such as “[a colleague]”.',

  'settings.iching.title': 'I Ching',
  'settings.iching.lead':
    'How a cast is shown and how you type it. These change the screen and how your entry is read. A saved cast always holds the same six values, so readings, search and exports are the same whichever you choose.',
  'settings.iching.order.label': 'Hexagram order',
  'settings.iching.order.hint':
    'Changes the number shown for a hexagram and the number you type, such as “11 25”. Saved readings, search and exports always keep the King Wen number.',
  'settings.iching.order.kingWen': 'King Wen (the traditional order, 乾 1, 坤 2)',
  'settings.iching.order.fuXi': 'Fu Xi (Shao Yong’s binary order, 乾 1 to 坤 64)',
  'settings.iching.order.mawangdui': 'Mawangdui (the silk manuscript, 乾, 否, 遁, 履 …)',
  'settings.iching.sequence.label': 'Where the three hexagrams sit',
  'settings.iching.sequence.hint':
    'First to last, in the preview and on the reading page. The relating hexagram only shows when a line changes.',
  'settings.iching.sequence.option': '{first}, {second}, {third}',
  'settings.iching.part.primary': 'Primary',
  'settings.iching.part.relating': 'Relating',
  'settings.iching.part.nuclear': 'Nuclear',
  'settings.iching.flow.label': 'How the hexagrams sit',
  'settings.iching.flow.column': 'Stacked',
  'settings.iching.flow.row': 'Side by side where there is room',
  'settings.iching.flow.hint': 'Where there is no room they are stacked.',
  'settings.iching.mark.label': 'Mark for a changing line',
  'settings.iching.mark.traditional': 'Traditional: a ring on yang, a cross on yin',
  'settings.iching.mark.dot': 'A dot at the centre of the line',
  'settings.iching.mark.cross': 'A cross at the centre of the line',
  'settings.iching.mark.hint':
    'Preview, from the bottom: changing yang, changing yin, then yang and yin that stay.',
  'settings.iching.lines.label': 'Which lines change',
  'settings.iching.lines.usual': '6 and 9 change (the usual way)',
  'settings.iching.lines.reversed': '7 and 8 change (the other way round)',
  'settings.iching.lines.none': 'No line changes (only yin and yang)',
  'settings.iching.lines.hint':
    'A saved cast always holds the usual 6, 7, 8 and 9. The number you type or tap is translated when you enter it.',
  'settings.iching.from.label': 'Start entering from',
  'settings.iching.from.bottom': 'Bottom line first',
  'settings.iching.from.top': 'Top line first',
  'settings.iching.from.hint':
    'The order of the six lines on the entry screen, and of six typed values.',

  'settings.filters.title': 'Saved filters',
  'settings.filters.lead': 'Filters you saved on the timeline. Remove the ones you no longer use.',
  'settings.filters.emptyTitle': 'No saved filters yet',
  'settings.filters.emptyBody': 'Set filters on the timeline and save them there.',
  'settings.filters.toTimeline': 'Open the timeline',
  'settings.filters.remove': 'Remove “{name}”',
  'settings.filters.removed': 'Removed “{name}”',
  'settings.filters.restored': 'Filter restored',

  'settings.packs.title': 'Packs',
  'settings.packs.lead':
    'The decks, spreads, meanings and prompts installed on this server, and importing new ones.',
  'settings.packs.open': 'Manage packs',
  'settings.packs.installed': 'Installed packs',
  'settings.packs.emptyTitle': 'No packs installed',
  'settings.packs.emptyBody': 'Import a pack above to get started.',
  'settings.packs.kind.deck': 'Decks',
  'settings.packs.kind.spread': 'Spreads',
  'settings.packs.kind.overlay': 'Meaning overlays',
  'settings.packs.kind.prompts': 'Prompts',
  'settings.packs.kind.method': 'Methods',
  'settings.packs.kind.guide': 'Guides',
  'settings.packs.kindOne.deck': 'Deck',
  'settings.packs.kindOne.spread': 'Spread',
  'settings.packs.kindOne.overlay': 'Meaning overlay',
  'settings.packs.kindOne.prompts': 'Prompts',
  'settings.packs.kindOne.method': 'Method',
  'settings.packs.kindOne.guide': 'Guide',
  'settings.packs.methods.title': 'Method packs',
  'settings.packs.methods.note':
    'New readings use the pack you choose here. Readings you already saved keep the pack they were saved with, so choosing another pack changes nothing you have recorded.',
  'settings.packs.methods.active': 'In use for new readings',
  'settings.packs.methods.use': 'Use this one',
  'settings.packs.methods.useLabel': 'Use this one: {name}',
  'settings.packs.methods.saved': '{name} will be used for new readings.',
  'settings.packs.methods.licence': 'Licence: {spdx}',
  'settings.packs.methods.languages': 'Languages: {list}',
  'settings.packs.methods.schools': 'Schools: {list}',
  'settings.packs.methods.presets': 'Orb presets: {list}',
  'settings.packs.methods.rulesTitle': 'Rules',
  'settings.packs.methods.rulesNote':
    'Every rules pack that is installed runs on the reading page; there is nothing to choose.',
  'settings.packs.methods.chartNote':
    'Chart data packs let you replace star tables, schools, aspects and orbs with your own YAML. Import one above like any other pack; it appears here beside the built-in one, and the chart settings offer its schools and presets.',
  'settings.packs.guides.title': 'Guides',
  'settings.packs.guides.note':
    'A guide explains the words of a tradition. Choose one for each tradition; the built-in guide answers whatever yours does not cover. Installing or updating a guide never changes your choice, and a guide never reads your cards.',
  'settings.packs.guides.paused':
    'Guides are read while Beginner mode is on, and by the Glossary. Nothing is loaded here until you ask.',
  'settings.packs.guides.show': 'Show guides',
  'settings.packs.guides.glossary': 'Open the Glossary',
  'settings.packs.guides.emptyTitle': 'No guide is installed',
  'settings.packs.guides.emptyBody':
    'A guide is a pack that explains the words of a tradition and names its sources. Import one above.',
  'settings.packs.guides.active': 'Explains this tradition',
  'settings.packs.guides.use': 'Use this guide',
  'settings.packs.guides.useLabel': 'Use this guide: {name}',
  'settings.packs.guides.useBuiltin': 'Use the built-in guide',
  'settings.packs.guides.useBuiltinLabel': 'Use the built-in guide for {scope}',
  'settings.packs.guides.saved': '{name} now explains {scope}.',
  'settings.packs.guides.reset': 'The built-in guide now explains {scope}.',
  'settings.packs.guides.counts':
    '{terms, plural, one {# term} other {# terms}}, {entries, plural, one {# background entry} other {# background entries}}',
  'settings.packs.guides.review': '{reviewed} reviewed / {draft} draft',
  'settings.packs.guides.draftNote':
    'A draft carries the label “Draft, not yet reviewed” wherever its text is shown. A guide you wrote yourself carries no label.',
  'settings.packs.guides.scope.app': 'This app',
  'settings.packs.guides.scope.tarot': 'Tarot',
  'settings.packs.guides.scope.lenormand': 'Lenormand',
  'settings.packs.guides.scope.runes': 'Runes',
  'settings.packs.guides.scope.playing-cards': 'Playing cards',
  'settings.packs.guides.scope.iching': 'I Ching',
  'settings.packs.guides.scope.ziwei': 'Zi Wei Dou Shu',
  'settings.packs.guides.scope.bazi': 'Bazi',
  'settings.packs.guides.scope.western-astrology': 'Western astrology',
  'settings.packs.guides.scope.spreads': 'Spreads',
  'settings.packs.guides.scope.mesoamerican': 'Mesoamerican calendars',
  'settings.packs.guides.scope.feng-shui': 'Feng Shui',
  'settings.packs.guides.scope.vedic': 'Vedic astrology',
  'settings.packs.guides.scope.numerology': 'Numerology',
  'settings.packs.guides.scope.hebrew': 'Hebrew calendar',
  'settings.packs.guides.scope.kp': 'KP (Krishnamurti Paddhati)',
  'settings.packs.guides.scope.human-design': 'Human Design',
  'settings.packs.source.builtin': 'Built in',
  'settings.packs.source.import': 'Imported',
  'settings.packs.source.user': 'Yours',
  'settings.packs.enabled': 'Enabled',
  'settings.packs.disabled': 'Disabled',
  'settings.packs.import': 'Import a pack',
  'settings.packs.importLead':
    'A pack is a .zip file with a deck, spread, overlay, prompt or method in it. All of it is checked before anything is installed.',
  'settings.packs.file': 'Pack file (.zip)',
  'settings.packs.fileHint': 'Up to {max}.',
  'settings.packs.chooseFile': 'Choose a .zip file first.',
  'settings.packs.tooLarge': 'This file is {size}. A pack can be at most {max}.',
  'settings.packs.submit': 'Check and install',
  'settings.packs.done':
    '{count, plural, =0 {Nothing new to install} one {Pack installed} other {# packs installed}}',
  'settings.packs.installedTitle':
    '{count, plural, =0 {Nothing new was installed} one {Installed # pack} other {Installed # packs}}',
  'settings.packs.warningsTitle': 'Worth a look',
  'settings.packs.invalidTitle': 'The pack was not installed',
  'settings.packs.invalidLead':
    'Nothing was changed. Fix what is listed below and import it again.',
  'settings.packs.summary':
    '{errors, plural, =0 {No errors} one {# error} other {# errors}}, {warnings, plural, =0 {no warnings} one {# warning} other {# warnings}}',
  'settings.packs.wholePack': 'The pack as a whole',
  'settings.packs.line': 'Line {line}',
  'settings.packs.lineColumn': 'Line {line}, column {column}',
  'settings.packs.severity.error': 'Error',
  'settings.packs.severity.warning': 'Warning',
  'settings.packs.conflictTitle': 'A pack with this id is already installed',
  'settings.packs.conflictLead': 'Choose how to go on, or leave it as it is.',
  'settings.packs.replace': 'Replace the installed pack',
  'settings.packs.replaceHint': 'The new files take the place of the installed ones.',
  'settings.packs.rename': 'Install as a renamed copy',
  'settings.packs.renameHint':
    'Installed beside the existing pack under a new id, such as “my-deck-2”.',
  'settings.packs.already': 'This exact version of the pack is already installed.',
  'settings.packs.notZip': 'This is not a pack .zip file.',

  'settings.ics.title': 'Calendar feed',
  'settings.ics.lead':
    'Subscribe from a calendar app to see when your predictions are due for a check-in. Your sessions with clients appear too, each only as “Seshatlas session” with a link back: never a name, a question, a fee or a summary.',
  'settings.ics.url': 'Feed address',
  'settings.ics.secret':
    'Keep this address private: anyone who has it can read the feed. If it was shared by mistake, make a new one.',
  'settings.ics.howTitle': 'How to subscribe',
  'settings.ics.apple': 'Apple Calendar: File › New Calendar Subscription, then paste the address.',
  'settings.ics.google':
    'Google Calendar: Other calendars › + › From URL. Google can only reach a server that is on the internet.',
  'settings.ics.outlook': 'Outlook: Add calendar › Subscribe from web, then paste the address.',
  'settings.ics.copy': 'Copy address',
  'settings.ics.copied': 'Address copied',
  'settings.ics.copyFailed':
    'Copying did not work. The address is selected; copy it with your keyboard.',
  'settings.ics.rotate': 'Make a new address',
  'settings.ics.off': 'Turn off',
  'settings.ics.on': 'Turn on the feed',
  'settings.ics.offState':
    'The feed is off. Turning it on makes a private address for your calendar app.',
  'settings.ics.rotateTitle': 'Make a new feed address?',
  'settings.ics.rotateBody':
    'The current address stops working at once. Calendars subscribed to it stop updating until you subscribe again with the new one.',
  'settings.ics.rotateConfirm': 'Make a new address',
  'settings.ics.rotated': 'New address ready. Subscribe again with it.',
  'settings.ics.turnedOn': 'Calendar feed on',
  'settings.ics.turnedOff': 'Calendar feed off',

  'settings.passphrase.lead': 'Changing it logs out every other device.',
  'settings.passphrase.current': 'Current passphrase',
  'settings.passphrase.new': 'New passphrase',
  'settings.passphrase.wrong': 'That is not the current passphrase.',
  'settings.passphrase.changed': 'Passphrase changed. Other devices are logged out.',
  'settings.passphrase.title': 'Passphrase',

  'settings.mirror.title': 'Plain-file mirror',
  'settings.mirror.lead':
    'The mirror writes everything as plain Markdown and YAML files in the data folder. You can read them without Seshatlas, and they can rebuild the database.',
  'settings.mirror.run': 'Write the mirror now',
  'settings.mirror.done': 'Mirror written {when}.',
  'settings.mirror.path': 'Folder, inside the data folder',
  'settings.mirror.count.readings': 'Readings',
  'settings.mirror.count.entities': 'People and other entities',
  'settings.mirror.count.packs': 'Packs',
  'settings.mirror.count.attachments': 'Photos',
  'settings.mirror.count.tombstones': 'Tombstones of deleted readings',

  'settings.trash.title': 'Trash',
  'settings.trash.lead':
    'Readings you deleted stay here until you restore them or delete them forever.',
  'settings.trash.open': 'Open the trash',
  'settings.trash.listLabel': 'Readings in the trash',
  'settings.trash.emptyTitle': 'The trash is empty',
  'settings.trash.emptyBody': 'Readings you delete appear here, and can be restored.',
  'settings.trash.deletedAt': 'Deleted {when}',
  'settings.trash.restoreNamed': 'Restore “{title}”',
  'settings.trash.purge': 'Delete forever',
  'settings.trash.purgeNamed': 'Delete forever: “{title}”', // the visible label leads (WCAG 2.5.3)
  'settings.trash.restored': 'Restored “{title}”',

  'settings.purge.title': 'Delete this reading forever?',
  'settings.purge.body':
    'This removes the reading and everything attached to it: its revisions, interpretations, predictions, follow-ups and photos. It cannot be undone.',
  'settings.purge.tombstone':
    'Only a tombstone stays: a note that this reading’s id was deleted, so the mirror knows it is gone.',
  'settings.purge.codeLead': 'To confirm, type the reading’s code:',
  'settings.purge.input': 'Reading code',
  'settings.purge.mismatch': 'This does not match the code above.',
  'settings.purge.confirm': 'Delete forever',
  'settings.purge.notDeleted':
    'This reading is no longer in the trash, so nothing was deleted. It may have been restored elsewhere.',
  'settings.purge.done': '“{title}” was deleted forever. Also removed:',
  'settings.purge.count.revisions': '{count, plural, one {# revision} other {# revisions}}',
  'settings.purge.count.interpretations':
    '{count, plural, one {# interpretation} other {# interpretations}}',
  'settings.purge.count.predictions': '{count, plural, one {# prediction} other {# predictions}}',
  'settings.purge.count.followups': '{count, plural, one {# follow-up} other {# follow-ups}}',
  'settings.purge.count.attachments': '{count, plural, one {# photo} other {# photos}}',

  // The PostgreSQL note of the four purge dialogs (reading, person, case, account). Keys of its own: `erased` says what the purge does to the
  // tables and has to follow the code (the rewrite after the delete and when it does not run: ADR-0157 decisions 5, 6 and 8, apps/server
  // db/purge-rewrite.ts); the lines under `kept` are true whatever the purge does.
  'settings.purge.pg.title': 'This diary is stored in PostgreSQL',
  'settings.purge.pg.erased':
    'Deleting removes {index, select, yes {the rows and their entries in the search index} other {the rows}} in one step, then rewrites the tables that held them. Once the rewrite has finished, and no older database session is still open, the current files of those tables and their indexes hold no copy of the deleted text. The rewrite can be delayed or fail. If another database session is open, the rewrite may have to wait: it is tried again for a few seconds, and at the next deletion on this server. If the server may not rewrite the tables, or cannot (no free disk space, a time limit set on the database), it is tried again only at the next deletion on this server. A restart forgets a rewrite that is still waiting, and only the server’s log says whether one is.',
  'settings.purge.pg.keptLead':
    'Deleting does not reach the following. The person who runs this server decides when they go:',
  'settings.purge.pg.kept.wal':
    'The write-ahead log, which keeps a copy of every change until PostgreSQL removes or overwrites its segments. There is no time limit for that.',
  'settings.purge.pg.kept.copies':
    'Replicas, log archives, base backups and dumps of the database, and the backups (until newer ones replace them) and database exports that Seshatlas has written or is still writing.',
  'settings.purge.pg.kept.logs': 'The database server’s own log and the application’s logs.',
  'settings.purge.pg.kept.medium':
    'The disk itself: a deleted file is not wiped from the storage medium.',
  'settings.purge.pg.kept.stats':
    'The database’s query-planner statistics: a small sample of short values from each column (names, tags, short questions). The next analysis of the table replaces it, but the replaced copy stays in the catalog’s file until that file is rewritten.',

  'settings.context.title': 'Calendar and sky',
  'settings.context.lead':
    'Facts computed for each reading’s time and saved with it: the 农历 date and the moon. Calculations, never interpretations.',
  'settings.context.providers': 'Providers this server runs',
  'settings.context.provider.lunar': '农历 date with 干支, 节气 and 时辰',
  'settings.context.provider.moon': 'Moon phase and how much of it is lit',
  'settings.context.noProviders': 'None: readings are saved without calendar facts.',
  'settings.context.providersHint':
    'Chosen by whoever runs the server (SESHATLAS_PROVIDERS); it cannot be changed here.',
  'settings.context.lateZi': 'Count the late 子 hour (23:00–23:59) as the next day',
  'settings.context.lateZiHint':
    'Schools of 八字 and 紫微斗数 differ. When on, the day 干支 of 23:00–23:59 is the next day’s. Applies to readings saved or recomputed from now on.',
  'settings.privacy.title': 'What redaction keeps',
  'settings.privacy.lead':
    'When an export is pseudonymised, names become pseudonyms and emails and phone numbers are removed. These choices add or take away a little more. The first three are off by default; hiding the names of people who are not part of the reading is on.',
  'settings.privacy.birth': 'Keep full birth dates and times',
  'settings.privacy.birthHint':
    'Off: birth data leaves as year and month only. On: the full date and time go out, which a chart reading may need.',
  'settings.privacy.locations': 'Keep place names',
  'settings.privacy.locationsHint':
    'Off: place names (birth places, reading locations) are removed.',
  'settings.privacy.coarsen': 'Show reading dates as the month only',
  'settings.privacy.coarsenHint':
    'Off: exact dates stay, which predictions with a horizon need. On: dates become year and month.',
  'settings.privacy.unlinked': 'Also hide names of people who are not part of this reading',
  'settings.privacy.unlinkedHint':
    'When you copy or save a pseudonymized or stripped export, the names of people you keep who are not linked to that reading (a name typed into a note, say) are replaced too. Connected apps always get this protection, whatever you choose here.',
  'settings.privacy.unlinkedOff':
    'With this off, the name of someone who is not linked to the reading stays as you typed it in pseudonymized and stripped exports, and goes wherever you paste the text. Connected apps are not affected: they keep getting the protection.',
  'settings.entityRedaction.title': 'New people in exports',
  'settings.entityRedaction.lead':
    'Where a new person or thing starts out in text you copy or save for a model. You can change it for each entry, in its form or on its page. Clients always appear as at least a pseudonym.',
  'settings.entityRedaction.label': 'A new entry appears in exports as',
  'settings.entityRedaction.none': 'Their real name',
  'settings.entityRedaction.pseudonymize': 'A pseudonym',
  'settings.entityRedaction.strip': 'Removed (a role word)',
  'settings.entityRedaction.noneHint':
    'The name and aliases go out as you wrote them. Emails and phone numbers stay unless the export is redacted.',
  'settings.entityRedaction.pseudonymizeHint':
    'The name and aliases become the entry’s pseudonym, for example “Person A”; emails and phone numbers are removed.',
  'settings.entityRedaction.stripHint':
    'The name and aliases become a plain role word such as “[a colleague]”; birth data and places are left out.',

  // Help and learning (ADR-0078)
  'settings.help.title': 'Help and learning',
  'settings.help.lead':
    'Beginner mode adds small (i) buttons that explain terms. They explain a word; they never read your cards.',
  'settings.help.try': 'Try one:',
  'settings.help.tryBundle': 'Bundle',
  'settings.help.tryRedaction': 'Redaction',

  // A page for administrators, opened by a member (MU.3)
  'settings.adminOnly.title': 'Only an administrator can do this',
  'settings.adminOnly.body':
    'This is for the person who runs this server. Your own diary and settings are not affected.',

  // Diagram packs and a person's own glyph sets (CP phase 3, ADR-0134 items 6 and 7, T1): the picker in Settings, the import review and the
  // glyph upload. The pack's own words (name, credits) are shown as it gives them. Names and numbers only (P2); nothing here interprets a chart.
  'diagrams.import.responsible':
    'The importer is responsible for having the right to use and store it.',
  'settings.dp.title': 'Pictures from imported packs',
  'settings.dp.lead':
    'An administrator can import diagram packs. A pack draws the names and numbers of a chart in its own way. Importing a pack turns it on for nobody: tick the pictures to see on the chart page. Nothing here interprets a chart.',
  'settings.dp.empty':
    'No diagram packs are installed. An administrator can import one under Packs.',
  'settings.dp.loading': 'Loading the imported packs.',
  'settings.dp.draws': 'Draws the chart of: {provider}.',
  'settings.dp.visible': 'Imported by an administrator, for every account on this server.',
  'settings.dp.personal': 'Personal use only: the mirror leaves it out',
  'settings.dp.credits': 'Credits of {name}',
  'settings.dp.missing': 'Chosen, but not available',
  'settings.dp.missingNote':
    'Not available: the pack is not installed, is switched off, or this version cannot read it. Untick it to remove it from the choice.',
  'settings.dp.chosenNote':
    'Diagram pack pictures are ticked in Settings, Charts, Pictures from imported packs.',
  'settings.dp.saved': 'The choice of pictures from imported packs is saved.',
  'settings.dp.review.title': 'Diagram pack: review before it is installed',
  'settings.dp.review.pack': '{name} ({ref}). It draws the chart of: {provider}.',
  'settings.dp.review.scope':
    'An import is for the whole server: every account sees this pack in its list. Nobody gets its pictures until they choose them.',
  'settings.dp.review.credits': 'Credits',
  'settings.dp.review.what': 'What',
  'settings.dp.review.licence': 'Licence',
  'settings.dp.review.author': 'Author',
  'settings.dp.review.source': 'Source',
  'settings.dp.review.attribution': 'Attribution',
  'settings.dp.review.use': 'Use',
  'settings.dp.review.notGiven': 'Not given',
  'settings.dp.review.sourceNote': 'Addresses are shown as text and are never followed.',
  'settings.dp.review.personalNote':
    'A credit says personal use only: the backup keeps the pack, and the mirror leaves its files out.',
  'settings.dp.review.warnTitle':
    '{count, plural, one {# note on the words of the pack} other {# notes on the words of the pack}}',
  'settings.dp.review.warnLead':
    'The words of a pack are checked against the rule that a picture holds names and numbers only. A note does not stop the import.',
  'settings.dp.review.warn': '{file}, {pointer}: {category}, the word “{word}”.',
  'settings.dp.review.problemsTitle': 'This pack cannot be installed',
  'settings.dp.review.problemsLead': 'The check found the following, and nothing was installed.',
  'settings.dp.review.ack': 'I have read the credits and I take responsibility.',
  'settings.dp.review.checking': 'Checking the pack.',
  'settings.dp.review.alone':
    'This zip holds a diagram pack that cannot be reviewed here. A diagram pack is imported on its own, so that its credits can be read and acknowledged: choose a zip with only that pack in it.',
  'settings.dp.review.after':
    'Nothing is turned on by the import. Each person chooses pictures in Settings, under Charts.',
  'settings.dp.what.art': 'Art',
  'settings.dp.what.layout': 'Layout',
  'settings.dp.what.text': 'Text',
  'settings.dp.use.shared': 'Shared',
  'settings.dp.use.personal': 'Personal use only',
  'settings.dp.p2.second-person': 'second person',
  'settings.dp.p2.predictive': 'a forecast',
  'settings.dp.p2.value': 'a value judgement',
  'settings.glyphUp.title': 'Add a set of your own pictures',
  'settings.glyphUp.lead':
    'A set is a flat zip: a set.yaml and the twenty pictures it lists. The pictures are shown on this page only and are never put into a saved file. A set is on the server for every account.',
  'settings.glyphUp.file': 'Set file (.zip)',
  'settings.glyphUp.review': 'Review the set',
  'settings.glyphUp.id': 'Id',
  'settings.glyphUp.name': 'Name',
  'settings.glyphUp.licence': 'Licence',
  'settings.glyphUp.attribution': 'Attribution',
  'settings.glyphUp.source': 'Source',
  'settings.glyphUp.size': 'Size',
  'settings.glyphUp.sizeValue': '{files, plural, one {# file} other {# files}}, {bytes} bytes',
  'settings.glyphUp.findings': 'This set cannot be installed',
  'settings.glyphUp.findingsLead': 'The check found the following, and nothing was installed.',
  'settings.glyphUp.install': 'Install the set',
  'settings.glyphUp.installed': 'The set {name} is installed.',
  'settings.glyphUp.replaced': 'The set {name} is replaced.',
  'settings.glyphUp.exists':
    'A set with the id {id} is installed already. Replace it with this one?',
  'settings.glyphUp.replace': 'Replace the set',
  'settings.glyphUp.keep': 'Keep the installed set',
  'settings.glyphUp.own': 'Sets installed on this server',
  'settings.glyphUp.none': 'No set is installed.',
  'settings.glyphUp.delete': 'Delete',
  'settings.glyphUp.deleteLabel': 'Delete the set {name}',
  'settings.glyphUp.deleteConfirm':
    'Delete the set {name}? Its pictures stop showing on this page. Whoever chose it sees no pictures until another set is chosen.',
  'settings.glyphUp.deleteYes': 'Delete the set',
  'settings.glyphUp.deleteNo': 'Keep the set',
  'settings.glyphUp.deleted': 'The set {name} is deleted.',
} satisfies Record<string, string>;
