// Bin entry of `seshatlas-mcp` (the build adds the shebang). The only file that touches process globals.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import pkg from '../package.json' with { type: 'json' };
import { runBridge } from './bridge.js';
import { ConfigError, resolveConfig, USAGE } from './config.js';

const say = (msg: string) => process.stderr.write(`seshatlas-mcp: ${msg}\n`);

function readIfExists(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (args.includes('--version') || args.includes('-v')) {
    process.stdout.write(`${pkg.version}\n`);
    return 0;
  }
  let config: ReturnType<typeof resolveConfig>;
  try {
    config = resolveConfig({ env: process.env, home: homedir(), readFile: readIfExists });
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    say(err.message);
    return 78;
  }
  for (const warning of config.warnings) say(warning);

  const controller = new AbortController();
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => controller.abort());
  await runBridge({
    url: config.url,
    token: config.token,
    input: process.stdin,
    output: process.stdout,
    log: say,
    userAgent: `seshatlas-mcp/${pkg.version}`,
    signal: controller.signal,
  });
  process.stdin.destroy(); // an aborted run leaves stdin open, which would keep the process alive
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    say(`unexpected error (${err instanceof Error ? err.name : 'unknown'}).`);
    process.exitCode = 1;
  },
);
