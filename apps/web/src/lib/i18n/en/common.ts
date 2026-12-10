// Shared words and component strings. Plain and warm; the app never speaks as a fortune teller.
export default {
  'common.save': 'Save',
  'common.saving': 'Saving…',
  'common.saved': 'Saved',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.done': 'Done',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'common.remove': 'Remove',
  'common.restore': 'Restore',
  'common.undo': 'Undo',
  'common.retry': 'Try again',
  'common.back': 'Back',
  'common.next': 'Next',
  'common.continue': 'Continue',
  'common.copy': 'Copy',
  'common.copied': 'Copied',
  'common.download': 'Download',
  'common.add': 'Add',
  'common.search': 'Search',
  'common.clear': 'Clear',
  'common.loading': 'Loading…',
  'common.optional': 'optional',
  'common.required': 'required',
  'common.more': 'More',
  'common.less': 'Less',
  'common.showAll': 'Show all',
  'common.loadMore': 'Load more',
  'common.none': 'None',
  'common.yes': 'Yes',
  'common.no': 'No',
  'common.on': 'On',
  'common.off': 'Off',
  'common.self': 'Myself',
  'common.unknown': 'Unknown',
  'common.dismiss': 'Dismiss',
  'common.notifications': 'Notifications',
  'common.charCount': '{count, plural, one {# character} other {# characters}}',
  'common.fieldError': 'Please check this field.',
  'common.formErrors':
    '{count, plural, one {One field needs your attention.} other {# fields need your attention.}}',

  // Errors (problem+json codes the UI explains in its own words)
  'error.title': 'Something went wrong',
  'error.generic': 'That did not work. Your entries are still here.',
  'error.NETWORK_ERROR': 'The server cannot be reached. Check the connection and try again.',
  'error.UNAUTHENTICATED': 'Your session has ended. Please log in again.',
  'error.CSRF_FAILED': 'The page was open for a long time. Please try again.',
  'error.NOT_FOUND': 'This could not be found. It may have been deleted.',
  'error.RATE_LIMITED': 'Too many attempts. Wait a moment and try again.',
  'error.PAYLOAD_TOO_LARGE': 'That is too large to upload.',
  'error.VALIDATION_FAILED': 'Some fields need your attention.',
  'error.READING_INVALID': 'Some of the reading does not fit the deck or spread.',
  'error.REVISION_CONFLICT':
    'This reading changed elsewhere since you opened it. Reload to see the latest version.',
  'error.RESPONSE_INVALID': 'The server sent something unexpected.',
  'error.SERVICE_UNAVAILABLE': 'The server is not ready yet. Try again in a moment.',
  'error.OUTCOME_UNKNOWN':
    'The connection to the database was lost while saving. The change may or may not have been saved: check before you try again.',
  'error.INTERNAL': 'The server had a problem. Try again in a moment.',
  'error.CONSENT_REQUIRED':
    'Someone named in this reading has not agreed to be shared with a model.',
  'error.INTERPRETATION_IMMUTABLE':
    'A pasted or received interpretation keeps its text as received. You can rate it or remove it.',
  'error.UNSUPPORTED_MEDIA_TYPE': 'That file type is not supported.',
  'error.REFERENCE_INVALID': 'Something this refers to no longer exists. Reload and try again.',
  'error.PLACEHOLDER_NAME_TAKEN':
    'Another entry in this file already has that name. Give each placeholder a name of its own.',
  'error.TRANSFER_INVALID':
    'This is not a file made by "Export for another instance", or it is damaged. Export the entry again and choose that option.',
  'error.TRANSFER_BLOCKED':
    'The import cannot go ahead yet. Settle the points marked in the check, then check again.',
  'error.IMPORT_BUSY': 'Another import is running on this server. Try again in a minute.',
  'error.READING_NOT_DELETED': 'Move the reading to the trash before deleting it forever.',
  'error.ENTITY_NOT_DELETED': 'Move the entry to the trash before deleting it forever.',
  'error.ENTITY_IN_USE':
    'This entry is still the querent or reader of a reading. Change that reading first.',
  'error.PSEUDONYM_TAKEN': 'Another entry already uses this pseudonym.',
  'error.PURGE_CONFIRMATION_MISMATCH': 'The short id you typed does not match.',
  'error.PACK_INVALID': 'The pack did not pass validation.',
  'error.PACK_CONFLICT': 'A pack with this id is already installed.',
  'error.PACK_ALREADY_INSTALLED': 'This pack version is already installed.',
  // Diagram packs (CP phase 3). The refusal of a picture names one reason; each has its own sentence (`errorMessage` picks it).
  'error.DIAGRAM_PACK_UNKNOWN': 'The diagram pack for this picture is not available.',
  'error.DIAGRAM_PACK_UNKNOWN.not_installed':
    'The diagram pack for this picture is not installed any more.',
  'error.DIAGRAM_PACK_UNKNOWN.disabled': 'The diagram pack for this picture is switched off.',
  'error.DIAGRAM_PACK_UNKNOWN.invalid':
    'The diagram pack for this picture does not pass the checks of this version, so it cannot draw.',
  'error.DIAGRAM_PACK_UNKNOWN.incompatible':
    'The diagram pack for this picture was written for another version of this chart’s data.',
  'error.DIAGRAM_ACK_REQUIRED':
    'Confirm that you have the right to use and store this diagram pack before importing it.',
  'error.SETUP_ALREADY_DONE': 'Seshatlas is already set up. Log in instead.',
  'error.SETUP_CODE_INVALID':
    'That setup code was not accepted. Copy it again from the server log.',
  'error.OAUTH_REQUEST_CLOSED': 'This connection request has expired or was already decided.',
  'error.INTERPRETATION_NOT_PENDING': 'This interpretation is no longer waiting for you.',
  'error.PERMISSION_REQUEST_CLOSED': 'This permission request was already answered.',
  'error.MCP_LOCKED_BY_OPERATOR':
    'The operator of this server has fixed the MCP switch with SESHATLAS_MCP_ENABLED, so it cannot be changed here.',
  'error.ADMIN_ONLY': 'Only an administrator can do this.',
  'error.LAST_ADMIN':
    'There must always be one active administrator. Make someone else an administrator first.',
  'error.USERNAME_INVALID':
    'A username has 3 to 32 characters: a to z, 0 to 9, dot, dash and underscore.',
  'error.USERNAME_TAKEN': 'Another account already uses this username. Choose a different one.',
  'error.INVITE_INVALID':
    'This invitation link is not valid. It may have been used, may have expired, or may have been withdrawn. Ask for a new one.',
  'error.MAX_USERS_REACHED':
    'This server already has as many people as it is set up for. The person who runs it can raise the limit.',
  'error.STEP_UP_REQUIRED': 'Enter your passphrase again to confirm this change.',
  'error.APP_FOREIGN_USER':
    'This app was added by another account on this server. Add the app again from your own account.',
  'error.QUOTA_EXCEEDED':
    'Your attachment storage is full. Delete some attachments, or ask the person who runs this server for more room.',
  'error.DISK_LOW':
    'The server is almost out of disk space, so it is not taking uploads for now. The person who runs it needs to free some space.',
  'error.EXPORT_TOO_LARGE':
    'Your photos take too much room for one download. Ask the person who runs this server to export your data with seshatctl.',
  'error.NOT_IMPLEMENTED': 'This is not available yet.',
  'error.NOT_A_CLIENT': 'This is only for people marked as clients.',
  'error.METHOD_NOT_ALLOWED': 'This is not allowed here. Reload the page and try again.',
  'error.BAD_REQUEST': 'The server could not read that request. Reload the page and try again.',
  'error.SETUP_REQUIRED': 'Seshatlas is not set up yet. Reload the page to set it up.',
  'error.code': 'Code: {code}',

  // Components
  'toast.region': 'Notifications',
  'dialog.close': 'Close dialog',
  'combobox.noResults': 'Nothing matches “{query}”',
  'combobox.results': '{count, plural, =0 {No results} one {# result} other {# results}}',
  'tabs.label': 'Sections',
  'skeleton.loading': 'Loading',
  'empty.default': 'Nothing here yet.',
  'chip.remove': 'Remove {label}',
  'select.placeholder': 'Choose…',

  'shortcuts.title': 'Keyboard shortcuts',
  'shortcuts.intro': 'Shortcuts work when you are not typing in a field.',
  'shortcuts.search': 'Search',
  'shortcuts.newReading': 'New reading',
  'shortcuts.flip': 'Flip the current card (upright or reversed)',
  'shortcuts.rotate': 'Turn the current card 5 degrees',
  'shortcuts.rotateFine': 'Turn 1 degree',
  'shortcuts.assign': 'Place the highlighted card',
  'shortcuts.help': 'Show this help',
  'shortcuts.escape': 'Close a dialog or the card list',
  'shortcuts.save': 'Save the reading (also while typing)',

  'theme.label': 'Theme',
  'theme.auto': 'Match the system',
  'theme.light': 'Paper (light)',
  'theme.dark': 'Ink (dark)',

  // Beginner mode (ADR-0078): the header toggle and its announcement. The (i) texts are in the `help` area.
  'beginner.label': 'Beginner mode',
  'beginner.on': 'Beginner mode on',
  'beginner.off': 'Beginner mode off',
  'locale.label': 'Language',
  'locale.en': 'English',
  'locale.zh-CN': '简体中文',
  'locale.zh-TW': '繁體中文',

  'llm.badge': 'Written by a model',
  'llm.badgeNamed': 'Written by {model}',
  'human.badge': 'Written by you',
  'judgement.own': 'Your own judgement',

  'mention.help': 'Type @ to mention a person or thing from your diary.',
  'mention.list': 'People and things',
  'mention.results':
    '{count, plural, one {# match} other {# matches}}. Up and down arrows to choose, Enter to insert.',
  'mention.none': 'No one in your diary matches “{query}”.',
  'mention.added': 'Mentioned {name}.',
  'mention.removed': 'No longer mentioned: {name}.',
  'mention.stillInText':
    '“@{name}” is still in the text, so it is linked again when you save. Remove it there to unlink.',
  'mention.gone': 'Deleted entry',
  'mention.chips': 'Mentioned',
  'mention.add': 'Mention someone',
  'mention.pick': 'Find a person or thing',
  'mention.type.person': 'Person',
  'mention.type.property': 'Property',
  'mention.type.project': 'Project',
  'mention.type.pet': 'Pet',
  'mention.type.event': 'Event',
  'mention.type.organization': 'Organisation',
  'mention.type.other': 'Other',
} satisfies Record<string, string>;
