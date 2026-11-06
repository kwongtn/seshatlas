// Redaction profiles, the consent gate and outbound text redaction (SPEC §10.5). Owner: LLM-core.
export {
  folded,
  isCaseSensitiveTerm,
  MIN_TERM_LENGTH,
  type NameTerm,
  nameReplacer,
  termBody,
} from './names.js';
export { EMAIL_PLACEHOLDER, PHONE_PLACEHOLDER, stripEmails, stripPhones } from './patterns.js';
export { entityFloor, mayExport, resolveProfile, strictestProfile } from './profile.js';
export { createRedactor, pseudonymOf, type Redactor, roleWord } from './redactor.js';
export type {
  ConsentRefusal,
  ProfileResolution,
  RedactableBirth,
  RedactableEntity,
  RedactableEntityType,
  RedactableStory,
  RedactedBirth,
  RedactionOptions,
} from './types.js';
