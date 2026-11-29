// English messages for the LLM loop (export, paste-back, write, compare, predictions, open loops).
// Keys are 'llm.<name>'; values are ICU (format.ts). `llm.badge` and `llm.badgeNamed` live in common.ts.
export default {
  'llm.backToReading': 'Back to the reading',
  'llm.actions.label': 'Interpretations',
  'llm.actions.export': 'Export for a model',
  'llm.actions.paste': 'Paste a reply',
  'llm.actions.write': 'Write your own',
  'llm.actions.compare': 'Compare',

  // Shared labels
  'llm.status':
    '{status, select, accepted {Accepted} pending {Waiting for you} rejected {Rejected} other {{status}}}',
  'llm.staleRevision': 'Interpreted against revision {n}',
  'llm.invented':
    '{count, plural, one {This reply names a card that is not in your draw: {cards}.} other {This reply names # cards that are not in your draw: {cards}.}}',
  'llm.predictionStatus':
    '{status, select, open {Waiting} confirmed {Happened} partly {Partly happened} missed {Did not happen} unclear {Unclear} withdrawn {Withdrawn} other {{status}}}',
  'llm.outcome':
    '{outcome, select, happened {It happened} partly {Partly} did_not {It did not happen} unclear {Unclear} other {{outcome}}}',
  'llm.checkIn': 'Check in {date}',
  'llm.checkInNone': 'No check-in',
  'llm.horizon.open': 'No time frame',
  'llm.horizon.range': '{from} – {to}',
  'llm.horizon.by': 'by {date}',
  'llm.horizon.from': 'from {date}',
  'llm.horizon.relative': '“{phrase}”',
  'llm.language.und': 'Not sure',
  'llm.rating.label': 'Your rating',
  'llm.rating.set': '{n} of 5',
  'llm.rating.value': 'Rated {n} of 5',
  'llm.rating.clear': 'Clear',
  'llm.flag':
    '{flag, select, sensitive_topic {Sensitive topic} needs_professional_referral {Suggests professional help} insufficient_context {Says it needs more context} other {{flag}}}',

  // Markdown
  'llm.md.taskDone': 'Done',
  'llm.md.taskOpen': 'Not done',
  'llm.md.imageNoAlt': 'Image',
  'llm.md.imageLink': 'image link',

  // Trailer
  'llm.trailer.summary': 'Summary',
  'llm.trailer.themes': 'Themes',
  'llm.trailer.predictions':
    '{count, plural, =0 {Predictions} one {One prediction} other {# predictions}}',
  'llm.trailer.noPredictions': 'No time-bound predictions.',
  'llm.trailer.questions': 'Questions it asks you',
  'llm.trailer.flags': 'Flags',
  'llm.trailer.none':
    'There is no structured part at the end. That is fine: the reply is saved as written, and you can add predictions by hand later.',
  'llm.trailer.broken':
    'The structured part at the end could not be read. The reply is still saved exactly as pasted; no predictions are taken from it.',
  'llm.trailer.details': 'What could not be read',
  'llm.trailer.errorSaved':
    'The structured part at the end of this reply could not be read, so no predictions were taken from it. The text is kept as it was pasted.',

  // Interpretation list
  'llm.interpretations.empty': 'No interpretations yet',
  'llm.interpretations.emptyBody':
    'Export this reading for a model and paste its reply back, or write your own reading.',
  'llm.interpretation.readAll': 'Read all',
  'llm.interpretation.deleted': 'Interpretation moved to the trash.',
  'llm.interpretation.restored': 'Interpretation restored.',

  // Predictions and follow-ups
  'llm.predictions.empty': 'No predictions yet',
  'llm.predictions.emptyBody':
    'Predictions come from the interpretations you save. You can also add one by hand under an interpretation.',
  'llm.predictions.from': 'Predictions · {author}',
  'llm.predictions.none': 'No predictions in this interpretation.',
  'llm.prediction.withdraw': 'Withdraw',
  'llm.prediction.withdrawn': 'Prediction withdrawn.',
  'llm.addPrediction.open': 'Add a prediction',
  'llm.addPrediction.title': 'Add a prediction',
  'llm.addPrediction.intro':
    'Write down something you want to check later. You decide afterwards whether it happened.',
  'llm.addPrediction.text': 'What to check',
  'llm.addPrediction.textRequired': 'Write what you want to check.',
  'llm.addPrediction.when': 'When',
  'llm.addPrediction.kindOpen': 'No time frame',
  'llm.addPrediction.kindRelative': 'In words',
  'llm.addPrediction.kindAbsolute': 'Dates',
  'llm.addPrediction.phrase': 'Time frame',
  'llm.addPrediction.phraseHint': 'For example “2–3 weeks” or “by the end of the month”.',
  'llm.addPrediction.phraseRequired': 'Write the time frame.',
  'llm.addPrediction.from': 'From',
  'llm.addPrediction.to': 'Until',
  'llm.addPrediction.dateRequired': 'Choose at least one date.',
  'llm.addPrediction.rangeInvalid': 'The end comes before the start.',
  'llm.addPrediction.saved': 'Prediction added.',
  'llm.followup.record': 'Record what happened',
  'llm.followup.title': 'What happened?',
  'llm.followup.intro': 'In your own words. Only you can judge how this turned out.',
  'llm.followup.outcome': 'Outcome',
  'llm.followup.outcomeRequired': 'Choose what happened.',
  'llm.followup.text': 'What happened',
  'llm.followup.rating': 'How useful was the reading, looking back?',
  'llm.followup.saved': 'Recorded.',
  'llm.followup.general': 'About the whole reading',
  'llm.followup.delete': 'Delete this note',
  'llm.followup.deleted': 'Follow-up moved to the trash.',
  'llm.followup.restored': 'Follow-up restored.',

  // Export
  'llm.export.title': 'Export for a model',
  'llm.export.lead':
    'Nothing leaves Seshatlas until you copy or download it, and each copy or download is recorded.',
  'llm.export.options': 'What to include',
  'llm.export.variant': 'Kind of bundle',
  'llm.variant':
    '{variant, select, full {Full} minimal {Minimal} continue {Follow-up} history {History} other {{variant}}}',
  'llm.variantHint':
    '{variant, select, full {Everything below, within the token budget.} minimal {The question and the reading itself (cards and positions, or cast lines); no meanings or history.} continue {A short recap, an earlier interpretation and a new question.} history {Only related past readings.} other {}}',
  'llm.export.question': 'Your follow-up question',
  'llm.export.questionHint': 'The model gets a recap of this reading and this question.',
  'llm.export.questionRequired': 'A follow-up needs a question.',
  'llm.export.recap': 'Interpretation to recap',
  'llm.export.recapNone': 'There is no saved interpretation to recap yet.',
  'llm.export.template': 'Prompt template',
  'llm.export.templatesFailed': 'The prompt templates could not be loaded',
  'llm.export.sections': 'Sections',
  'llm.toggle':
    '{toggle, select, deck_meanings {Card meanings} spread_meanings {Position meanings} orientation_hints {Orientation hints} querent {About the querent} entities {People and things mentioned} astro {Planets} charts {Charts} other {{toggle}}}',
  'llm.export.history': 'Related readings',
  'llm.export.historyHint': 'How many earlier readings to include, 0 to 20.',
  'llm.export.historyInvalid': 'Use a whole number from 0 to 20.',
  'llm.export.redaction': 'Redaction',
  'llm.export.redactionHint':
    'The least that is applied. A stricter setting from your defaults or a person’s consent always wins.',
  'llm.redaction':
    '{profile, select, none {None} pseudonymize {Pseudonyms for people} strip {Remove people} other {{profile}}}',
  'llm.export.maxTokens': 'Token budget',
  'llm.export.maxTokensInvalid': 'Use a whole number from 500 to 60,000.',
  'llm.export.preview': 'Preview',
  'llm.export.private':
    'This preview stays on this device. Nothing is recorded until you copy or download.',
  'llm.export.updating': 'Updating the preview…',
  'llm.export.needsQuestion': 'Write the follow-up question to see the preview.',
  'llm.export.fixOptions': 'Check the options to see the preview.',
  'llm.export.previewFailed': 'The preview could not be made',
  'llm.export.tokens': 'About {estimate} tokens (budget {budget})',
  'llm.export.overBudget': 'Over budget',
  'llm.export.effectiveRedaction': 'Redaction used: {profile}',
  'llm.export.stricter': '(stricter than you chose)',
  'llm.export.reason.choice': 'As you chose.',
  'llm.export.reason.destination': 'Raised to your Settings default for this destination.',
  'llm.export.reason.client':
    'Raised because {name} is a client: a client is always at least pseudonymised, or as their consent asks.',
  'llm.export.reason.entity':
    'Raised because of what you recorded for {name}: their consent, or how you chose to show them in exports.',
  'llm.export.redactionUsed': 'Redaction: {profile}',
  'llm.export.historyConsent':
    'Readings that name someone who has not agreed to export are left out of related readings.',
  'llm.export.who': 'People and things in this bundle',
  'llm.export.whoNone': 'This reading names no one from your diary.',
  'llm.export.role':
    '{role, select, querent {the querent} reader {did the reading} other {mentioned}}',
  'llm.export.appearsAs': 'appears as “{pseudonym}”',
  'llm.export.appearsStripped': 'replaced by a role word',
  'llm.consent':
    '{status, select, granted {Consented to export} refused {Said no to export} missing {Client: no consent yet} other {Not a client}}',
  'llm.export.refusedTitle': 'Nothing was exported',
  'llm.export.refusedBody':
    'This bundle names someone whose consent does not allow export to a model. No text was copied or saved, and no export was recorded.',
  'llm.export.refusedWhy':
    '{status, select, refused {said no to LLM export.} other {is a client and has not agreed to LLM export.}}',
  'llm.export.refusedLink': 'Record {name}’s consent',
  'llm.export.refusedNoOverride':
    'Consent is the person’s own statement, recorded on their page; there is no way to export anyway from here.',
  'llm.export.trimmed': 'Shortened to fit the budget: {list}.',
  'llm.export.copy': 'Copy',
  'llm.export.copyJson': 'Copy with JSON',
  'llm.export.downloadMd': 'Download .md',
  'llm.export.downloadJson': 'Download .json',
  'llm.export.copied': 'Copied. The export is recorded.',
  'llm.export.downloaded': 'Downloaded. The export is recorded.',
  'llm.export.fallbackLabel': 'The exported text',
  'llm.export.fallbackHint':
    'Copying to the clipboard did not work here. The export is recorded; select this text and copy it yourself.',
  'llm.export.historyTitle': 'Exports of this reading',
  'llm.export.historyEmpty': 'Nothing from this reading has been exported yet.',
  'llm.destination':
    '{destination, select, clipboard {Copied} file {Downloaded} other {{destination}}}',
  'llm.destination.mcp': 'Sent to {client}',
  'llm.destination.mcpTool': 'Sent to {client} by a tool call',
  'llm.appGone': 'a deleted app',
  'llm.via': 'via {app}',
  'llm.pending.indicator': '{count, plural, one {# pending} other {# pending}}',
  'llm.pending.indicatorLabel':
    '{count, plural, one {# interpretation for this reading is waiting for you} other {# interpretations for this reading are waiting for you}}',

  // Paste
  'llm.paste.title': 'Paste a reply',
  'llm.paste.lead':
    'Paste the model’s whole answer, including the structured part at the end. It is saved as written and labelled with the model’s name.',
  'llm.paste.formTitle': 'The reply',
  'llm.paste.text': 'The full reply',
  'llm.paste.textHint': 'Paste everything, including the JSON block at the end if there is one.',
  'llm.paste.textRequired': 'Paste the reply first.',
  'llm.paste.textTooLong': 'This is longer than 200,000 characters.',
  'llm.paste.provider': 'Provider',
  'llm.paste.providerHint': 'For example anthropic, openai, google or local.',
  'llm.paste.providerRequired': 'Name the provider.',
  'llm.paste.providerInvalid': 'Use lowercase letters, digits, dots, dashes or underscores.',
  'llm.paste.model': 'Model',
  'llm.paste.modelHint': 'The model’s id as the provider writes it.',
  'llm.paste.modelRequired': 'Name the model.',
  'llm.paste.modelInvalid': 'Use letters, digits and . _ : / @ + - only.',
  'llm.paste.name': 'Display name',
  'llm.paste.nameHint': 'Shown instead of the model id.',
  'llm.paste.language': 'Language',
  'llm.paste.languageAuto': 'Detect automatically',
  'llm.paste.languageAutoFound': 'Detect automatically (looks like {language})',
  'llm.paste.export': 'Answers the export',
  'llm.paste.exportHint':
    'Links the reply to the bundle you sent, so its settings are kept with it.',
  'llm.paste.exportOption': '{when} · {variant}',
  'llm.paste.exportNone': 'None of them',
  'llm.paste.exportsFailed': 'The exports could not be loaded',
  'llm.paste.save': 'Save the reply',
  'llm.paste.willBeLabelled': 'It will be shown as “{label}”.',
  'llm.paste.saved':
    '{count, plural, =0 {Reply saved.} one {Reply saved, with one prediction to check in on.} other {Reply saved, with # predictions to check in on.}}',
  'llm.paste.found': 'What the reply contains',
  'llm.paste.foundLead': 'Read on this device only; nothing is sent until you save.',
  'llm.paste.nothingYet': 'Paste the reply to see its summary and predictions here.',

  // Write
  'llm.write.title': 'Write your own interpretation',
  'llm.write.editTitle': 'Edit your interpretation',
  'llm.write.lead': 'Your own interpretation of this reading. It is saved as written by you.',
  'llm.write.tabs': 'Write or preview',
  'llm.write.tabWrite': 'Write',
  'llm.write.tabPreview': 'Preview',
  'llm.write.text': 'Your interpretation',
  'llm.write.hint': 'Markdown works: **bold**, _italics_, lists and headings.',
  'llm.write.required': 'Write something first.',
  'llm.write.previewEmpty': 'Nothing to preview yet.',
  'llm.write.saved': 'Interpretation saved.',
  'llm.write.notEditable': 'This interpretation cannot be edited here',
  'llm.write.notEditableBody':
    'Only interpretations you wrote yourself can be edited. Replies from a model stay as they were pasted.',

  // Compare
  'llm.compare.title': 'Compare interpretations',
  'llm.compare.lead':
    'Side by side, with their predictions marked. Your rating is your own judgement.',
  'llm.compare.choose': 'Choose two or three (up to {max})',
  'llm.compare.chooseMore': 'Choose at least two to compare.',
  'llm.compare.columns': 'Interpretations side by side',
  'llm.compare.empty': 'Nothing to compare yet',
  'llm.compare.emptyBody': 'Comparing needs at least two interpretations of this reading.',

  // Open loops
  'llm.loops.lead': 'Predictions waiting for you to say what happened, the overdue ones first.',
  'llm.loops.overdue': 'Overdue · {count}',
  'llm.loops.soon': 'Coming up · {count}',
  'llm.loops.due': 'Due {when}',
  'llm.loops.empty': 'Nothing is waiting.',
  'llm.loops.emptyBody':
    'When an interpretation you saved makes a time-bound prediction, its check-in date shows up here.',
  'llm.loops.feedTitle': 'In your calendar',
  'llm.loops.feedUrl': 'Calendar feed address',
  'llm.loops.feedHow':
    'Subscribe to this address in your calendar app to see check-ins there. Keep it private: anyone with it can see them.',
  'llm.loops.feedOff':
    'Turn on the calendar feed in Settings to see check-ins in your calendar app.',
  'llm.loops.feedSettings': 'Open Settings',
  'llm.loops.copyByHand': 'Select the address and copy it.',
  // ---- Prompt composer (SPEC §10.3, ADR-0041) ----
  'composer.title': 'Compose the prompt',
  'composer.lead':
    'Choose and order the blocks that make up the instructions. The preview shows exactly what Copy copies.',
  'composer.pool': 'Blocks',
  'composer.poolHint': 'From your installed prompt packs and your own pack. Add the ones you want.',
  'composer.search': 'Search blocks',
  'composer.searchNone': 'No block matches your search.',
  'composer.poolEmpty': 'No prompt blocks are installed.',
  'composer.category':
    '{category, select, persona {Persona} method {Method} context {Context} question {Question} output {Output format} guardrail {Guardrails} other {{category}}}',
  'composer.builtin': 'Built in',
  'composer.mine': 'Mine',
  'composer.forMethods': 'For {methods}',
  'composer.add': 'Add',
  'composer.addLabel': 'Add “{title}” to the template',
  'composer.added': 'Added',
  'composer.addedAnnounce': '“{title}” added at position {position}.',
  'composer.showText': 'Show text',
  'composer.newBlock': 'New block',
  'composer.editBlock': 'Edit',
  'composer.editBlockLabel': 'Edit “{title}”',
  'composer.duplicateBlock': 'Duplicate',
  'composer.duplicateBlockLabel': 'Duplicate “{title}” to edit a copy',
  'composer.deleteBlock': 'Delete',
  'composer.deleteBlockLabel': 'Delete “{title}”',
  'composer.blockDeleted': 'Block deleted. It is gone from your templates until you undo.',
  'composer.blockRestored': 'Block restored',
  'composer.template': 'Template',
  'composer.startFrom': 'Start from',
  'composer.versionOf': 'Version {version}',
  'composer.unsaved': 'Unsaved changes',
  'composer.upToDate': 'Saved',
  'composer.order': 'Order of blocks',
  'composer.orderCategory': 'By category',
  'composer.orderManual': 'Manual',
  'composer.orderCategoryHint':
    'Blocks are placed by category: persona, method, context, question, output, guardrails. A block moves among its own category.',
  'composer.orderManualHint': 'Blocks appear in exactly this order.',
  'composer.list': 'Blocks in this template',
  'composer.listEmpty': 'No blocks yet. Add some from the list of blocks.',
  'composer.listHint': 'Drag a block by its handle, or use the buttons to move or remove it.',
  'composer.moveUp': 'Move “{title}” up',
  'composer.moveDown': 'Move “{title}” down',
  'composer.remove': 'Remove “{title}” from the template',
  'composer.dragHandle': 'Drag “{title}” to a new place',
  'composer.moved': '“{title}” is now number {position} of {total}.',
  'composer.removed': '“{title}” removed from the template.',
  'composer.blockMissing': 'Not installed: {id}',
  'composer.notForMethod': 'Skipped: only for {methods}',
  'composer.switchedBy': 'Shown while “{toggle}” is on',
  'composer.variables': 'Variables',
  'composer.variablesHint':
    'Placeholders such as {example} are filled from the reading when the bundle is made. They follow the same redaction as the rest of the bundle.',
  'composer.variablesNone': 'The blocks in use have no placeholders.',
  'composer.unknownCount':
    '{count, plural, =0 {No unknown variables} one {# unknown variable} other {# unknown variables}}',
  'composer.varFilled': 'Filled',
  'composer.varUnknown': 'Unknown',
  'composer.varValue': 'Value for {name}',
  'composer.varValueHint': 'Used wherever the blocks use it. Saved with the template.',
  'composer.varBirth': '(needs the querent’s birth data)',
  'composer.varReason':
    'Left out: {reason, select, birth_missing {no birth data is recorded for the querent.} birth_time_unknown {the querent’s birth time is not known.} gender_missing {the querent’s gender is not recorded.} gender_unsupported {the chart settings do not say which chart to use for the querent’s gender.} longitude_missing {true solar time needs the longitude of the birth place.} date_out_of_range {the date cannot be charted.} orb_invalid {an aspect orb in the chart settings is out of range.} latitude_missing {the latitude of the birth place is not known.} school_unknown {the school in the chart settings is not in the chart-data pack in use.} option_invalid {a chart option in the settings is not valid.} ephemeris_unavailable {the chart settings need the Swiss Ephemeris, which is not running.} chart_data_invalid {the chart-data pack in use is not valid.} no_querent_entity {the reading has no person or thing as querent.} block_off {this block is switched off in Settings, Charts, Western chart.} block_off_vedic {this block is switched off in Settings, Charts, Vedic.} redaction_profile {the redaction profile hides birth data.} other {the chart is not available.}}',
  'composer.varDesc.ziwei.natal':
    'The 紫微斗数 natal chart: 命主, 身主, 五行局 and the twelve palaces as a table.',
  'composer.varDesc.ziwei.decadal': 'The 大限 (decadal period) read at the reading’s date.',
  'composer.varDesc.ziwei.yearly': 'The 流年 (yearly period) with the 小限.',
  'composer.varDesc.ziwei.monthly': 'The 流月 (monthly period).',
  'composer.varDesc.ziwei.daily': 'The 流日 (daily period) with the 流时.',
  'composer.varDesc.ziwei.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.bazi.pillars': 'The 八字 four pillars with ten gods and hidden stems.',
  'composer.varDesc.bazi.dayMaster': 'The 日主 (day master) and its element.',
  'composer.varDesc.bazi.elements': 'The count of the five elements.',
  'composer.varDesc.bazi.luck': 'The 大运 luck cycles and where they start.',
  'composer.varDesc.bazi.yearly': 'The 流年 of the reading’s year.',
  'composer.varDesc.bazi.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.western.natal':
    'The western natal planets, houses and angles (houses when the birth place is known), their aspects and the options used.',
  'composer.varDesc.western.transits':
    'The planets at the reading’s time and their aspects to the natal chart.',
  'composer.varDesc.western.lots':
    'The Arabic lots of the natal chart: each lot’s formula, sign, degrees and house, with the lot set and the day or night rule used.',
  'composer.varDesc.western.patterns':
    'The aspect patterns found among the natal bodies, with their bodies and aspects, and the patterns not searched for.',
  'composer.varDesc.western.parallels':
    'The declination of each natal planet, those out of bounds, and the pairs in parallel or contraparallel.',
  'composer.varDesc.western.fixed_stars':
    'The fixed stars in conjunction with a natal body: each star’s position and magnitude, the body and the orb, with the star set and the orbs used.',
  'composer.varDesc.western.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.mesoamerican.long_count':
    'The Long Count of the birth date and the correlation used.',
  'composer.varDesc.mesoamerican.tzolkin':
    "The Tzolk'in day: a number from 1 to 13 and a day sign.",
  'composer.varDesc.mesoamerican.haab': 'The Haab day and period.',
  'composer.varDesc.mesoamerican.calendar_round': "The Tzolk'in day and the Haab day together.",
  'composer.varDesc.mesoamerican.thirteen_day_group':
    'The number of the thirteen-day group, the day sign it begins on and the day within it.',
  'composer.varDesc.mesoamerican.lord_of_night':
    'The designation, G1 to G9, of the Lord of the Night.',
  'composer.varDesc.mesoamerican.year_bearer': "The Tzolk'in day of the year bearer.",
  'composer.varDesc.mesoamerican.aztec': 'The Aztec day, its group and the alignment used.',
  'composer.varDesc.mesoamerican.dreamspell':
    'The Dreamspell count (modern, 1990, not the traditional count) of the birth date: the kin, its seal and tone, and the four related kins.',
  'composer.varDesc.mesoamerican.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.hebrew.date':
    'The Hebrew date of the birth date (year, month, day, whether the year is a leap year) and where the day begins.',
  'composer.varDesc.hebrew.omer':
    'The day of the Omer count, 1 to 49, with the pairing of that day, or that the date is outside the count.',
  'composer.varDesc.hebrew.angel':
    'One of the 72 names for the birth by the dating chosen in the chart settings, or the reason there is none.',
  'composer.varDesc.hebrew.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.human_design.design_instant':
    'The design moment (UTC): the instant at which the Sun stood 88 degrees of longitude behind its birth longitude.',
  'composer.varDesc.human_design.birth':
    'The 13 bodies at birth, one cell each: gate.line.colour.tone.base.',
  'composer.varDesc.human_design.design':
    'The 13 bodies at the design moment, one cell each: gate.line.colour.tone.base.',
  'composer.varDesc.human_design.centres': 'The ids of the defined centres.',
  'composer.varDesc.human_design.channels':
    'The defined channels, each as the two gate numbers it joins.',
  'composer.varDesc.human_design.type_id': 'The id of the type.',
  'composer.varDesc.human_design.authority_id': 'The id of the authority.',
  'composer.varDesc.human_design.profile':
    'The line of the Sun at birth and the line of the Sun at the design moment, written n/m.',
  'composer.varDesc.human_design.definition_id': 'The number of areas, and its id.',
  'composer.varDesc.human_design.cross':
    'The id of the angle and four gate numbers: the Sun and the Earth at birth, then at the design moment.',
  'composer.varDesc.human_design.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.vedic.grahas':
    'The nine grahas in the sidereal zodiac: longitude, rashi, degrees, nakshatra, pada, lord, whether retrograde, house and dignity name.',
  'composer.varDesc.vedic.lagna':
    'The Ascendant in the sidereal zodiac, or the reason it is not shown.',
  'composer.varDesc.vedic.houses':
    'The twelve houses with their longitudes and rashi, or the reason they are not shown.',
  'composer.varDesc.vedic.dasha':
    'The dasha: the system, the year length, the balance at birth, the periods of levels 1 and 2 and the periods running at the read-as-of date.',
  'composer.varDesc.vedic.panchang':
    'The panchang of the moment of birth: tithi, paksha, nakshatra, pada, yoga, karana and weekday, then sunrise, sunset, hora, choghadiya and the parts of the day.',
  'composer.varDesc.vedic.vargas':
    'The divisional charts: the rashi of each graha and the Ascendant in each division of the set, with the set and the rules used.',
  'composer.varDesc.vedic.ashtakavarga':
    'The points in each rashi for each graha and the Ascendant, and the seven added, with the table used.',
  'composer.varDesc.vedic.rule_held':
    'The placements that a rule of the pack asks about and that hold, counted by whole signs, with the rules searched, the pack and the source.',
  'composer.varDesc.vedic.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.feng_shui.kua':
    'The Kua number of the birth year and the gender, its trigram and group, and the eight mansions by compass point, or the reason it is not shown.',
  'composer.varDesc.feng_shui.flying_stars':
    'The facing as measured, the sitting and facing mountains, the period, and the base, mountain and water stars of the nine palaces, or the reason they are not shown.',
  'composer.varDesc.feng_shui.annual':
    'The annual stars for the year or date typed in Settings: the nine palaces, star 5, the Tai Sui and the Three Killings, and the month for a date; or the reason it is not shown.',
  'composer.varDesc.feng_shui.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.numerology.life_path':
    'The life path number with its compound, from the date of birth; or the reason it is not shown.',
  'composer.varDesc.numerology.birthday':
    'The birthday number with its compound, from the date of birth; or the reason it is not shown.',
  'composer.varDesc.numerology.expression':
    'The expression number with its compound, from the spelling typed on the entry; or the reason it is not shown.',
  'composer.varDesc.numerology.soul_urge':
    'The soul urge number with its compound, from the spelling typed on the entry; or the reason it is not shown.',
  'composer.varDesc.numerology.personality':
    'The personality number with its compound, from the spelling typed on the entry; or the reason it is not shown.',
  'composer.varDesc.numerology.maturity':
    'The maturity number with its compound, from the life path and the expression; or the reason it is not shown.',
  'composer.varDesc.numerology.karmic_debt':
    'The karmic debt numbers found among the life path, the birthday and the expression, or none; or the reason it is not shown.',
  'composer.varDesc.numerology.karmic_lessons':
    'The karmic lesson numbers, from the spelling typed on the entry; or the reason they are not shown.',
  'composer.varDesc.numerology.pinnacles':
    'The four pinnacle numbers with their compounds and the ages each runs from and to, from the date of birth; or the reason they are not shown.',
  'composer.varDesc.numerology.challenges':
    'The four challenge numbers, from the date of birth; or the reason they are not shown.',
  'composer.varDesc.numerology.bridges':
    'The bridge numbers between pairs of the other numbers; or the reason they are not shown.',
  'composer.varDesc.numerology.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.gematria.values':
    'The value of the spelling in Hebrew letters typed on the entry, in each cipher of the school; or the reason it is not shown.',
  'composer.varDesc.gematria.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.varDesc.kp.planets':
    'The nine bodies in the sidereal zodiac: longitude, sign, degree, nakshatra and the sign, star, sub and sub-sub lords of each.',
  'composer.varDesc.kp.cusps':
    'The twelve house cusps with the same columns, or the reason they are not shown.',
  'composer.varDesc.kp.footer':
    'The line that says the chart is a calculation, not an interpretation.',
  'composer.tokens': 'Prompt size now: about {estimate} tokens, budget {budget}.',
  'composer.saveAs': 'Save as template',
  'composer.saveVersion': 'Save as new version',
  'composer.saveVersionHint':
    'Adds version {next} of this template. Earlier versions stay, and exports keep naming the version they used.',
  'composer.saveBuiltinHint':
    'Built-in templates never change: save a copy of your own to keep edits.',
  'composer.reset': 'Discard changes',
  'composer.deleteTemplate': 'Delete template',
  'composer.templateDeleted': 'Template deleted',
  'composer.templateRestored': 'Template restored',
  'composer.saveTitle': 'Save as template',
  'composer.saveBody':
    'Saved to your own prompt pack. The built-in templates are never changed, and your pack is part of the mirror export.',
  'composer.nameLabel': 'Name',
  'composer.descriptionLabel': 'Description',
  'composer.nameRequired': 'Give the template a name.',
  'composer.save': 'Save',
  'composer.cancel': 'Cancel',
  'composer.savedTemplate': 'Saved as your template, version {version}',
  'composer.savedVersion': 'Saved as version {version}',
  'composer.saveFailed': 'Could not save. Try again.',
  'composer.blockTitle':
    '{mode, select, edit {Edit block} duplicate {Duplicate block} other {New block}}',
  'composer.blockBody':
    'Saved to your own prompt pack, in {language}. You can use placeholders such as {example}.',
  'composer.blockCategory': 'Category',
  'composer.blockName': 'Title',
  'composer.blockText': 'Text',
  'composer.blockTextRequired': 'Write the text of the block.',
  'composer.blockNameRequired': 'Give the block a title.',
  'composer.blockSaved': 'Block saved',
  'composer.copyOf': '{title} (copy)',
} satisfies Record<string, string>;
