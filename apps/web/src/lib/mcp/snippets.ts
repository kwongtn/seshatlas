// Ready-to-paste client configuration for a local token (docs/MCP-CLIENTS.md, "Local clients with a token").
// The path to the bridge is the one thing this page cannot know.
export const BRIDGE_PATH = '/absolute/path/to/seshatlas/packages/mcp/dist/seshatlas-mcp.js';
export const BUILD_COMMAND = 'corepack pnpm --filter @seshatlas/mcp build';

/** The server's origin as the bridge wants it (`SESHATLAS_URL`): the MCP address without `/mcp`. */
export function serverUrl(endpoint: string | null, fallback = window.location.origin): string {
  try {
    return new URL(endpoint ?? fallback).origin;
  } catch {
    return fallback;
  }
}

export function desktopConfig(url: string, token: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        seshatlas: {
          command: 'node',
          args: [BRIDGE_PATH],
          env: { SESHATLAS_URL: url, SESHATLAS_TOKEN: token },
        },
      },
    },
    null,
    2,
  );
}

export function codeCommand(url: string, token: string): string {
  return `claude mcp add --transport stdio --env SESHATLAS_URL=${url} --env SESHATLAS_TOKEN=${token} \\\n  seshatlas -- node ${BRIDGE_PATH}`;
}
