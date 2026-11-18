// MU.2 (docs/handoffs/mu-contracts.md sections 3.5 and 3.6, ADR-0116): the People screen, the invitation and reset-link screens
// and the notice a member sees after a reset. Plain statements of what will happen; the one honest sentence about the operator
// is `people.honest` and appears wherever somebody is asked to trust the server.
export default {
  // The one honest sentence (invite dialog, reset dialog, People screen, the screens a person opens from a link).
  'people.honest':
    'The person who runs this server can technically read the files. In the app, nobody but you can read your journal. Resetting a passphrase lets an administrator take over an account; the member is told and every session and connected app is signed out.',

  // The section in Settings (shown to an administrator when this server takes more than one person).
  'people.settings.title': 'People',
  'people.settings.lead':
    'Invite someone, switch an account off, or hand over a link to set a new passphrase. You see who has an account and how much space it uses, never what anyone writes.',
  'people.settings.open': 'Open People',

  // The screen.
  'people.title': 'People',
  'people.lead':
    'The accounts on this server. Every journal is private to its owner, administrators included.',
  'people.loadFailed': 'The list of people could not be loaded.',
  'people.limit': 'Accounts and open invitations: {count} of {max}.',
  'people.full':
    'There is no room for another person: accounts and open invitations together are at the limit of {max}. The person who runs the server sets it (SESHATLAS_MAX_USERS).',

  // One account.
  'people.you': 'You',
  'people.role.admin': 'Administrator',
  'people.role.member': 'Member',
  'people.status.active': 'Active',
  'people.status.disabled': 'Disabled',
  'people.row.lastLogin': 'Last signed in',
  'people.row.never': 'Never',
  'people.row.sessions': 'Signed in on',
  'people.row.devices': '{count, plural, one {# device} other {# devices}}',
  'people.row.attachments': 'Attachments',
  'people.row.quota': 'Space limit',
  'people.row.noLimit': 'No limit',
  'people.row.username': 'Username',
  'people.act.disable': 'Disable',
  'people.act.enable': 'Enable',
  'people.act.role': 'Change role',
  'people.act.reset': 'Reset link',
  'people.act.remove': 'Remove',
  'people.act.named': '{action}: {name}',

  // Invitations.
  'people.invite.open': 'Invite someone',
  'people.invite.title': 'Invite someone',
  'people.invite.lead':
    'You get a link that works once and for 72 hours. Send it to the person yourself; they choose their own username and passphrase.',
  'people.invite.role': 'Role',
  'people.invite.member': 'Member',
  'people.invite.admin': 'Administrator',
  'people.invite.roleHintMember': 'A member has a private journal of their own and nothing else.',
  'people.invite.roleHintAdmin':
    'An administrator can invite and disable people and change this server’s settings. They still cannot read anyone’s journal in the app.',
  'people.invite.passphrase': 'Your passphrase',
  'people.invite.passphraseHint': 'Needed to invite an administrator.',
  'people.invite.create': 'Create the link',
  'people.invite.linkLabel': 'Invitation link',
  'people.invite.expires': 'Works once, until {when}.',
  'people.invite.shownOnce':
    'This link is shown only now. Copy it and send it to the person; it cannot be shown again. Until it is used you can withdraw it from the list of open invitations.',
  'people.invite.tooMany': 'Ten invitations are already open. Withdraw one first.',
  'people.invites.title': 'Open invitations',
  'people.invites.empty': 'No invitation is open.',
  'people.invites.line': '{role} · expires {when}',
  'people.invites.revoke': 'Withdraw',
  'people.invites.revokeNamed': 'Withdraw the invitation for a {role} that expires {when}',

  // Confirmations: each says exactly what happens.
  'people.disable.title': 'Disable {name}?',
  'people.disable.body':
    '{name} is signed out on every device right now, and their connected apps stop working. Their journal and files stay exactly as they are. Nobody can sign in to this account until you enable it again.',
  'people.disable.confirm': 'Disable the account',
  'people.enable.title': 'Enable {name}?',
  'people.enable.body':
    '{name} can sign in again with their own passphrase. Devices that were signed out stay signed out, and apps that were connected must be connected again.',
  'people.enable.confirm': 'Enable the account',
  'people.role.title': 'Change the role of {name}?',
  'people.role.toAdmin':
    '{name} becomes an administrator: they can invite and disable people and change this server’s settings. They still cannot read anyone’s journal in the app.',
  'people.role.toMember':
    '{name} becomes a member: they lose the People screen and this server’s settings. Their journal is untouched.',
  'people.role.passphrase': 'Your passphrase',
  'people.role.passphraseHint': 'Enter it again to confirm the change.',
  'people.role.confirm': 'Change the role',
  'people.reset.title': 'Make a reset link for {name}?',
  'people.reset.body':
    'You get a link that works once, for 24 hours. Whoever opens it can set a new passphrase for this account, and that includes you. When it is used, {name} is signed out on every device, their connected apps stop working, and they see a notice and a line in their own audit.',
  'people.reset.confirm': 'Create the link',
  'people.reset.linkTitle': 'Reset link for {name}',
  'people.reset.linkLabel': 'Reset link',
  'people.reset.shownOnce':
    'This link is shown only now. Copy it and give it to {name}; it cannot be shown again. A newer link replaces this one.',
  'people.reset.expires': 'Works once, until {when}.',
  'people.remove.title': 'Remove {name} for good?',
  'people.remove.body':
    'This deletes the account and everything in it: readings, people, attachments and settings. It cannot be undone. Backups keep a copy until they rotate out.',
  'people.remove.type': 'Type the username {username} to confirm',
  'people.remove.passphrase': 'Your passphrase',
  'people.remove.confirm': 'Remove for good',

  // The screens a person opens from a link.
  'people.invalid.title': 'This link is not valid',
  'people.invalid.back': 'Continue',
  'people.accept.title': 'You are invited to Seshatlas',
  'people.accept.lead':
    'Choose a username, say what to call you and set a passphrase. Your journal will be yours alone.',
  'people.accept.username': 'Username',
  'people.accept.name': 'Your name',
  'people.accept.nameHint': 'What the app calls you.',
  'people.accept.submit': 'Join',
  'people.accept.signedIn':
    'This browser is signed in as someone else. Joining signs that account out here.',
  'people.reset.accept.title': 'Set a new passphrase',
  'people.reset.accept.lead':
    'An administrator of this server gave you this link. Setting a new passphrase signs this account out on every other device and disconnects its apps.',
  'people.reset.accept.submit': 'Save the passphrase',

  // The notice after a reset.
  'people.notice.title': 'An administrator reset your passphrase',
  'people.notice.body':
    'Your passphrase was reset with a link from an administrator on {when}. Every device and connected app that was signed in was signed out. If you did not expect this, change your passphrase in Settings and tell the person who runs this server.',
  'people.notice.dismiss': 'Dismiss',
} as const;
