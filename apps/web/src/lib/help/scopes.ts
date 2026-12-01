// The name of a guide scope for a heading. The built-in scopes have a name in the catalog; a scope a guide author made up shows as written.
import type { MessageKey } from '../i18n/catalogs.js';
import { t } from '../i18n/index.svelte.js';

const NAMED = [
  'app',
  'tarot',
  'lenormand',
  'runes',
  'playing-cards',
  'iching',
  'ziwei',
  'bazi',
  'western-astrology',
  'spreads',
  'mesoamerican',
  'feng-shui',
  'vedic',
  'numerology',
  'hebrew',
  'kp',
  'human-design',
];

export function scopeName(scope: string): string {
  return NAMED.includes(scope) ? t(`settings.packs.guides.scope.${scope}` as MessageKey) : scope;
}
