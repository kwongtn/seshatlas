// M4.1 helpers (MCP switch, minimal default permissions, permission requests): the connector side of the
// conversation, played over plain HTTP, and the one thing the browser has to do for the owner: the consent screen.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { authorizeUrl, exchange, pkce, register, type Tokens } from './m4.js';

/** The part of `GET /api/mcp/status` the specs read (the e2e package does not depend on the contract). */
export interface McpStatusView {
  enabled: boolean;
  source?: string;
  locked_by_operator?: boolean;
  default_scopes?: string[];
  scopes: { scope: string; risk?: string }[];
}

/** The part of a permission request the specs read. */
export interface PermissionRequestRow {
  status: string;
  muted_until: string | null;
}

/** What the screens call each permission (English), by id. UI wording, not a list of defaults. */
export const LABEL: Record<string, string> = {
  'packs:read': 'Decks, spreads and card meanings',
  'readings:read': 'Your readings',
  'context:read': 'Calendar and sky facts',
  'stats:read': 'Statistics',
  'entities:read': 'People and things',
  'entities:read_sensitive': 'Private details of people',
  'interpretations:write': 'Propose interpretations',
};

/** A tool call over /mcp that keeps the status and the challenge header (m4's `callTool` drops them). */
export async function mcpCall(
  origin: string,
  token: string,
  name: string,
  args: Record<string, unknown> = {},
) {
  const res = await fetch(`${origin}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  return {
    status: res.status,
    www: res.headers.get('www-authenticate') ?? '',
    text: await res.text(),
  };
}

/** Tools that each need one scope. The test picks one the server's default set does NOT cover. */
const PROBES = [
  { tool: 'search_readings', args: {}, scope: 'readings:read', words: 'search your readings' },
  {
    tool: 'get_statistics',
    args: {},
    scope: 'stats:read',
    words: 'read statistics about your readings',
  },
  {
    tool: 'list_entities',
    args: {},
    scope: 'entities:read',
    words: 'list the people and things you keep',
  },
] as const;

export function probeFor(defaults: readonly string[]) {
  const probe = PROBES.find((p) => !defaults.includes(p.scope));
  if (!probe) throw new Error('every probe tool is covered by the default scopes');
  return probe;
}

/** The connector's callback is not a real server: answer it, so the browser has somewhere to land. */
export async function answerCallback(page: Page) {
  await page.route('http://localhost:7777/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>cb</title>',
    }),
  );
}

/**
 * One authorization: the connector sends the owner's browser to /oauth/authorize, `decide` plays the owner on the
 * consent screen (it must press Approve or Deny), the connector exchanges the code. Returns the tokens.
 */
export async function authorize(
  page: Page,
  origin: string,
  clientId: string,
  opts: { scope?: string; decide: (page: Page) => Promise<void> },
): Promise<Tokens> {
  const { verifier, challenge } = pkce();
  await page.goto(
    authorizeUrl(origin, clientId, challenge, opts.scope ? { scope: opts.scope } : {}),
  );
  await expect(page).toHaveURL(/\/oauth\/consent\?request=/);
  await expect(page.getByRole('heading', { level: 1, name: 'Connect an app' })).toBeVisible();
  await opts.decide(page);
  await page.waitForURL(/^http:\/\/localhost:7777\/callback\?/);
  const code = new URL(page.url()).searchParams.get('code') as string;
  expect(code).toBeTruthy();
  const res = await exchange(origin, clientId, code, verifier);
  expect(res.status, await res.clone().text()).toBe(200);
  return (await res.json()) as Tokens;
}

/** Registers an app and authorizes it once. */
export async function connect(
  page: Page,
  origin: string,
  name: string,
  opts: { scope?: string; decide: (page: Page) => Promise<void> },
) {
  const clientId = await register(origin, name);
  return { clientId, tokens: await authorize(page, origin, clientId, opts) };
}

/** The scopes ticked on the consent screen, by their English labels. */
export async function tickedOnConsent(page: Page): Promise<string[]> {
  const out: string[] = [];
  for (const box of await page.locator('form input[type=checkbox]').all()) {
    if (!(await box.isChecked())) continue;
    const label = page.locator(`label[for="${await box.getAttribute('id')}"]`);
    out.push(((await label.textContent()) ?? '').trim());
  }
  return out;
}

// ---- accessibility helpers shared by the M4.1 specs ----

/** Serious and critical WCAG 2.x A/AA findings, as readable lines. */
export async function serious(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} -> ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    );
}

/** The page has its heading and no skeleton left. */
export async function settled(page: Page) {
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.locator('.sk')).toHaveCount(0);
}
