// English messages for backups, the nightly jobs and logged-in sessions (Settings). Keys are 'ops.<name>'.
export default {
  'ops.backups.title': 'Backups',
  'ops.backups.lead':
    'A backup is one archive of the database, photos and packs, written inside the data folder. It is your safety net: also keep a copy somewhere else.',
  'ops.backups.run': 'Back up now',
  'ops.backups.done': 'Backup written: {name} ({size}).',
  'ops.backups.next': 'Next nightly run',
  'ops.backups.off': 'The nightly backup is switched off.',
  'ops.backups.lastBackup': 'Last backup',
  'ops.backups.lastMirror': 'Last mirror export',
  'ops.backups.never': 'Never',
  'ops.backups.encrypted': 'New backups are encrypted with your age key.',
  'ops.backups.plain': 'New backups are not encrypted: anyone who gets the file can read it.',
  'ops.backups.plainHow':
    'To encrypt them, set SESHATLAS_BACKUP_AGE_RECIPIENT to your public age key (see “Backups” in the server README).',
  'ops.backups.listTitle': 'Archives ({count})',
  'ops.backups.empty': 'No backups yet. The first nightly run writes one, or press “Back up now”.',
  'ops.backups.col.name': 'Name',
  'ops.backups.col.when': 'Written',
  'ops.backups.col.size': 'Size',
  'ops.backups.enc': 'Encrypted',
  'ops.backups.listHint': 'The newest {keep} are kept; older ones are deleted after each backup.',

  'ops.job.ok': 'Succeeded',
  'ops.job.failed': 'Failed',
  'ops.job.schedule': 'nightly',
  'ops.job.manual': 'by you',
  'ops.job.line': '{when} ({how})',
  'ops.job.size': '{size}',
  'ops.job.error': 'Reason: {error}',

  'ops.nightly.title': 'Nightly backup and mirror',
  'ops.nightly.lead':
    'At the time you choose, the server writes a backup and refreshes the plain-file mirror. Nothing leaves your machine.',
  'ops.nightly.enabled': 'Run every night',
  'ops.nightly.enabledHint':
    'Uses your time zone ({tz}). If the server was off at that time, it runs shortly after it starts.',
  'ops.nightly.time': 'Time',
  'ops.nightly.timeInvalid': 'Enter a time such as 03:30.',
  'ops.nightly.keep': 'Backups to keep',
  'ops.nightly.keepHint': 'Older archives are deleted after each new backup. Between 1 and 60.',
  'ops.nightly.keepInvalid': 'Enter a whole number from 1 to 60.',

  'ops.storage.title': 'Storage',
  'ops.storage.lead':
    'Where this server keeps your diary. Whoever runs the server chooses it when the server starts, so it is shown here and cannot be changed in the browser.',
  'ops.storage.engine': 'Database',
  'ops.storage.sqlite': 'SQLite',
  'ops.storage.postgres': 'PostgreSQL {version}',
  'ops.storage.postgresUnknown': 'PostgreSQL',
  'ops.storage.sqliteMeaning':
    'Your diary is one file in the data folder, next to your photos and packs. A backup copies them together.',
  'ops.storage.fileSize': 'Database file',
  'ops.storage.fileUnknown': 'Not readable',
  'ops.storage.postgresMeaning':
    'Your diary is in a PostgreSQL database that this server connects to. Your photos and packs stay as files in the data folder.',
  'ops.storage.server': 'Server',
  'ops.storage.port': 'Port',
  'ops.storage.databaseName': 'Database name',
  'ops.storage.tls': 'Connection',
  'ops.storage.tls.off': 'Not encrypted',
  'ops.storage.tls.require': 'Encrypted, but the server’s certificate is not checked',
  'ops.storage.tls.verify-full': 'Encrypted, and the server’s certificate and name are checked',
  'ops.storage.pool': 'Connection pool',
  'ops.storage.poolSize': '{count, plural, one {Up to # connection} other {Up to # connections}}',
  'ops.storage.schema': 'Schema',
  'ops.storage.migrations':
    '{count, plural, one {# migration applied} other {# migrations applied}}',
  'ops.storage.migrationsUnknown': 'Not readable with this login',
  'ops.storage.lock': 'One-server lock',
  'ops.storage.lockHeld': 'Held: a second server cannot start on this database',
  'ops.storage.lockFree': 'Not held: nothing stops a second server from starting on this database',
  'ops.storage.status': 'Status',
  'ops.storage.reachable': 'Reachable',
  'ops.storage.unreachable': 'Not reachable right now',
  'ops.storage.backup':
    'Your readings are not in the data folder, so copying the folder does not back them up. A backup here is a portable dump of the diary, written by the nightly job or by “seshatctl backup”, not a database file.',

  'ops.sessions.title': 'Where you are logged in',
  'ops.sessions.lead':
    'Every browser or device that is logged in. If you do not recognise one, log it out and change your passphrase.',
  'ops.sessions.current': 'This device',
  'ops.sessions.device': '{browser} on {os}',
  'ops.sessions.unknown': 'Unknown device',
  'ops.sessions.network': 'Network {network}',
  'ops.sessions.created': 'Logged in {when}',
  'ops.sessions.lastSeen': 'Last used {when}',
  'ops.sessions.expires': 'Expires {when}',
  'ops.sessions.revoke': 'Log out',
  'ops.sessions.revokeLabel': 'Log out: {device}',
  'ops.sessions.revoked': 'Logged out {device}.',
  'ops.sessions.others': 'Log out everywhere else',
  'ops.sessions.othersDone':
    '{count, plural, =0 {No other sessions were logged in.} one {# other session was logged out.} other {# other sessions were logged out.}}',
  'ops.sessions.onlyThis': 'This is the only device logged in.',
  'ops.sessions.list': 'Logged-in sessions',

  'error.JOB_RUNNING': 'A backup is already running. Wait for it to finish.',
  'error.BACKUP_FAILED':
    'The backup could not be written. Check the free space and permissions of the data folder.',
  'error.SESSION_CURRENT': 'This is the device you are using. Use “Log out” in the menu instead.',
  'error.COMPUTE_DISABLED':
    'Server-side compute is switched off here. Run the search in your browser instead.',
  'error.COMPUTE_TOO_LARGE':
    'This search is too large for the server. Narrow it or run it in your browser.',
  'error.COMPUTE_BUSY': 'The server is busy with another search. Try again in a moment.',
  'error.ADOPT_REPLACES_DOCUMENTED':
    'This person’s birth data is documented. Confirm the replacement by typing.',
} as const;
