// seshatctl: the Seshatlas command line: `pack validate`, `export mirror`, `import mirror`, `backup`, `users`, `db`.
import { Command, CommanderError } from 'commander';
import { addDataCommands } from './data.js';
import { addDbCommands } from './db.js';
import { addUsersCommands } from './users.js';
import { EXIT, exitCode, formatReport, validatePath } from './validate.js';

export function program(): Command {
  const cli = new Command('seshatctl')
    .description('Seshatlas command line. Records what you drew; never draws.')
    .exitOverride()
    .showHelpAfterError();
  const pack = cli.command('pack').description('work with packs (SPEC §6)');
  pack
    .command('validate')
    .description(
      'validate a pack directory, .zip, or single manifest; exit 0 ok, 1 warnings only, 2 errors',
    )
    .argument('<path>', 'pack directory, .zip file, or manifest .yaml')
    .option('--json', 'print a machine-readable report')
    .option(
      '--golden <folder>',
      'diagram packs: draw each sample and compare it with <sample>.svg (and <sample>.dark.svg, <sample>.print.svg) in this folder; kept outside the pack, which may not hold SVG',
    )
    .action(async (path: string, opts: { json?: boolean; golden?: string }) => {
      const report = await validatePath(
        path,
        opts.golden === undefined ? {} : { golden: opts.golden },
      );
      if (opts.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      else
        process.stdout.write(
          formatReport(report, Boolean(process.stdout.isTTY) && !process.env.NO_COLOR),
        );
      process.exitCode = exitCode(report);
    });
  addDataCommands(cli);
  addUsersCommands(cli);
  addDbCommands(cli);
  return cli;
}

export async function main(argv: readonly string[]): Promise<number> {
  try {
    await program().parseAsync([...argv], { from: 'user' });
    return Number(process.exitCode ?? EXIT.ok);
  } catch (e) {
    // Usage errors exit 2 so they can never read as "warnings only" (1).
    if (e instanceof CommanderError) return e.exitCode === 0 ? EXIT.ok : EXIT.errors;
    process.stderr.write(`seshatctl: ${(e as Error).message}\n`);
    return EXIT.errors;
  }
}

process.exitCode = await main(process.argv.slice(2));
