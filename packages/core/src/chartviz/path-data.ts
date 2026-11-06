// The closed grammar of path data (`d`) that a chart may carry: the commands M L H V C S Q T A Z (absolute or
// relative) followed by plain decimal numbers, nothing else (no exponents, no units). Arc flags are the numbers 0
// and 1 written as separate tokens. Limits: 400 segments, 4 KB. Used for our own glyphs and for every `path` node
// the serializer prints, so a pack or style can never smuggle anything but geometry into a file (ADR-0064).

export const MAX_PATH_SEGMENTS = 400;
export const MAX_PATH_BYTES = 4096;

const ARITY: Readonly<Record<string, number>> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

type Group = { cmd: string; args: number[] };

// UTF-8 length without Buffer (this file is browser-safe).
const byteLength = (s: string) => new TextEncoder().encode(s).length;

const TOKEN = /[\s,]*(?:([MLHVCSQTAZmlhvcsqtaz])|(-?(?:\d+\.?\d*|\.\d+)))/y;

/** The path split into one group per segment, or the reason it is not in the grammar. */
export function parsePathData(d: string): { groups: Group[] } | { problem: string } {
  if (byteLength(d) > MAX_PATH_BYTES) return { problem: 'path data is longer than 4 KB' };
  const groups: Group[] = [];
  let cmd = '';
  let nums: number[] = [];
  let segments = 0;
  const close = (): string | null => {
    if (!cmd) return null;
    const n = ARITY[cmd.toUpperCase()] as number;
    if (n === 0 ? nums.length > 0 : nums.length === 0 || nums.length % n !== 0)
      return `wrong number of values for ${cmd}`;
    const per = n === 0 ? 1 : nums.length / n;
    segments += per;
    if (cmd.toUpperCase() === 'A')
      for (let i = 0; i < nums.length; i += 7)
        if (![0, 1].includes(nums[i + 3] as number) || ![0, 1].includes(nums[i + 4] as number))
          return 'an arc flag is not 0 or 1';
    groups.push({ cmd, args: nums });
    return null;
  };
  let at = 0;
  for (;;) {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(d);
    if (!m) break;
    at = TOKEN.lastIndex;
    if (m[1]) {
      const bad = close();
      if (bad) return { problem: bad };
      cmd = m[1];
      nums = [];
    } else {
      if (!cmd) return { problem: 'path data must start with a command' };
      const v = Number(m[2]);
      if (!Number.isFinite(v)) return { problem: 'a number is not finite' };
      nums.push(v);
    }
  }
  if (d.slice(at).trim() !== '') return { problem: `unexpected character at ${at}` };
  const bad = close();
  if (bad) return { problem: bad };
  if (groups.length === 0) return { problem: 'path data is empty' };
  if ((groups[0] as Group).cmd !== 'M') return { problem: 'path data must start with M' };
  if (segments > MAX_PATH_SEGMENTS) return { problem: 'path data has more than 400 segments' };
  return { groups };
}

/** Null when `d` is in the grammar, else a short reason (never echoes the input). */
export function pathDataProblem(d: string): string | null {
  const r = parsePathData(d);
  return 'problem' in r ? r.problem : null;
}

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;

/** `d` scaled by `scale` and moved by (dx, dy), numbers rounded to 2 decimals. Relative commands only scale. */
export function transformPathData(d: string, scale: number, dx: number, dy: number): string {
  const r = parsePathData(d);
  if ('problem' in r) throw new Error(`invalid path data: ${r.problem}`);
  return r.groups
    .map(({ cmd, args }) => {
      const abs = cmd === cmd.toUpperCase();
      const out = args.map((v, i) => {
        const k = cmd.toUpperCase();
        if (k === 'A') {
          const j = i % 7;
          if (j < 2) return v * scale;
          if (j < 5) return v;
          return abs ? v * scale + (j === 5 ? dx : dy) : v * scale;
        }
        if (k === 'H') return abs ? v * scale + dx : v * scale;
        if (k === 'V') return abs ? v * scale + dy : v * scale;
        return abs ? v * scale + (i % 2 === 0 ? dx : dy) : v * scale;
      });
      return cmd + out.map((v) => round2(v)).join(' ');
    })
    .join('');
}
