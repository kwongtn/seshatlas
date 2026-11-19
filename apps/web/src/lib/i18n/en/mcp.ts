// English messages for connected apps (MCP), the consent screen, the pending queue and the audit log.
// Keys are 'mcp.<screen>.<name>'. These arrive with their screens (`loadArea('mcp')`), not in the first load.
export default {
  // Words shared by the screens
  'mcp.appName.deleted': 'An app that was deleted',
  'mcp.appName.unknown': 'An unknown app',
  'mcp.scope.label':
    '{scope, select, packs_read {Decks, spreads and card meanings} readings_read {Your readings} context_read {Calendar and sky facts} stats_read {Statistics} entities_read {People and things} entities_read_sensitive {Private details of people} interpretations_write {Propose interpretations} other {{scope}}}',
  'mcp.scope.hint':
    '{scope, select, packs_read {Decks, spreads and card meanings, including any personal notes you added to a meaning. Not your readings.} readings_read {Questions, the cards you drew, notes and tags, and interpretations you accepted. Never ones still waiting.} context_read {Moon phase, Chinese calendar and planet positions for a date the app asks about. Nothing about you or your readings.} stats_read {Counts and patterns worked out from your readings.} entities_read {Names, aliases, relationships and summaries of the people and things you keep, shown as the privacy setting below allows.} entities_read_sensitive {Birth data, gender and life stories of people, and the 紫微斗数, 八字 and western charts calculated from their birth data. The most sensitive thing an app can ask for.} interpretations_write {Adds text to your Pending queue. It counts for nothing until you accept it, and creates no predictions until then.} other {}}',
  'mcp.scope.group':
    '{group, select, read {Read your journal} people {Read about people} write {Propose text} other {{group}}}',
  'mcp.scope.private': 'Private details',
  'mcp.scope.writes': 'Waits for you',
  'mcp.scope.never':
    'No app can record a reading, a follow-up or a rating, change what you recorded, or accept its own text. Those stay with you.',
  'mcp.scope.none': 'Choose at least one permission.',
  'mcp.scope.count': '{count, plural, one {# permission} other {# permissions}}',

  'mcp.profile.legend': 'How people appear to this app',
  'mcp.profile.label':
    '{profile, select, none {No redaction} pseudonymize {Pseudonyms} strip {People removed} other {{profile}}}',
  'mcp.profile.short':
    '{profile, select, none {real names} pseudonymize {pseudonyms} strip {people removed} other {{profile}}}',
  'mcp.profile.desc':
    '{profile, select, none {Real names appear exactly as you typed them.} pseudonymize {Names of the people and things you keep become labels such as “Person A”, also inside your notes. The app can follow someone across readings without learning who it is.} strip {People become role words such as “the querent” and their details are left out. The safest choice; readings read less personally.} other {}}',
  'mcp.profile.noneWarning':
    'Real names and details of the people in your journal will leave this server for this app. Choose this only for a program you run yourself or trust fully. People you marked as clients stay protected by their own consent either way.',
  'mcp.profile.floor': 'A person’s own consent can only make this stricter, never looser.',

  'mcp.clients.label': 'Let this app see your clients',
  'mcp.clients.hint':
    'A client is someone you read for. By default an app cannot see them at all, and a reading that mentions a client does not exist for it. If you allow it, a client stays hidden until they have agreed to sharing, and the privacy setting above still applies.',
  'mcp.clients.short': '{allowed, select, true {Can see clients} other {Cannot see clients}}',

  'mcp.rate.short': '{count} calls a minute at most',
  'mcp.rate.label': 'Calls a minute',
  'mcp.rate.hint': 'More than this and the app is told to wait. Between 1 and 6,000.',
  'mcp.rate.invalid': 'Use a whole number from 1 to 6,000.',

  // Consent screen
  'mcp.consent.title': 'Connect an app',
  'mcp.consent.eyebrow': 'Connection request',
  'mcp.consent.lead':
    'An app is asking to connect to your journal. Nothing is shared until you approve, and you can cut it off later.',
  'mcp.consent.app': 'The app',
  'mcp.consent.name': 'Name it gives itself',
  'mcp.consent.nameHint':
    'The app chose this name; Seshatlas cannot check it. Trust the address below more than the name.',
  'mcp.consent.sendsTo': 'Your browser goes back to',
  'mcp.consent.fullAddress': 'Full address: {uri}',
  'mcp.consent.loopback':
    'This address is on your own computer: any program running here could be listening, not only the app you opened.',
  'mcp.consent.checkIt': 'Did you just start this from an app you trust? If not, choose Deny.',
  'mcp.consent.new.title': 'A new app is asking to connect.',
  'mcp.consent.new.body':
    'Approving also approves this app for the first time. Until you do it can read nothing. You can change what it sees, or cut it off, under Connected apps.',
  'mcp.consent.returning.title': 'This app is already connected.',
  'mcp.consent.returning.body':
    'It is asking to sign in again. Today it may use {permissions}, people appear as {profile}, and {clients}. Your choices below replace that.',
  'mcp.consent.clientsAllowed': 'it can see clients',
  'mcp.consent.clientsHidden': 'it cannot see clients',
  'mcp.consent.permissions': 'What it may do',
  'mcp.consent.permissionsLead':
    'Tick what you are willing to give. What it asked for is ticked; you can untick any of it, or give it more.',
  'mcp.consent.privacy': 'Privacy',
  'mcp.consent.limit': 'It may make at most {count} calls a minute. You can change that later.',
  'mcp.consent.approve': 'Approve',
  'mcp.consent.deny': 'Deny',
  'mcp.consent.decisionHint':
    'Approve sends you back to {host} with permission. Deny sends you back and tells the app you said no.',
  'mcp.consent.expires': 'This request stays open until {when}.',
  'mcp.consent.working': 'Sending your decision…',
  'mcp.consent.approved.title': 'Approved',
  'mcp.consent.approved.body': 'Taking you back to {host}. If nothing happens, use the link below.',
  'mcp.consent.denied.title': 'Denied',
  'mcp.consent.denied.body':
    'The app has been told you said no and can read nothing. Taking you back to {host}.',
  'mcp.consent.continue': 'Continue to {host}',
  'mcp.consent.refused.title': 'Your decision was recorded, but I did not follow the link',
  'mcp.consent.refused.body':
    'The server answered with an address that is not the one this app registered ({host}), so this page stayed here. Close the tab and check Connected apps.',
  'mcp.consent.closed.title': 'This request has ended',
  'mcp.consent.closed.body':
    'It expired (requests last 10 minutes) or it was already decided. Nothing was shared. Go back to the app and connect again.',
  'mcp.consent.missing.title': 'This link is incomplete',
  'mcp.consent.missing.body':
    'A connection request has an id in its address and this one has none. Go back to the app and connect again.',
  'mcp.consent.apps': 'Connected apps',

  // Connected apps
  'mcp.apps.title': 'Connected apps',
  'mcp.apps.lead':
    'Programs that may read your journal or propose interpretations. You decide what each one sees, and you can cut it off at any time.',
  'mcp.apps.back': 'Settings',
  'mcp.apps.status.title': 'This server',
  'mcp.apps.status.off':
    'MCP is switched off, so no app can connect. The apps and tokens you created are kept below, but nothing can use them until you switch it on.',
  'mcp.apps.status.offOperator':
    'MCP is switched off by the operator of this server (SESHATLAS_MCP_ENABLED=false), so no app can connect. The apps and tokens you created are kept below.',
  'mcp.apps.status.on': 'Apps can connect at this address:',
  'mcp.apps.status.address': 'Address for connectors',
  'mcp.apps.status.copy': 'Copy address',
  'mcp.apps.status.copied': 'Address copied.',
  'mcp.apps.status.copyFailed':
    'Copying did not work here. Select the address and copy it yourself.',
  'mcp.apps.status.hosted':
    'Hosted connectors (claude.ai, ChatGPT, the Gemini app) can sign in to this server.',
  'mcp.apps.status.noHttps.title': 'Hosted connectors cannot reach this server yet',
  'mcp.apps.status.noHttps.body':
    'claude.ai, ChatGPT and the Gemini app call your server from the internet, so they need a public https address, set with SESHATLAS_PUBLIC_URL. This server has none. Programs on this computer still work: create a local token below for Claude Desktop or Claude Code. The guide “Connecting LLM clients” (docs/MCP-CLIENTS.md in the project) explains Tailscale Funnel, Cloudflare Tunnel and your own server.',
  'mcp.apps.status.waiting':
    '{count, plural, =0 {} one {One app is waiting for your approval.} other {# apps are waiting for your approval.}}',
  'mcp.apps.status.rate': 'New apps may make {count} calls a minute until you change it.',
  'mcp.apps.createToken': 'Create a local token',
  'mcp.apps.listLabel': 'Connected apps',
  'mcp.apps.empty.title': 'No app is connected',
  'mcp.apps.empty.body':
    'Connect Claude Desktop or Claude Code with a local token: no public address needed. Hosted connectors need an https address first.',
  'mcp.apps.loadFailed': 'The connected apps could not be loaded',
  'mcp.apps.kind': '{kind, select, local {Local token} other {App}}',
  'mcp.apps.status':
    '{status, select, approved {Active} pending {Waiting for approval} revoked {Revoked} other {{status}}}',
  'mcp.apps.expiredToken': 'Token expired',
  'mcp.apps.facts.permissions': 'May do',
  'mcp.apps.facts.people': 'People appear as',
  'mcp.apps.facts.clients': 'Clients',
  'mcp.apps.facts.rate': 'Rate limit',
  'mcp.apps.facts.lastUsed': 'Last used',
  'mcp.apps.facts.calls': 'Calls',
  'mcp.apps.facts.created': 'Created',
  'mcp.apps.facts.tokenEnds': 'Token works until',
  'mcp.apps.facts.sends': 'Sends you back to',
  'mcp.apps.facts.revoked': 'Revoked on',
  'mcp.apps.facts.waitingUntil': 'Disappears if not approved by',
  'mcp.apps.never': 'Never',
  'mcp.apps.rate': '{count} a minute',
  'mcp.apps.callsKnown': '{count, plural, one {# call} other {# calls}}',
  'mcp.apps.callsMore': '{count}+ calls',
  'mcp.apps.callsNone': 'None yet',
  'mcp.apps.callsUnknown': '…',
  'mcp.apps.clientsYes': 'Can see them',
  'mcp.apps.clientsNo': 'Cannot see them',
  'mcp.apps.waitingItems':
    '{count, plural, one {# interpretation waiting} other {# interpretations waiting}}',
  'mcp.apps.pendingHow':
    'It cannot read anything yet. To approve it, start the connection again from the app: you will see the consent screen here. If you do nothing it is deleted after 24 hours.',
  'mcp.apps.edit': 'Edit',
  'mcp.apps.editLabel': 'Edit {name}',
  'mcp.apps.activity': 'Activity',
  'mcp.apps.activityLabel': 'Activity of {name}',
  'mcp.apps.revoke': 'Revoke',
  'mcp.apps.revokeLabel': 'Revoke {name}',
  'mcp.apps.delete': 'Delete',
  'mcp.apps.deleteLabel': 'Delete {name}',
  'mcp.apps.hostsLabel': 'Redirect addresses',
  'mcp.apps.permissionsLink': 'Review permissions',
  'mcp.apps.permissionsLinkLabel': 'Review permissions of {name}',
  'mcp.apps.asking': 'It is asking for more access.',
  'mcp.apps.askingLink': 'Answer',

  'mcp.edit.title': 'Edit {name}',
  'mcp.edit.lead':
    'Changes apply from the app’s next call, tokens it already holds included. It does not need to sign in again.',
  'mcp.edit.widening':
    'Permissions you add work from the app’s next call. Check each one you are adding: the app does not have to ask for it.',
  'mcp.edit.save': 'Save changes',
  'mcp.edit.saved': 'Saved.',
  'mcp.edit.nothing': 'Nothing was changed.',

  'mcp.revoke.title': 'Revoke {name}?',
  'mcp.revoke.body':
    'Its access stops at once: every token it holds is refused from the next call, including a call that is running now. The app stays in this list as revoked, with its history.',
  'mcp.revoke.again':
    'To allow it again, connect from the app once more and approve it on the consent screen.',
  'mcp.revoke.confirm': 'Revoke it',
  'mcp.revoke.done': '{name} was revoked. Its tokens no longer work.',

  'mcp.delete.title': 'Delete {name}?',
  'mcp.delete.body':
    'It and its tokens are removed from this list, and its access stops. The audit log and the record of what it received stay. Interpretations it proposed that you have not decided on stay in Pending.',
  'mcp.delete.confirm': 'Delete it',
  'mcp.delete.done': '{name} was deleted.',

  'mcp.token.title': 'Create a local token',
  'mcp.token.lead':
    'For a program on this computer, such as Claude Desktop or Claude Code, through the seshatlas-mcp bridge. No public address is needed.',
  'mcp.token.name': 'Name',
  'mcp.token.nameHint': 'So you can recognise it in this list, for example “Claude Desktop”.',
  'mcp.token.nameRequired': 'Give the token a name (up to 80 characters).',
  'mcp.token.days': 'Works for (days)',
  'mcp.token.daysHint': 'Between 1 and 365. After that it stops working and you create a new one.',
  'mcp.token.daysInvalid': 'Use a whole number from 1 to 365.',
  'mcp.token.create': 'Create token',
  'mcp.token.scopesLead': 'What it may do',
  'mcp.token.scopesHint':
    'A new token starts with only {defaults}. Tick more only if the program needs it; you can change this later under Permissions.',
  'mcp.token.more': 'More permissions (not ticked)',
  'mcp.token.revealTitle': 'Your token',
  'mcp.token.once':
    'Copy it now. It is shown only this once and kept only as a hash: nobody, you included, can see it again. If you lose it, revoke this token and create another.',
  'mcp.token.value': 'Token',
  'mcp.token.copy': 'Copy token',
  'mcp.token.copied': 'Token copied.',
  'mcp.token.copyFailed': 'Copying did not work here. Select the token and copy it yourself.',
  'mcp.token.secret':
    'The snippets below contain the token. Treat them like a password and do not paste them anywhere else.',
  'mcp.token.build': 'Build the bridge once from the project folder:',
  'mcp.token.pathNote':
    'Replace /absolute/path/to/seshatlas with the folder of the project on this computer.',
  'mcp.token.desktop': 'Claude Desktop',
  'mcp.token.desktopHint':
    'Settings → Developer → Edit Config, then add this to claude_desktop_config.json:',
  'mcp.token.code': 'Claude Code',
  'mcp.token.codeHint': 'Run this once in a terminal:',
  'mcp.token.copySnippet': 'Copy',
  'mcp.token.snippetCopied': 'Copied.',
  'mcp.token.done': 'I have copied it',
  'mcp.token.lostWarning':
    'The token was not copied and cannot be shown again. If you need it, revoke that token and create a new one.',
  'mcp.token.expires': 'It works until {when}.',

  // Pending queue
  'mcp.pending.title': 'Pending',
  'mcp.pending.lead':
    'What connected apps are waiting on you for: text they proposed, and permissions they asked for. Nothing counts, and nothing is given, until you decide.',
  'mcp.pending.proposalsLead':
    'Interpretations that connected apps proposed. They are not part of your record: no reading, search, export, statistic or open loop shows them until you accept one.',
  'mcp.pending.empty.title': 'Nothing is waiting for you.',
  'mcp.pending.empty.body':
    'When a connected app proposes an interpretation it appears here and waits for you. Connect one under Connected apps.',
  'mcp.pending.empty.filtered': 'Nothing is waiting here.',
  'mcp.pending.openApps': 'Connected apps',
  'mcp.pending.showAll': 'Show everything that is waiting',
  'mcp.pending.filter.client': 'Only from {name}',
  'mcp.pending.filter.reading': 'Only for one reading',
  'mcp.pending.loadFailed': 'The pending queue could not be loaded',
  'mcp.pending.more': 'Load more',
  'mcp.pending.count':
    '{count, plural, one {# interpretation is waiting.} other {# interpretations are waiting.}}',
  'mcp.pending.waiting': 'Waiting for you',
  'mcp.pending.received': 'Received {when}',
  'mcp.pending.from': 'from {app}',
  'mcp.pending.appGone': 'an app that was deleted',
  'mcp.pending.for': 'For the reading',
  'mcp.pending.openReading': 'Open the reading',
  'mcp.pending.readingTitle': 'Reading of {when}',
  'mcp.pending.writtenBy':
    '{author}, sent by the app {app}. Not your record yet. Language: {language}.',
  'mcp.pending.noQuestion': 'No question',
  'mcp.pending.warnings': 'Things to know before you accept',
  'mcp.pending.stale':
    'The reading changed after this was written. It answers revision {answered}; the reading is now at revision {current}. It may no longer fit.',
  'mcp.pending.trailerError':
    'The structured part at the end could not be read, so accepting creates no predictions. The text itself is fine.',
  'mcp.pending.noTrailer':
    'There is no structured part at the end, so accepting creates no predictions or check-ins. You can add some by hand afterwards.',
  'mcp.pending.body': 'What it wrote',
  'mcp.pending.predictions':
    '{count, plural, =0 {Accepting creates no predictions.} one {Accepting creates this prediction and its check-in:} other {Accepting creates these # predictions and their check-ins:}}',
  'mcp.pending.confidence': 'confidence {value}%',
  'mcp.pending.accept': 'Accept as it is',
  'mcp.pending.edit': 'Edit, then accept',
  'mcp.pending.reject': 'Reject',
  'mcp.pending.acceptHint':
    'Accepting is your own act, and you confirm it first: the text joins the reading, labelled as written by the model.',
  'mcp.pending.accepted':
    'Accepted. It is now part of the reading, labelled as written by {author}, sent by {app}.{count, plural, =0 {} one { One prediction and its check-in were created.} other { # predictions and their check-ins were created.}}',
  'mcp.pending.openAfter': 'Open the reading',
  'mcp.pending.rejected': 'Rejected. It is not shown anywhere any more.',
  'mcp.pending.gone':
    'This one is no longer waiting: it was decided somewhere else. The list has been refreshed.',
  'mcp.pending.editTitle': 'Edit before accepting',
  'mcp.pending.editLabel': 'Text of the interpretation',
  'mcp.pending.editHint':
    'This is the text that will be stored. It is still shown as written by {author}, so edit only to trim or correct; to put your own words under your name use “Write your own” on the reading.',
  'mcp.pending.editTrailer':
    'The predictions listed above stay as they are, unless your text ends with its own structured JSON block: that then replaces them.',
  'mcp.pending.editTab': 'Edit',
  'mcp.pending.previewTab': 'Preview',
  'mcp.pending.editTabs': 'Edit or preview',
  'mcp.pending.editEmpty': 'The text cannot be empty.',
  'mcp.pending.editTooLong': 'The text is longer than 200,000 characters.',
  'mcp.pending.acceptEdited': 'Accept the edited text',
  'mcp.pending.cancel': 'Cancel',
  'mcp.pending.rejectTitle': 'Reject this interpretation?',
  'mcp.pending.rejectBody':
    'It leaves the queue and is never shown on the reading, in search, in exports or to any app. It is not deleted: a rejected interpretation is kept for the audit log and shown nowhere else.',
  'mcp.pending.rejectConfirm': 'Reject it',

  // Audit log
  'mcp.audit.title': 'Audit log',
  'mcp.audit.lead':
    'What apps did on your server and what you decided about them. It records that something happened, never what was said: no readings, names or interpretation text are kept here.',
  'mcp.audit.who': 'Who',
  'mcp.audit.what': 'What',
  'mcp.audit.anyone': 'Anyone',
  'mcp.audit.anything': 'Anything',
  'mcp.audit.actor.user': 'You',
  'mcp.audit.actor.system': 'The server',
  'mcp.audit.actor.mcp': 'Any app (tool calls)',
  'mcp.audit.actor.oauth': 'Any app (signing in)',
  'mcp.audit.actor.app': '{name} (tool calls)',
  'mcp.audit.actorName.user': 'You',
  'mcp.audit.actorName.system': 'The server',
  'mcp.audit.actorName.other': '{actor}',
  'mcp.audit.action':
    '{action, select, mcp.tool_call {Tool calls} oauth.client_registered {App registered} oauth.client_approved {App approved the first time} oauth.authorized {App authorised} oauth.denied {Request denied} oauth.token_issued {Access token issued} oauth.token_revoked {Token revoked} oauth.code_reuse {Authorization code used twice} oauth.refresh_reuse {Refresh token used twice} mcp.client_updated {App settings changed} mcp.client_revoked {App revoked} mcp.client_deleted {App deleted} mcp.local_token_created {Local token created} interpretation.accepted {Interpretation accepted} interpretation.rejected {Interpretation rejected} account.created {Account created} account.reset {Passphrase reset} account.reset_issued {Reset link issued} account.role_changed {Role changed} account.quota_changed {Storage limit changed} account.disabled {Account disabled} account.enabled {Account enabled} account.purged {Account removed} account.export {Data downloaded} invite.created {Invitation created} invite.revoked {Invitation withdrawn} invite.accepted {Invitation accepted} consent_text.create {Consent text saved} report.create {Report made} report.delete {Report deleted} retention.due {Retention check} retention.failed {Retention check failed} other {{action}}}',
  'mcp.audit.sentence':
    '{action, select, mcp.tool_call {{actor} used the tool {tool}.} oauth.client_registered {An app registered and is waiting for your approval.} oauth.client_approved {You approved {target} for the first time.} oauth.authorized {You approved a new sign-in of {target}.} oauth.denied {You denied a request of {target}.} oauth.token_issued {{target} received an access token.} oauth.token_revoked {A token of {target} was revoked.} oauth.code_reuse {An authorization code of {target} was used twice; everything it produced was revoked.} oauth.refresh_reuse {A refresh token of {target} was used twice; the sign-in was revoked.} mcp.client_updated {You changed the settings of {target}{fields}.} mcp.client_revoked {You revoked {target}.} mcp.client_deleted {You deleted an app.} mcp.local_token_created {You created the local token {target}.} interpretation.accepted {You accepted an interpretation{edited}.} interpretation.rejected {You rejected an interpretation.} account.created {Your account was created from an invitation.} account.reset {{scope, select, operator {The person who runs this server set a new passphrase for you. Every session and connected app was signed out.} other {An administrator reset your passphrase with a link. Every session and connected app was signed out.}}} account.reset_issued {{scope, select, mine {An administrator issued a link to reset your passphrase.} other {You issued a link to reset someone’s passphrase.}}} account.reset_dismissed {You dismissed the notice about the reset.} account.role_changed {{scope, select, operator {The person who runs this server changed your role from {fromWord} to {toWord}.} mine {An administrator changed your role from {fromWord} to {toWord}.} you {You changed your own role from {fromWord} to {toWord}.} other {You changed the role of an account from {fromWord} to {toWord}.}}} account.disabled {{scope, select, operator {The person who runs this server disabled your account. You were signed out everywhere and your connected apps were stopped.} mine {An administrator disabled your account. You were signed out everywhere and your connected apps were stopped.} you {You disabled your own account.} other {You disabled an account. It was signed out everywhere and its connected apps were stopped.}}} account.enabled {{scope, select, operator {The person who runs this server enabled your account again.} mine {An administrator enabled your account again.} you {You enabled your own account again.} other {You enabled an account again.}}} account.quota_changed {{scope, select, mine {An administrator changed how much room your photos may take.} other {You changed how much room an account’s photos may take.}}} account.purged {You removed an account and everything it held.} account.export {You downloaded your data.} invite.created {You created an invitation with the role {roleWord}.} invite.revoked {You withdrew an invitation.} invite.accepted {Someone accepted an invitation you made. A new account exists.} consent_text.create {You saved version {version} of your consent text.} report.create {You made a report of a session.} report.delete {You deleted a report.} retention.due {{due} Nothing was deleted: removing a client stays your decision.} retention.failed {The monthly retention check could not run.} other {{action}}}',
  'mcp.audit.predictions':
    '{count, plural, one {# prediction created} other {# predictions created}}',
  'mcp.audit.role': '{role, select, admin {administrator} member {member} other {{role}}}',
  'mcp.audit.due':
    '{count, plural, one {# client is} other {# clients are}} past the retention period you set.',
  'mcp.audit.edited': ' after editing it',
  'mcp.audit.fields': ' ({fields})',
  'mcp.audit.field':
    '{field, select, scopes {permissions} redaction_profile {privacy} can_see_clients {clients} rate_limit_per_min {rate limit} name {name} other {{field}}}',
  'mcp.audit.result':
    '{result, select, ok {Done} NOT_FOUND {Not found} CONSENT_REQUIRED {Held back: no consent} INVALID_ARGUMENT {Refused: bad request} UNAVAILABLE {Not available} FORBIDDEN {Refused: missing permission} INTERNAL {Server error} other {{result}}}',
  'mcp.audit.moreIds': '{count, plural, one {and # more} other {and # more}}',
  'mcp.audit.target':
    '{type, select, reading {Reading} entity {Person or thing} interpretation {Interpretation} oauth_client {App} server {The server} user {Account} invite {Invitation} report {Report} consent_text {Consent text} other {{type}}} {id}',
  'mcp.audit.empty': 'Nothing has been recorded yet for this filter.',
  'mcp.audit.loadFailed': 'The audit log could not be loaded',
  'mcp.audit.more': 'Load older events',
  'mcp.audit.list': 'Events, newest first',
  'mcp.audit.count': '{count, plural, one {# event shown} other {# events shown}}',
  'mcp.audit.noContent': 'Only metadata is stored: tool names, result codes and ids.',
  'mcp.audit.back': 'Settings',

  // ---- M4.1: the switch, permissions, requests (decisions 11 to 16) ----
  'mcp.risk.label':
    '{risk, select, low {Low risk} medium {Medium risk} high {High risk} other {{risk}}}',
  'mcp.risk.highNote':
    'High risk means birth data, stories, gender, or text written into your journal.',

  'mcp.switch.label': 'Let apps connect',
  'mcp.switch.hint':
    'Off by default. When it is off, nothing outside this server can connect: the MCP address and the sign-in addresses answer as if they did not exist. Apps and tokens you already created are kept but cannot be used, and turning this on again brings them back as they were.',
  'mcp.switch.offHint': 'Switch MCP on to create a token or approve an app.',
  'mcp.switch.locked.title': 'Locked by the operator of this server',
  'mcp.switch.locked.on':
    'SESHATLAS_MCP_ENABLED is set to true in the server’s environment, so MCP is on whatever this switch says. To let the switch decide again, remove the variable (or leave it empty) and restart the server.',
  'mcp.switch.locked.off':
    'SESHATLAS_MCP_ENABLED is set to false in the server’s environment, so MCP cannot be switched on from here. To let the switch decide again, remove the variable (or leave it empty) and restart the server.',
  'mcp.switch.confirm.title': 'Let apps connect?',
  'mcp.switch.confirm.reach':
    'Turning it on opens two doors on this server: the MCP address, where a connected app asks for things, and the sign-in addresses, where a new app can ask to be connected.',
  'mcp.switch.confirm.safe':
    'Nothing is shared by turning it on. A new app reads nothing until you approve it on a consent screen here, and it starts with only {defaults}. Apps and local tokens you made before work again as they were.',
  'mcp.switch.confirm.anyone':
    'While it is on, anyone who can reach this server may register an app and ask to connect. Each waits for your approval, and you can switch this off again at any time.',
  'mcp.switch.confirm.noHttps.title': 'No public https address is set',
  'mcp.switch.confirm.noHttps.body':
    'Apps that run in the cloud (claude.ai, ChatGPT, the Gemini app) cannot reach this server without one (SESHATLAS_PUBLIC_URL). Programs on this computer can, with a local token.',
  'mcp.switch.confirm.yes': 'Turn on',
  'mcp.switch.on.done':
    'MCP is on. Apps can ask to connect; none can read anything until you approve it.',
  'mcp.switch.off.done':
    'MCP is off. Your apps and tokens are kept, but nothing can use them until you switch it on again.',
  'mcp.switch.refreshed': 'The switch is locked by the operator of this server.',

  // ---- MU.4: two levels of the switch, the account on the consent screen ----
  'mcp.switch.instance.label': 'Allow apps on this server',
  'mcp.switch.instance.hint':
    'Off by default. When it is off, nothing outside this server can connect for anyone here: the MCP address and the sign-in addresses answer as if they did not exist. Turning it on connects nothing by itself: each person also switches MCP on for their own account and approves every app themselves.',
  'mcp.switch.instance.offHint':
    'While this is off, no account on this server can connect an app. Each person’s own switch is kept for when you turn it on.',
  'mcp.switch.instance.confirm.title': 'Allow apps on this server?',
  'mcp.switch.instance.confirm.reach':
    'Turning it on opens two doors on this server for every account: the MCP address, where a connected app asks for things, and the sign-in addresses, where a new app can ask to be connected.',
  'mcp.switch.instance.confirm.safe':
    'Nothing is shared by turning it on. An account is not connected until its owner switches MCP on for it, and an app reads nothing until that person approves it on a consent screen. Nobody, you included, can approve an app for someone else.',
  'mcp.switch.instance.confirm.anyone':
    'While it is on, anyone who can reach this server may register an app and ask to connect; each request waits for the account holder who opens it. You can switch this off again at any time, which turns MCP off for everyone here at once.',
  'mcp.switch.instance.on.done':
    'MCP is allowed on this server. Each person still switches it on for their own account.',
  'mcp.switch.instance.off.done':
    'MCP is off for the whole server. Everyone’s apps and tokens are kept, but nothing can use them until you allow it again.',
  'mcp.switch.own.label': 'Let apps connect to my account',
  'mcp.switch.own.hint':
    'Off by default, and yours alone: nobody else on this server can switch it for you. While it is off, your apps and tokens are kept but cannot be used, even if the server allows MCP, and turning it on again brings them back as they were.',
  'mcp.switch.own.instanceOff':
    'The administrator has not allowed MCP on this server, so nothing can connect yet. Your choice is kept for when they do.',
  'mcp.switch.own.confirm.title': 'Let apps connect to your account?',
  'mcp.switch.own.confirm.reach':
    'Turning it on lets an app that you approve reach your journal through this server’s MCP address. Other accounts are not affected: each account has its own switch and its own apps.',
  'mcp.switch.own.confirm.waiting':
    'MCP is not allowed on this server at the moment, so nothing can connect until the administrator allows it. Your choice is kept.',
  'mcp.switch.own.on.done':
    'MCP is on for your account. Apps can ask to connect; none can read anything until you approve it.',
  'mcp.switch.own.off.done':
    'MCP is off for your account. Your apps and tokens are kept, but nothing can use them until you switch it on again.',
  'mcp.apps.status.offOwn':
    'MCP is switched off for your account, so none of your apps can connect. They are kept below, and nothing can use them until you switch it on again.',
  'mcp.apps.status.offInstance':
    'The administrator has not switched MCP on for this server, so no app can connect for anyone. Your apps and tokens are kept below.',

  'mcp.account.label': 'Account',
  'mcp.account.signedIn': 'Signed in as {name} ({username})',
  'mcp.account.signedInName': 'Signed in as {name}',
  'mcp.account.switch': 'Not you? Switch account',
  'mcp.consent.foreign.title': 'This app was set up by another account',
  'mcp.consent.foreign.body':
    'An app belongs to the account that first approved it, and only that account can authorise it again. Nothing was shared and nothing about the app changed. To use it with this account, add the app again from this account: start the connection again from the app while you are signed in here. If this is not the account you meant, use “Not you? Switch account” above.',
  'mcp.consent.closed.account':
    'A request belongs to the account that opened it. If you expected to answer it here, check the account named above.',
  'mcp.consent.off.own':
    'MCP is switched off for your account. This server allows MCP, but your own switch is off, so this request cannot be answered. Nothing was shared. To connect the app, switch MCP on for your account under Connected apps, then start again from the app.',

  'mcp.consent.source.default':
    'This app did not say what it needs, so it starts with the minimal set: {list}.',
  'mcp.consent.source.requested': 'This app asks for: {list}.',
  'mcp.consent.nothing': 'nothing in particular',
  'mcp.consent.step.title': 'This app already has {has} and is asking for {asks}.',
  'mcp.consent.step.body':
    'People appear to it as {profile}, and {clients}. Your choices below replace the current settings.',
  'mcp.consent.group.asked': 'What it asked for',
  'mcp.consent.group.default': 'What it starts with',
  'mcp.consent.group.has': 'What it already has',
  'mcp.consent.group.hasNote': 'Untick one to take it away when you approve.',
  'mcp.consent.group.more': 'Also give it (it did not ask for these)',
  'mcp.consent.group.moreNote':
    'None of these is ticked. Tick only what you want this app to have.',
  'mcp.consent.tally':
    '{count, plural, one {You are giving it # permission.} other {You are giving it # permissions.}}{beyond, plural, =0 {} one { # of them is more than it asked for.} other { # of them are more than it asked for.}}{high, plural, =0 {} one { # is high risk.} other { # are high risk.}}',
  'mcp.consent.off.title': 'MCP is switched off',
  'mcp.consent.off.body':
    'This request cannot be answered while MCP is off. Nothing was shared. To connect the app, switch MCP on under Connected apps, then start again from the app.',
  'mcp.consent.off.operator':
    'The operator of this server has switched MCP off (SESHATLAS_MCP_ENABLED=false), so this request cannot be answered. Nothing was shared.',

  'mcp.tool.sentence':
    '{tool, select, get_policy {read the rules this server gives to apps} list_decks {list your decks} get_deck {read a deck} get_card {read the meaning of a card} list_spreads {list your spreads} get_spread {read a spread} search_readings {search your readings} get_reading {read one of your readings} get_context_bundle {read a reading together with its context} list_entities {list the people and things you keep} get_entity {read about a person or thing you keep} get_astro_context {look up the moon, calendar and planet positions for a date} get_entity_chart {read the calendar, 紫微斗数, 八字 and western charts of a person’s birth} get_statistics {read statistics about your readings} list_open_predictions {list your open predictions and check-ins} add_interpretation {propose an interpretation for a reading} other {use “{name}”}}',
  'mcp.tool.resource':
    'open {kind, select, deck {a deck} spread {a spread} reading {a reading} entity {a person or thing} other {a resource}} by its address',
  'mcp.tool.prompt': 'use the prompt “{name}”, which builds the text of a reading',

  'mcp.req.tabs': 'What is waiting',
  'mcp.req.tab.proposals': 'Proposed text',
  'mcp.req.tab.requests': 'Permission requests',
  'mcp.req.lead':
    'An app you approved tried to do something it has no permission for, and was refused. Nothing changes until you answer, and you can leave these for later.',
  'mcp.req.count':
    '{count, plural, =0 {No app is asking for more access.} one {# app is asking for more access.} other {# apps are asking for more access.}}',
  'mcp.req.empty.title': 'No app is asking for more access.',
  'mcp.req.empty.body':
    'When an app you connected is refused something, it appears here and you decide. New apps start with only {defaults}.',
  'mcp.req.loadFailed': 'The permission requests could not be loaded',
  'mcp.req.showAnswered': 'Also show requests I already answered',
  'mcp.req.refused': 'Refused when it tried to {action}.',
  'mcp.req.seen': '{count, plural, one {Seen once} other {Seen # times}}, last {when}.',
  'mcp.req.needs': 'It needs',
  'mcp.req.holds': 'It can use now',
  'mcp.req.holdsNone': 'nothing yet',
  'mcp.req.review': 'Review',
  'mcp.req.reviewLabel': 'Review the request from {name}',
  'mcp.req.status':
    '{status, select, pending {Waiting for you} granted {Allowed} denied {Denied} other {{status}}}',
  'mcp.req.muted': 'You asked not to be asked again until {when}.',
  'mcp.req.list': 'Apps asking for more access',

  'mcp.perm.title': '{name} is asking for more access',
  'mcp.perm.intro': 'tried to {action} and was refused, because it has no permission for that.',
  'mcp.perm.seen':
    '{count, plural, one {It tried once} other {It tried # times}}; the last time was {when}.',
  'mcp.perm.needs': 'What it needs',
  'mcp.perm.needsLead': 'Tick what you are willing to give. Untick the rest.',
  'mcp.perm.holds': 'It can already use: {list}.',
  'mcp.perm.more': 'Also give it (it did not ask for these)',
  'mcp.perm.moreNote': 'None of these is ticked. Anything you tick is given along with the rest.',
  'mcp.perm.high':
    'You are about to allow high-risk access: {list}. Allow it only if you trust this app with that.',
  'mcp.perm.allowWhat':
    'If you allow, it can use this on its very next call, with no new sign-in. You can take it back at any time in Settings, under Permissions.',
  'mcp.perm.denyWhat':
    'If you deny, it stays refused, and a later attempt asks you again. “Deny and don’t ask again for 24 hours” keeps it refused and stops it being queued for a day.',
  'mcp.perm.tally':
    '{count, plural, =0 {Nothing is ticked.} one {Allow will give it # permission.} other {Allow will give it # permissions.}}',
  'mcp.perm.allow': 'Allow',
  'mcp.perm.deny': 'Deny',
  'mcp.perm.mute': 'Deny and don’t ask again for 24 hours',
  'mcp.perm.later': 'Close this window to decide later.',
  'mcp.perm.allowed':
    '{name} can now use {list}. It works on its very next call, with no new sign-in. You can take it back at any time in Settings, under Permissions.',
  'mcp.perm.seePermissions': 'See permissions',
  'mcp.perm.denied': 'Denied. {name} stays refused.',
  'mcp.perm.muted': 'Denied. {name} stays refused and is not queued again for 24 hours.',
  'mcp.perm.closed': 'This request was already answered. The list has been refreshed.',

  'mcp.ov.title': 'Permissions',
  'mcp.ov.lead':
    'What each connected app may do, one permission at a time. A change applies from the app’s next call; it does not need to sign in again.',
  'mcp.ov.defaults':
    'New apps start with only {list}. Anything more is something you gave: when you approved the app, in a permission request, or here.',
  'mcp.ov.empty.title': 'No app is connected yet',
  'mcp.ov.empty.body':
    'When you connect an app, this page shows what it may do and lets you change it. Nothing is allowed until you say so.',
  'mcp.ov.loadFailed': 'The permissions could not be loaded',
  'mcp.ov.apps': 'Connected apps',
  'mcp.ov.list': 'Permissions of {name}',
  'mcp.ov.waiting':
    '{count, plural, one {# request is waiting for you} other {# requests are waiting for you}}',
  'mcp.ov.state':
    '{state, select, granted {Allowed} waiting {Asking, waiting for you} denied {Asked, you said no} asked {Asked for, not allowed} never {Never asked} other {{state}}}',
  'mcp.ov.use': 'Last used {when}; {count, plural, one {# call} other {# calls}}',
  'mcp.ov.useNone': 'Not used yet',
  'mcp.ov.grant': 'Allow',
  'mcp.ov.grantLabel': 'Allow {perm} for {name}',
  'mcp.ov.revoke': 'Take away',
  'mcp.ov.revokeLabel': 'Take away {perm} from {name}',
  'mcp.ov.review': 'Answer request',
  'mcp.ov.reviewLabel': 'Answer request: {name}, {perm}',
  'mcp.ov.lastOne':
    'An app keeps at least one permission. To cut {name} off completely, revoke it under Connected apps.',
  'mcp.ov.granted': '{name} can now use “{perm}”. It works on its next call.',
  'mcp.ov.revoked':
    '{name} can no longer use “{perm}”. This applies from its next call, even for tokens it already holds.',
  'mcp.ov.confirm.title': 'Allow high-risk access?',
  'mcp.ov.confirm.body': '{name} would be able to use “{perm}”. {what}',
  'mcp.ov.confirm.yes': 'Allow it',
  'mcp.ov.closed': 'That request was already answered. The list has been refreshed.',

  'mcp.high.title': 'Give {name} powerful access?',
  'mcp.high.lead':
    '{count, plural, one {{name} would be able to use this high-risk permission:} other {{name} would be able to use these high-risk permissions:}}',
  'mcp.high.yes': '{count, plural, one {Yes, give it this} other {Yes, give it these}}',
  'mcp.high.back': 'Go back',
  'mcp.high.undo':
    'It works on the app’s very next call. You can take it back at any time in Settings, under Permissions.',

  'mcp.never.title': 'Things no app may ever do',
  'mcp.never.lead':
    'A short list, mostly in jest: permissions that do not exist and never will. The switches are painted on. None of them can be turned on, by you or by anyone else.',
  'mcp.never.denied': 'Always denied',
  'mcp.never.real': 'Not a joke. Really.',
  'mcp.never.realSr': 'This one is a real rule.',
  'mcp.never.aside': 'Everything else here is decoration. This one is load-bearing.',
  'mcp.never.list': 'Permissions that do not exist',
  'mcp.never.name':
    '{id, select, lunch {Cook your lunch} lawn {Mow your lawn} plants {Water your plants} shelf {Reorganise your bookshelf by colour} mother {Answer your mother’s call} sheets {Fold your fitted sheets} card {Draw or pick a card for you} other {{id}}}',
  'mcp.never.line':
    '{id, select, lunch {Seshatlas has no kitchen. Neither does anything that connects to it.} lawn {The grass has opinions. They are yours to hear.} plants {Your fern will have to take this up with you.} shelf {Spines stay where you left them. A rainbow shelf is a human decision.} mother {She is hoping for your voice, not a very good impression of it.} sheets {Some problems are meant to stay with us.} card {Seshatlas records what you drew with your own hands. Nothing in it, and no app connected to it, draws, shuffles or chooses a card for you.} other {}}',

  'mcp.pending.confirmTitle': 'Accept this interpretation?',
  'mcp.pending.confirmLead': 'Accepting makes it part of your record. This is what happens:',
  'mcp.pending.confirm.adds':
    'The text is added to the reading “{reading}”, labelled as written by {author}, sent by {app}.',
  'mcp.pending.confirm.addsEdited':
    'The text as you edited it is added to the reading “{reading}”. It is still labelled as written by {author}, sent by {app}.',
  'mcp.pending.confirm.predictions':
    '{count, plural, =0 {No predictions or check-ins are created: its structured part has none.} one {One prediction and its check-in are created from its structured part.} other {# predictions and their check-ins are created from its structured part.}}',
  'mcp.pending.confirm.predictionsEdited':
    'Predictions and check-ins come from the structured part at the end of your text. If it has none, the ones listed on the card are created ({count}).',
  'mcp.pending.confirm.visible':
    'From then on it appears in search, exports and statistics, and apps that may read your readings can see it.',
  'mcp.pending.confirm.yes': 'Accept',
  'mcp.pending.confirm.yesEdited': 'Accept edited text',

  // ---- M4.1b: powerful permissions are never pre-ticked; where an app came from (decisions 18, 19; ADR-0035) ----
  'mcp.scope.askedPowerful': 'The app asked for this. It is powerful: tick it only if you mean to.',
  'mcp.consent.powerful':
    '{count, plural, one {The app asked for # powerful permission.} other {The app asked for # powerful permissions.}} {unticked, plural, =0 {You ticked {count, plural, one {it} other {them}} on purpose.} one {# is not ticked. Tick it only if you mean to give it.} other {# are not ticked. Tick only the ones you mean to give.}}',
  'mcp.consent.approveOff':
    'Approve is off because nothing is ticked. Tick at least one permission, or choose Deny.',
  'mcp.perm.allowOff':
    'Allow is off because nothing is ticked. Tick what you are willing to give, or choose Deny.',

  'mcp.from.title': 'Where this app came from',
  'mcp.from.registered': 'Registered',
  'mcp.from.approved': 'First approved',
  'mcp.from.notYetFirst': 'Not yet: approving now is the first time',
  'mcp.from.notYet': 'Not approved',
  'mcp.from.lastUsed': 'Last used',
  'mcp.from.never': 'Never',
  'mcp.from.where': 'Registered from',
  'mcp.from.network': 'Network {network}',
  'mcp.from.thisComputer': 'This computer ({network})',
  'mcp.from.unknown': 'Unknown (not recorded)',
  'mcp.from.sends': 'Sends you back to',
  'mcp.from.hint':
    'The network is a hint, not proof of who the app is: anyone can register an app from anywhere. Only a rough network is kept, never a full address. A proxy in front of this server shows up as its own network, or as this computer, unless the server is set to trust it.',
} as const;
