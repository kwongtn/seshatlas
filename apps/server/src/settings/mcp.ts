// Is MCP on? Decided at request time, never at boot (ADR-0029): the operator's `SESHATLAS_MCP_ENABLED` wins
// in either direction; without it the owner's switch decides, and that is off until the owner turns it on.
// The switch is a column of the settings row, written only by `PUT /api/mcp/enabled` (a whole-document
// `PUT /api/settings` cannot flip it). Before setup there is no row, so MCP is off.
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/open.js';
import { settings } from '../db/schema.js';

export interface McpState {
  enabled: boolean;
  source: 'setting' | 'operator';
  locked_by_operator: boolean;
}

/** The owner's switch, whatever the operator says. */
export function storedMcpEnabled(app: AppContext): boolean {
  // scope: single-user assumption, MU.3: mcpState reads the first settings row
  return app.db.select({ on: settings.mcp_enabled }).from(settings).limit(1).get()?.on === true;
}

export function setStoredMcpEnabled(db: Exec, userId: string, enabled: boolean): void {
  db.update(settings).set({ mcp_enabled: enabled }).where(eq(settings.user_id, userId)).run();
}

export function mcpState(app: AppContext): McpState {
  const operator = app.config.mcp.enabledOverride;
  if (operator !== undefined)
    return { enabled: operator, source: 'operator', locked_by_operator: true };
  return { enabled: storedMcpEnabled(app), source: 'setting', locked_by_operator: false };
}
