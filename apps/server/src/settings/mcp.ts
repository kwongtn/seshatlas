// Is MCP on? Decided at request time, never at boot (ADR-0029), at two levels (MU.4, ADR-0116):
//  1. the INSTANCE: the operator's `SESHATLAS_MCP_ENABLED` wins in either direction; without it `instance_settings.mcp_available`
//     (an administrator's switch) decides, and an instance nobody has decided about is off. Discovery, registration, authorize
//     and `/mcp` itself answer only while this level is on.
//  2. the ACCOUNT: each person's own switch (a column of their settings row, written only by `PUT /api/me/mcp`; a whole-document
//     `PUT /api/settings` cannot flip it). It is checked once the caller is known: after the bearer is verified, and in the
//     consent flow for the signed-in person. An account that has not switched it on meets what an off server gives.
// An explicit operator value is the whole answer for both levels: it locks the switches (decision 11), so an operator who forces
// MCP on does not leave every account at its default of off, and one who forces it off cannot be overruled by a person.
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { settings } from '../db/schema.js';
import { instanceDoc } from './instance.js';

export interface McpState {
  /** What happens for the asker: the instance level alone when no account is named, else both levels (or the operator's value). */
  enabled: boolean;
  source: 'setting' | 'operator';
  locked_by_operator: boolean;
  /** The instance level (the operator's value, else the administrator's switch). */
  instance: boolean;
  /** The named account's own switch as stored; false when no account is named. */
  personal: boolean;
}

/** The administrator's instance switch as stored, whatever the operator says. Null: nobody has decided, which is off. */
export async function storedInstanceMcp(app: AppContext): Promise<boolean> {
  return (await instanceDoc(app)).mcp_available === true;
}

/** One account's own switch as stored, whatever the operator or the instance say. */
export async function storedMcpEnabled(app: AppContext, userId: string): Promise<boolean> {
  return (
    (
      await app.db.row(
        app.db
          .select({ on: settings.mcp_enabled })
          .from(settings)
          .where(eq(settings.user_id, userId)),
      )
    )?.on === true
  );
}

export async function setStoredMcpEnabled(
  db: Exec,
  userId: string,
  enabled: boolean,
): Promise<void> {
  await db.exec(
    db.update(settings).set({ mcp_enabled: enabled }).where(eq(settings.user_id, userId)),
  );
}

/** `userId` names the asker for the account level; leave it out for what only the instance decides (discovery, authorize). */
export async function mcpState(app: AppContext, userId?: string): Promise<McpState> {
  const personal = userId === undefined ? false : await storedMcpEnabled(app, userId);
  const operator = app.config.mcp.enabledOverride;
  if (operator !== undefined)
    return {
      enabled: operator,
      source: 'operator',
      locked_by_operator: true,
      instance: operator,
      personal,
    };
  const instance = await storedInstanceMcp(app);
  return {
    enabled: userId === undefined ? instance : instance && personal,
    source: 'setting',
    locked_by_operator: false,
    instance,
    personal,
  };
}
