// MRE (Reverse engineer) soft evidence area (brief SO6, docs/handoffs/mre-contracts.md sections 9 and 11.2).
// Mechanics only (P2): which pack's rule was tried, where its source is, how many rules held out of how many were tried, and what the
// same count was for shifted copies of the window. No line says what an event, a house, a palace or a 十神 means or implies.
export default {
  // The switch and the technique list (SoftToggle).
  'rectify.soft.toggle.title': 'Soft techniques',
  'rectify.soft.toggle.switch': 'Rank windows with life events',
  'rectify.soft.toggle.hint':
    'The ranking switches on by itself once a dated life event is entered, and it can be switched off here. Rules of the pack are tried against the dated events. They only re-order the windows and none removes one. The techniques are not validated.',
  'rectify.soft.toggle.events': '{n, plural, one {# dated event} other {# dated events}}',
  'rectify.soft.toggle.noPack': 'The question pack is not loaded, so no techniques can be listed.',
  'rectify.soft.toggle.noTechniques': 'This pack lists no techniques.',
  'rectify.soft.toggle.list': 'Techniques to try',
  'rectify.soft.toggle.rules': '{n, plural, one {# rule} other {# rules}}',
  'rectify.soft.toggle.none': 'No technique is ticked, so nothing is counted.',
  'rectify.soft.toggle.missing':
    '{n, plural, one {# ticked technique is not in the pack in use and is ignored.} other {# ticked techniques are not in the pack in use and are ignored.}}',
  'rectify.soft.toggle.max': 'At most {n} techniques can be ticked.',

  // The caveat that is always there (SoftPanel).
  'rectify.soft.caveat.title': 'About soft evidence',
  'rectify.soft.caveat.line':
    'Soft techniques are not validated. They only re-order windows by a count of rules held, never remove one, and a count is not a probability.',
  'rectify.soft.caveat.more': 'More about the limits',
  'rectify.soft.caveat.test':
    'The one published test of such timing techniques that was found, which was not peer reviewed, saw them do no better than chance.',
  'rectify.soft.caveat.fit':
    'Orbs are wide and one event can fit several rules, so a list of events can be made to fit many times. The shifted copies below show how often the same rules held at nearby times.',
  'rectify.soft.caveat.counts':
    'A count adds over techniques and variants, so the share held of tried is what compares windows, never the sum.',

  // The rules in use: pack and source named for each (SoftPanel).
  'rectify.soft.rules.title': 'Rules in use',
  'rectify.soft.rules.line': 'Rule of pack “{pack}”. Techniques not validated.',
  'rectify.soft.rules.count': '{n, plural, one {# rule} other {# rules}}',
  'rectify.soft.rules.source': 'Source',
  'rectify.soft.rules.sourceOf': 'Source of {name}',

  // Techniques that cannot run here, with the plain reason.
  'rectify.soft.avail.title': 'Techniques that cannot run here',
  'rectify.soft.avail.row': '{name}: {reason} It needs {need}.',
  'rectify.soft.reason.server_disabled_by_operator':
    'The operator of this server has turned server compute off, and no other runner here provides it.',
  'rectify.soft.reason.server_disabled_by_person':
    'Server compute is switched off in Settings, and no other runner here provides it.',
  'rectify.soft.reason.no_runner_provides': 'No runner available here provides it.',
  'rectify.soft.cap.pillars': 'the pillar calculator',
  'rectify.soft.cap.sun': 'the sunrise and sunset calculator',
  'rectify.soft.cap.angles': 'the angle calculator',
  'rectify.soft.cap.civilTime': 'civil-time data',
  'rectify.soft.cap.ziwei': 'the 紫微 chart calculator',
  'rectify.soft.cap.astronomy': 'the astronomy-engine ephemeris',
  'rectify.soft.cap.swiss': 'the Swiss Ephemeris, which only the server has',

  // Charts over the limit.
  'rectify.soft.charts.skipped':
    'Too many windows to chart: answer more questions first. The limit of {max} 紫微 charts was reached and {skipped, plural, one {# chart was} other {# charts were}} not made. A window or shifted copy that needed one shows no count for it.',

  // States before there is anything to show.
  'rectify.soft.state.off': 'Soft techniques are off for this case.',
  'rectify.soft.state.noneChosen': 'No technique is ticked, so nothing was counted.',
  'rectify.soft.state.noWindows': 'There are no windows left to count.',
  'rectify.soft.state.notRun': 'No count yet: the soft stage has not run for these windows.',
  'rectify.soft.state.nothing':
    'Nothing was counted. Either no dated life event was given, or no ticked technique could run here.',

  // The windows in time order, each with its shifted-copy control; the order by support and each window's count are on the Candidates list.
  'rectify.soft.windows.title': 'Shifted copies by window',
  'rectify.soft.windows.lead':
    'The same rules counted for copies of each window moved either side, in time order. The order by support and the rules that held are on the list of windows. No window was removed.',
  'rectify.soft.windows.partial': 'Only the first {listed} of {total} windows were counted.',
  'rectify.soft.windows.range': '{from} to {to}',
  'rectify.soft.windows.more':
    '{n, plural, one {and # more clock of another variant} other {and # more clocks of other variants}}',
  'rectify.soft.windows.shown': 'Showing {shown} of {total} windows with a count.',
  'rectify.soft.windows.showAll': 'Show all {total}',
  'rectify.soft.windows.showFewer': 'Show the first {shown} only',

  // The control: the same rules on windows shifted either side.
  'rectify.soft.control.summary':
    'Shifted copies of this window: the same rules held at least as often in {asOften} of {counted}.',
  'rectify.soft.control.none': 'No shifted copy could be counted for this window.',
  'rectify.soft.control.detail': 'Counts for each shifted copy',
  'rectify.soft.control.shift': 'Shift',
  'rectify.soft.control.held': 'Held of tried',
  'rectify.soft.control.earlier': '{n} min earlier',
  'rectify.soft.control.later': '{n} min later',
  'rectify.soft.control.heldOf': '{held} of {tried}',

  // The hold-out check: leave out two events, did the place at the front change.
  'rectify.soft.holdout.label': 'Hold-out check',
  'rectify.soft.holdout.stable':
    'Leaving out any two events did not change whether this window is at the front.',
  'rectify.soft.holdout.unstable':
    'Leaving out some two events changed whether this window is at the front.',
  'rectify.soft.holdout.unknown':
    'Not tested: too few dated events or windows with a count to leave two out.',
} as const;
