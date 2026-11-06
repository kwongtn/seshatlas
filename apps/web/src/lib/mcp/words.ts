// Sentences about permissions and refused calls, built from the catalogs. Untrusted text (an app's name,
// a tool name from the wire) goes through `plainName`, and a name inside a sentence is isolated.
import { i18n, t } from '../i18n/index.svelte.js';
import { scopeKey } from './scopes.js';
import { plainName } from './text.js';

/** "Your readings, People and things and Statistics" in the interface language. */
export function scopeList(scopes: readonly string[]): string {
  const labels = scopes.map((s) => t('mcp.scope.label', { scope: scopeKey(s) }));
  return new Intl.ListFormat(i18n.locale, { style: 'short', type: 'conjunction' }).format(labels);
}

/**
 * A name placed inside a sentence of a Dialog title or toast: wrapped in a bidi isolate so a right-to-left
 * name cannot reorder the words around it (on the page itself the name sits in `<bdi>`).
 */
export const isolate = (name: string): string => `⁨${name}⁩`;

/**
 * What a refused call tried to do, as the end of "... tried to <this>". `tool` is a tool name, `resource:<name>`
 * or `prompt:<id>` of this server; an unknown one is named plainly rather than guessed at.
 */
export function actionOf(tool: string): string {
  if (tool.startsWith('prompt:'))
    return t('mcp.tool.prompt', { name: plainName(tool.slice(7), 60) });
  if (tool.startsWith('resource:')) return t('mcp.tool.resource', { kind: tool.slice(9) });
  return t('mcp.tool.sentence', { tool, name: plainName(tool, 60) });
}

/**
 * The coarse network an app registered from, in words: "Unknown" when it was not recorded, "This computer" for the
 * loopback network, else "Network 203.0.113.0/24". A hint for the owner, never an address and never proof (ADR-0035).
 */
export function networkLabel(from: string | null | undefined): string {
  if (!from) return t('mcp.from.unknown');
  const own = from === '127.0.0.0/24' || from === '0:0:0::/48';
  return t(own ? 'mcp.from.thisComputer' : 'mcp.from.network', { network: from });
}
