// MRE (Reverse engineer) run panel area (brief U3, docs/handoffs/mre-contracts.md sections 9 and 11.2).
// Mechanics only (P2): where a search runs, what it costs, how far it has got, why it ended, and what cannot run here. No line says
// what a result means. Second person and predictive words are banned in every rectify area (contracts 15, item 10).
export default {
  'rectify.run.region': 'Search',
  'rectify.run.where.browser-worker': 'in this browser',
  'rectify.run.where.server': 'on the server',
  'rectify.run.time.seconds': '{n, plural, one {# second} other {# seconds}}',
  'rectify.run.time.minutes': '{n, plural, one {# minute} other {# minutes}}',
  'rectify.run.time.hours': '{n, plural, one {# hour} other {# hours}}',

  // Before a search: the warning at the `run` level, the stronger confirmation at the `confirm` level, the sentence at `auto`.
  'rectify.run.auto': 'This search is short, so it runs by itself after each change.',
  'rectify.run.run': 'Run the search',
  'rectify.run.retry': 'Try again',
  'rectify.run.warn.title': 'Before this search starts',
  'rectify.run.warn.where.browser-worker': 'It runs in this browser, on this device.',
  'rectify.run.warn.where.server': 'It runs on the server.',
  'rectify.run.warn.battery':
    'On a phone or a laptop on battery the device may run warm and the charge may drop faster.',
  'rectify.run.warn.cancel':
    'Stopping it loses nothing: the answers stay saved, and so does any earlier result.',
  'rectify.run.confirm.title': 'This search is large',
  'rectify.run.confirm.narrow': 'Narrowing the search first makes it faster:',
  'rectify.run.confirm.toSetup': 'Shorten the date range or try fewer combinations (Set-up)',
  'rectify.run.confirm.toQuestions': 'Answer a question that bounds the dates (Questions)',
  'rectify.run.confirm.go': 'Run it anyway',
  'rectify.run.confirm.server': 'Run it on the server instead',

  // While it runs.
  'rectify.run.progress.title': 'Searching {where}',
  'rectify.run.progress.label': 'Progress of the search',
  'rectify.run.progress.count': '{done} of {total}',
  'rectify.run.progress.left': 'About {time} left in this step.',
  'rectify.run.progress.leftNone': 'Working out the time left…',
  'rectify.run.progress.safe': 'Cancelling loses nothing.',
  'rectify.run.cancel': 'Cancel the search',
  'rectify.run.preparing': 'Preparing the search…',
  'rectify.run.phase.prepare': 'Preparing',
  'rectify.run.phase.tz': 'Civil-time data',
  'rectify.run.phase.pillars': 'Pillars',
  'rectify.run.phase.sun': 'Sunrise and sunset',
  'rectify.run.phase.angles': 'Ascendant and Midheaven angles',
  'rectify.run.phase.intersect': 'Combining the answers',
  'rectify.run.phase.charts': '紫微 charts',
  'rectify.run.phase.soft': 'Soft techniques',
  'rectify.run.phase.rank': 'Ranking the windows',
  'rectify.run.phase.questions': 'Choosing the next questions',
  'rectify.run.live.running': 'Search started.',
  'rectify.run.live.done': 'Search finished.',
  'rectify.run.live.stopped': 'Search stopped.',

  // After it.
  'rectify.run.done': 'The result is up to date ({where}).',
  'rectify.run.earlier':
    'The result shown is from earlier answers or settings. It stays until the new search finishes.',
  'rectify.run.stale.engine':
    'The saved result was made by an older version of the engine. A new search replaces it.',
  'rectify.run.stale.pack':
    'The saved result was made with an older version of the question pack. A new search replaces it.',

  // Nothing can run.
  'rectify.run.blocked.unsaved':
    'Some edits are not saved yet, so nothing is searched. They are still on this page.',
  'rectify.run.blocked.no_pack':
    'The question pack could not be loaded, so nothing can be searched.',
  'rectify.run.blocked.no_runner':
    'Nothing here can run this search: the browser cannot, and the server is switched off or not reachable.',
  'rectify.run.blocked.range_out_of_span':
    'The date range reaches outside {from} to {to}, the span the calculations are measured over. Change it on Set-up.',
  'rectify.run.blocked.too_many_variants':
    'Too many combinations of clock rule, convention, place and gender. Reduce them on Set-up.',
  'rectify.run.blocked.prepare_failed': 'The search could not be prepared.',
  'rectify.run.setup': 'Open Set-up',

  // A search that ended without a result. The answers are never touched.
  'rectify.run.fail.title': 'The search did not finish',
  'rectify.run.fail.kept': 'The answers are saved and can still be changed.',
  'rectify.run.fail.WORKER_LOST':
    'The browser stopped answering for too long while the search ran, so the search was stopped.',
  'rectify.run.fail.TIME_BUDGET':
    'The search passed the time limit the server allows and was stopped.',
  'rectify.run.fail.MEMORY':
    'The search needed more memory than that runner is given and was stopped.',
  'rectify.run.fail.UNAVAILABLE':
    'A calculation this search needs is not available on that runner.',
  'rectify.run.fail.INPUT_INVALID':
    'The search input was refused. The date range or the number of combinations may be outside what is allowed.',
  'rectify.run.fail.INTERNAL': 'The search failed for a reason the app could not name.',
  'rectify.run.fail.COMPUTE_TOO_LARGE':
    'The server refused the search as too large for it. Narrow it, or run it in this browser.',
  'rectify.run.fail.COMPUTE_BUSY':
    'The server is busy with another search. Try again in a moment, or run it in this browser.',
  'rectify.run.fail.busyConcurrent':
    'Another search from this account is still running on the server.',
  'rectify.run.fail.busyDaily': 'The daily number of server searches is used up.',
  'rectify.run.fail.disabledOperator':
    'The operator of this server has turned server compute off, so this search runs in this browser.',
  'rectify.run.fail.disabledPerson':
    'Server compute is switched off in Settings, so this search runs in this browser.',
  'rectify.run.fail.useBrowser': 'Run in this browser',
  'rectify.run.fail.useServer': 'Run on the server',

  // Notes that apply to a case, not to one search.
  'rectify.run.span.line':
    'The whole span measured here, {from} to {to}, can also be searched. It is a long search, so the estimate is shown before anything runs.',
  'rectify.run.span.button': 'Search the whole span ({from} to {to})',
  'rectify.run.offline': 'The server could not be reached, so searches run in this browser only.',
  'rectify.run.tzDiffers':
    'The civil-time data in this browser differs from the data this case was recorded with. Clock times in the windows can differ by the clock rules of the past.',

  // What cannot run here, with the plain reason.
  'rectify.run.unavail.title': 'Cannot run here',
  'rectify.run.unavail.hint':
    'Nothing is dropped silently: a part that cannot run is listed here and is left out of the result.',
  'rectify.run.unavail.question': 'Question “{name}”',
  'rectify.run.unavail.technique': 'Technique “{name}”',
  'rectify.run.unavail.row': '{what}: {reason} It needs {need}.',
  'rectify.run.unavail.reason.server_disabled_by_operator':
    'The operator of this server has turned server compute off, and no other runner here provides it.',
  'rectify.run.unavail.reason.server_disabled_by_person':
    'Server compute is switched off in Settings, and no other runner here provides it.',
  'rectify.run.unavail.reason.no_runner_provides': 'No runner available here provides it.',
  'rectify.run.cap.pillars': 'the pillar calculator',
  'rectify.run.cap.sun': 'the sunrise and sunset calculator',
  'rectify.run.cap.angles': 'the angle calculator',
  'rectify.run.cap.civilTime': 'civil-time data',
  'rectify.run.cap.ziwei': 'the 紫微 chart calculator',
  'rectify.run.cap.astronomy': 'the astronomy-engine ephemeris',
  'rectify.run.cap.swiss': 'the Swiss Ephemeris, which only the server has',

  // The soft stage (MRE.6 SW): the rules of the pack counted on the windows the search left. It re-orders the windows and never removes
  // one. Mechanics only: where it runs, what it costs, how far it has got, why it ended.
  'rectify.run.soft.title': 'Soft rules',
  'rectify.run.soft.auto': 'This count is short, so it runs by itself after each search.',
  'rectify.run.soft.run': 'Count the soft rules',
  'rectify.run.soft.warn.title': 'Before the soft rules are counted',
  'rectify.run.soft.confirm.title': 'This count is large',
  'rectify.run.soft.confirm.narrow': 'Fewer techniques, or fewer windows, make it faster:',
  'rectify.run.soft.confirm.toSetup': 'Tick fewer techniques (Set-up)',
  'rectify.run.soft.confirm.toQuestions': 'Answer a question that narrows the windows (Questions)',
  'rectify.run.soft.confirm.go': 'Count anyway',
  'rectify.run.soft.progress.title': 'Counting soft rules {where}',
  'rectify.run.soft.preparing': 'Preparing the count of soft rules…',
  'rectify.run.soft.none':
    'No ticked technique can run here, so nothing is counted. The list “Cannot run here” says why.',
  'rectify.run.soft.done':
    'The soft count is up to date ({where}). It re-orders the windows and none was removed.',
  'rectify.run.soft.earlier':
    'The soft count shown is from earlier techniques or settings. It stays until the new count finishes.',
  'rectify.run.soft.fail.title': 'The soft count did not finish',
  'rectify.run.soft.fail.kept': 'The windows from the search are unchanged.',
  'rectify.run.soft.live.running': 'Soft count started.',
  'rectify.run.soft.live.done': 'Soft count finished.',
  'rectify.run.soft.live.stopped': 'Soft count stopped.',

  // The life events beside the search (RunPanel): how many were entered and whether they rank the windows. Events only re-order windows.
  'rectify.run.events.none':
    'Life events: none entered yet. Events can be added on the Life events tab.',
  'rectify.run.events.off': 'Life events: {n} entered; the ranking is switched off (Set-up).',
  'rectify.run.events.noTechniques':
    'Life events: {n} entered; this pack lists no techniques, so nothing ranks the windows.',
  'rectify.run.events.noneTicked':
    'Life events: {n} entered; no technique is ticked (Set-up), so nothing ranks the windows.',
  'rectify.run.events.preparing':
    'Life events: {n} entered; checking which techniques can run here…',
  'rectify.run.events.blocked':
    'Life events: {n} entered; no ticked technique can run here, so nothing ranks the windows. {reason}',
  'rectify.run.events.ranking':
    'Life events: {n} entered; {m, plural, one {# technique} other {# techniques}} ranking the windows.',
  'rectify.run.events.rankingSome':
    'Life events: {n} entered; {m, plural, one {# technique} other {# techniques}} ranking the windows, {k} not able to run here (listed below).',
} as const;
