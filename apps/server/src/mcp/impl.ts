// Types shared by the tool implementations: the parsed arguments of a tool, taken from its spec.
import type { TOOLS, ToolName } from '@seshatlas/mcp';
import type { z } from 'zod';

export type Args<N extends ToolName> = z.output<
  Extract<(typeof TOOLS)[number], { name: N }>['input']
>;
