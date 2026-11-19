// MU.5b (docs/handoffs/mu-contracts.md section 3.14, ADR-0116): Settings > Account, where a person downloads their own data or
// deletes their account. Shown only where more than one account can exist. Plain statements of what happens and what stays.
export default {
  'account.title': 'Your account',
  'account.lead':
    'Take your data with you, or delete this account. Nobody else on this server can see either.',

  'account.export.title': 'Download my data',
  'account.export.body':
    'Everything this account holds as plain files in one zip: your journal, people and things, settings and audit log, with your photos. It is put together when you ask and is not kept on the server.',
  'account.export.size':
    'Photos up to 512 MiB fit in one download. If yours take more room than that, the person who runs this server can export your data for you with seshatctl.',
  'account.export.button': 'Download my data',

  'account.delete.title': 'Delete my account',
  'account.delete.lead':
    'Erases this account and everything it holds on this server, at once. It cannot be undone.',
  'account.delete.open': 'Delete my account',
  'account.delete.dialogTitle': 'Delete your account?',
  'account.delete.erases':
    'This erases, right now and for good, everything this account holds on this server:',
  'account.delete.listJournal':
    'your readings, people and things, photos, reports, notes, settings and audit log',
  'account.delete.listApps': 'your connected apps and every session on every device',
  'account.delete.cannot': 'It cannot be restored. If you want a copy, download your data first.',
  'account.delete.staysTitle': 'What stays',
  'account.delete.stayBackups':
    'Backups the server already made keep a copy until newer backups replace them (the last 7 are kept by default).',
  'account.delete.stayOperator':
    'The person who runs this server may still have copies outside the app.',
  'account.delete.stayShared':
    'A photo file that another account on this server also holds stays there, for that account.',
  'account.delete.lastAdmin':
    'The last administrator cannot delete their own account. Make someone else an administrator first.',
  'account.delete.type': 'Type your username {username} to confirm',
  'account.delete.passphrase': 'Your passphrase',
  'account.delete.mismatch': 'The username you typed does not match this account.',
  'account.delete.confirm': 'Delete my account',
  'account.delete.done': 'Your account was deleted from this server.',
};
