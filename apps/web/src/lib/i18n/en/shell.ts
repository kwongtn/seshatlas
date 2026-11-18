// App shell: navigation, first run, login, offline, About, Home.
export default {
  'app.name': 'Seshatlas',
  'app.tagline': 'A diary for the readings you draw by hand.',
  'app.skip': 'Skip to content',

  'nav.label': 'Main',
  'nav.home': 'Home',
  'nav.new': 'New reading',
  'nav.daily': 'Daily card',
  'nav.timeline': 'Timeline',
  'nav.search': 'Search',
  'nav.loops': 'Open loops',
  'nav.entities': 'People & things',
  'nav.stats': 'Statistics',
  'nav.library': 'Decks & spreads',
  'nav.learn': 'Learn',
  'nav.rectify': 'Reverse engineer',
  'nav.settings': 'Settings',
  'nav.pending': 'Pending',
  'nav.pendingWith': 'Pending, {count} waiting',
  'nav.pendingCount': '{count, plural, one {# waiting} other {# waiting}}',
  'nav.pendingAsking':
    'Pending, {requests, plural, one {# app is} other {# apps are}} asking for more access',
  'nav.pendingBoth':
    'Pending, {count} waiting, {requests, plural, one {# app is} other {# apps are}} asking for more access',
  'nav.askCount': '{requests, plural, one {# app is} other {# apps are}} asking for more access',
  'requests.banner.label': 'Apps asking for more access',
  'requests.banner.title':
    '{count, plural, one {# app is asking for more access} other {# apps are asking for more access}}',
  'requests.banner.body':
    'It was refused something it has no permission for. Nothing changes until you answer, and you can leave it for later.',
  'requests.banner.action': 'Review',
  'requests.banner.actionLabel': 'Review the requests for more access',
  'nav.about': 'About',
  'nav.logout': 'Log out',
  'nav.loggedOut': 'You are logged out.',

  'offline.banner':
    'You are offline. Saved readings from the last 90 days can still be read; changes need a connection.',
  'offline.back': 'Back online.',
  'offline.learn':
    'This section needs your server: the charts are calculated there. The last chart stays readable.',
  'offline.write': 'You are offline. Saving needs a connection; your draft is kept on this device.',

  'disclaimer.title': 'Before you begin',
  'disclaimer.body':
    'Seshatlas is a tool for recording and reflection. It gives no medical, legal or financial advice, and it does not draw cards or predict outcomes. What a reading means is for you to weigh.',

  'setup.title': 'Welcome to Seshatlas',
  'setup.lead':
    'A quiet place to record the readings you draw by hand. Set it up once; it is yours alone.',
  'setup.name': 'Your name',
  'setup.nameHint': 'Shown on interpretations you write yourself.',
  'setup.passphrase': 'Passphrase',
  'setup.passphraseHint':
    'At least 12 characters. A few unrelated words are easier to remember than symbols, e.g. “lantern copper river morning”. There is no recovery: keep it somewhere safe.',
  'setup.passphraseConfirm': 'Type it again',
  'setup.mismatch': 'The two passphrases differ.',
  'setup.tooShort': 'Use at least 12 characters ({count} so far).',
  'setup.strength.weak': 'Short. Add a word or two.',
  'setup.strength.fair': 'Fair. One more word makes it much stronger.',
  'setup.strength.good': 'Good.',
  'setup.tz': 'Time zone',
  'setup.tzHint': 'Readings record the zone they were drawn in. This is the default.',
  'setup.code': 'Setup code',
  'setup.codeHint':
    'The one-time code the server printed in its log when it started (or SESHATLAS_SETUP_TOKEN). It shows that you run this server.',
  'setup.submit': 'Create my diary',
  'setup.agree': 'I have read this',
  'setup.done': 'Your diary is ready.',
  'setup.help.title': 'Are you new to divination or to this app?',
  'setup.help.body':
    'Beginner mode adds small (i) buttons that explain terms. You can change this any time in Settings.',
  'setup.help.yes': 'Yes, turn it on',
  'setup.help.no': 'No, keep it off',
  'setup.help.group': 'Beginner mode',

  'login.title': 'Welcome back',
  'login.lead': 'Enter your passphrase to open your diary.',
  'login.passphrase': 'Passphrase',
  'login.submit': 'Open diary',
  'login.failed': 'That passphrase did not work.',
  'login.show': 'Show passphrase',
  'login.hide': 'Hide passphrase',
  // Shown only when two or more accounts can log in (`username_required`); a one-person diary never sees these.
  'login.username': 'Username',
  'login.leadUsername': 'Enter your username and passphrase to open your diary.',
  'login.failedUsername': 'That username or passphrase did not work.',
  // Profile: the login name, read only (MU.1b). Only when the server sent one.
  'settings.profile.username': 'Username',
  'settings.profile.usernameNote':
    'You sign in with this username. Ask the person who runs this server to change it.',

  'boot.loading': 'Opening your diary…',
  'boot.failed': 'The diary could not be opened.',

  'about.title': 'About Seshatlas',
  'about.lead':
    'A local-first divination diary. It records what you physically did at the table, keeps it as data, and serves it back to you and to any language model you choose to ask.',
  'about.never':
    'It never draws cards and never predicts. You draw, you name the cards, and you decide what is kept.',
  'about.principles': 'Principles',
  'about.p1': 'No randomness: nothing shuffles, draws, picks or suggests a card.',
  'about.p2': 'No prediction: predictions appear only when you or a model write them.',
  'about.p3': 'Corrections create revisions; interpretations say which revision they answered.',
  'about.p7':
    'Nothing leaves this server unless you copy or download it, and every export is logged.',
  'about.p10':
    'The person is always present: every card, orientation and kept record comes from you.',
  'about.disclaimer': 'Disclaimer',
  'about.made': 'A note on how this was made',
  'about.madeBody':
    'Seshatlas is “vibe-coded”: it was built with heavy AI assistance, to the best of its creator’s knowledge. There may be mistakes or discrepancies, in the code, in the card, chart and calendar data, and in the translations. Check anything that matters against a source you trust.',
  'about.madeHelp':
    'If you find a problem, issues and pull requests are welcome on the project’s GitHub page.',
  'about.repoLink': 'GitHub page',
  'about.repoPending': 'GitHub page: address to be added',
  'about.attribution': 'Attribution',
  'about.attributionBody':
    'The default deck is the Rider–Waite–Smith deck (1909), with illustrations by Pamela Colman Smith and design by A. E. Waite. Card meanings derive from an MIT-licensed open dataset (Tarotoo), and images are public-domain scans from Wikimedia Commons.',
  'about.credits': 'Works by others',
  'about.creditsBody': 'Seshatlas includes the following works. Each stays under its own licence.',
  'about.creditLine': '{holder}. Licence: {license}.',
  'about.name': 'The name',
  'about.nameBody':
    'Seshat was the Egyptian goddess of writing and record-keeping; an atlas is a book of charts. Take the h out of Seshat and you get sesat, the Malay word for astray: the h stands for the person.',
  'about.version': 'Version {version}',
  'about.licence': 'Licence',
  'about.licenceBody':
    'Seshatlas is free software under the GNU Affero General Public License, either version 3 of the License, or (at your option) any later version (AGPL-3.0-or-later). You may use, study, change and share it. If you change it and let other people use it over a network, you must offer them your source code.',
  'about.licenceLink': 'Read the licence text',
  'about.source': 'Source code',
  'about.sourceLink': 'Source code of this server',
  'about.sourceOffered':
    'The person running this server offers the source code of this version here:',
  'about.sourceMissing':
    'The person running this server has not published a link to its source code. Under the AGPL they must make the source code of the version they run, with any changes they made, available to the people who use it. Ask them for it.',
  'about.sourceError': 'The source details could not be loaded. Reload the page to try again.',
  'about.commit': 'Commit {commit}',

  'home.greeting.morning': 'Good morning, {name}',
  'home.greeting.afternoon': 'Good afternoon, {name}',
  'home.greeting.evening': 'Good evening, {name}',
  'home.daily': 'Record today’s card',
  'home.dailyHint': 'Name the card you drew; it takes a few seconds.',
  'home.dailyDone': 'Today’s card is recorded',
  'home.new': 'New reading',
  'home.newHint': 'A spread, a question, the cards you laid.',
  'home.recent': 'Recent readings',
  'home.seeAll': 'See all',
  'home.empty.title': 'Your diary is empty',
  'home.empty.body':
    'When you draw cards at the table, record them here: the spread, the cards in order, how they lay.',
  'home.loops':
    '{count, plural, =0 {No check-ins due} one {# check-in due} other {# check-ins due}}',
  'home.loopsHint': 'Predictions you wrote down, waiting for what actually happened.',
  'home.draft': 'You have an unsaved reading from {when}.',
  'home.draftResume': 'Continue it',
  'nav.logoutFailed':
    'Could not reach the server to log out. This device’s offline copies were removed; try again when you are online.',
} satisfies Record<string, string>;
