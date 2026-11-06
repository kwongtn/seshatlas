// Environment -> bridge settings, with the checks that keep the token off the wire in the clear.
// Pure: main.ts injects the environment and the file reader. Messages never contain the token.

export class ConfigError extends Error {}

export interface BridgeConfig {
  url: string;
  token: string;
  warnings: string[];
}

export interface ConfigInput {
  env: Record<string, string | undefined>;
  home: string;
  /** Returns the file text, or undefined when the file does not exist. */
  readFile: (path: string) => string | undefined;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const TOKEN_SHAPE = /^sl[a-z]_[A-Za-z0-9_-]{20,}$/;

export const USAGE = `seshatlas-mcp: MCP stdio bridge to a Seshatlas server

Usage: seshatlas-mcp [--help] [--version]

Environment:
  SESHATLAS_URL             Server base URL (default http://localhost:8787)
  SESHATLAS_TOKEN           Local token from Seshatlas > Connected apps
  SESHATLAS_TOKEN_FILE      File whose first line is the token (used when SESHATLAS_TOKEN is unset)
                            Default file: ~/.config/seshatlas/token
  SESHATLAS_ALLOW_INSECURE  1 = allow sending the token over plain http to a non-local host

Claude Desktop (claude_desktop_config.json):
  {"mcpServers":{"seshatlas":{"command":"seshatlas-mcp"}}}
Claude Code:
  claude mcp add seshatlas -e SESHATLAS_URL=http://localhost:8787 -e SESHATLAS_TOKEN=... -- seshatlas-mcp

Exit codes: 0 clean end, 78 configuration error (one line on stderr).
`;

function readToken({ env, home, readFile }: ConfigInput): string {
  const direct = env.SESHATLAS_TOKEN?.trim();
  if (direct) return direct;
  const explicit = env.SESHATLAS_TOKEN_FILE;
  const path = explicit || `${home}/.config/seshatlas/token`;
  let text: string | undefined;
  try {
    text = readFile(path);
  } catch {
    throw new ConfigError(`Cannot read the token file ${path}.`);
  }
  if (text === undefined && explicit)
    throw new ConfigError(`The token file ${path} does not exist.`);
  const token = text?.split(/\r?\n/, 1)[0]?.trim();
  if (!token) {
    throw new ConfigError(
      'No token. Set SESHATLAS_TOKEN or SESHATLAS_TOKEN_FILE (create one in Seshatlas > Connected apps).',
    );
  }
  return token;
}

export function resolveConfig(input: ConfigInput): BridgeConfig {
  const rawUrl = input.env.SESHATLAS_URL?.trim() || 'http://localhost:8787';
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ConfigError('SESHATLAS_URL is not a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ConfigError('SESHATLAS_URL must start with http:// or https://.');
  }
  if (url.username || url.password) {
    throw new ConfigError('SESHATLAS_URL must not contain a user name or password.');
  }
  const token = readToken(input);
  if (/\s/.test(token)) throw new ConfigError('The token must not contain whitespace.');
  if (
    url.protocol === 'http:' &&
    !LOOPBACK.has(url.hostname) &&
    input.env.SESHATLAS_ALLOW_INSECURE !== '1'
  ) {
    throw new ConfigError(
      `Refusing to send the token over plain http to ${url.host}. Use https, or set SESHATLAS_ALLOW_INSECURE=1.`,
    );
  }
  const warnings = TOKEN_SHAPE.test(token)
    ? []
    : [
        'The token does not look like a Seshatlas token (expected sl?_ followed by 20+ characters).',
      ];
  return { url: rawUrl.replace(/\/+$/, ''), token, warnings };
}
