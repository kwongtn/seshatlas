// ICU MessageFormat subset (ADR-0006): `{name}`, `{n, number}`, `{n, plural, =0 {…} one {…} other {…}}`
// with `#`, and `{x, select, a {…} other {…}}`, nested. `'{'` quotes a literal brace. Interpreted, never
// compiled (no eval, so it runs under the strict CSP). Messages are parsed once and cached.

export type Params = Readonly<Record<string, string | number>>;

type Node =
  | string
  | { t: 'arg'; name: string; style?: 'number' }
  | { t: 'pound' }
  | { t: 'plural' | 'select'; name: string; options: Record<string, Node[]> };

class Parser {
  i = 0;
  constructor(readonly src: string) {}

  fail(msg: string): never {
    throw new SyntaxError(`${msg} at ${this.i} in "${this.src}"`);
  }

  /** Text and placeholders until `}` (inside a branch) or the end. */
  nodes(inPlural: boolean): Node[] {
    const out: Node[] = [];
    let text = '';
    const flush = () => {
      if (text) out.push(text);
      text = '';
    };
    while (this.i < this.src.length) {
      const ch = this.src[this.i] as string;
      if (ch === '}') break;
      if (ch === "'" && this.src[this.i + 1] === "'") {
        text += "'";
        this.i += 2;
      } else if (ch === "'" && /[{}#]/.test(this.src[this.i + 1] ?? '')) {
        const end = this.src.indexOf("'", this.i + 1);
        if (end < 0) this.fail('Unclosed quote');
        text += this.src.slice(this.i + 1, end);
        this.i = end + 1;
      } else if (ch === '#' && inPlural) {
        flush();
        out.push({ t: 'pound' });
        this.i++;
      } else if (ch === '{') {
        flush();
        out.push(this.placeholder());
      } else {
        text += ch;
        this.i++;
      }
    }
    flush();
    return out;
  }

  word(): string {
    const m = /^\s*([\w=.-]+)\s*/.exec(this.src.slice(this.i));
    if (!m) this.fail('Expected a name');
    this.i += m[0].length;
    return m[1] as string;
  }

  placeholder(): Node {
    this.i++; // {
    const name = this.word();
    if (this.src[this.i] === '}') {
      this.i++;
      return { t: 'arg', name };
    }
    if (this.src[this.i] !== ',') this.fail('Expected , or }');
    this.i++;
    const type = this.word();
    if (type === 'number') {
      if (this.src[this.i] !== '}') this.fail('Expected }');
      this.i++;
      return { t: 'arg', name, style: 'number' };
    }
    if (type !== 'plural' && type !== 'select') this.fail(`Unsupported type ${type}`);
    if (this.src[this.i] !== ',') this.fail('Expected ,');
    this.i++;
    const options: Record<string, Node[]> = {};
    for (;;) {
      while (/\s/.test(this.src[this.i] ?? '')) this.i++;
      if (this.src[this.i] === '}') break;
      const key = this.word();
      if (this.src[this.i] !== '{') this.fail('Expected {');
      this.i++;
      options[key] = this.nodes(type === 'plural');
      if (this.src[this.i] !== '}') this.fail('Unclosed branch');
      this.i++;
    }
    this.i++;
    if (!options.other) this.fail(`${type} needs an "other" branch`);
    return { t: type, name, options };
  }
}

const cache = new Map<string, Node[]>();

export function parseMessage(src: string): Node[] {
  let nodes = cache.get(src);
  if (!nodes) {
    const p = new Parser(src);
    nodes = p.nodes(false);
    if (p.i < src.length) p.fail('Unexpected }');
    cache.set(src, nodes);
  }
  return nodes;
}

/** Argument names a message uses (for the catalog parity test). */
export function messageArgs(src: string): string[] {
  const names = new Set<string>();
  const walk = (nodes: Node[]) => {
    for (const n of nodes) {
      if (typeof n === 'string' || n.t === 'pound') continue;
      names.add(n.name);
      if (n.t !== 'arg') for (const branch of Object.values(n.options)) walk(branch);
    }
  };
  walk(parseMessage(src));
  return [...names].sort();
}

const plurals = new Map<string, Intl.PluralRules>();
const numbers = new Map<string, Intl.NumberFormat>();
const memo = <T>(m: Map<string, T>, key: string, make: () => T): T => {
  const hit = m.get(key);
  if (hit) return hit;
  const v = make();
  m.set(key, v);
  return v;
};

export function formatMessage(src: string, params: Params = {}, locale = 'en'): string {
  const num = (n: number) => memo(numbers, locale, () => new Intl.NumberFormat(locale)).format(n);
  const render = (nodes: Node[], pound?: number): string => {
    let out = '';
    for (const n of nodes) {
      if (typeof n === 'string') out += n;
      else if (n.t === 'pound') out += pound === undefined ? '#' : num(pound);
      else {
        const v = params[n.name];
        if (n.t === 'arg') {
          out +=
            v === undefined
              ? `{${n.name}}`
              : n.style === 'number' || typeof v === 'number'
                ? num(Number(v))
                : v;
        } else if (n.t === 'plural') {
          const count = Number(v ?? 0);
          const rule = memo(plurals, locale, () => new Intl.PluralRules(locale)).select(count);
          out += render(
            n.options[`=${count}`] ?? n.options[rule] ?? (n.options.other as Node[]),
            count,
          );
        } else {
          out += render(n.options[String(v)] ?? (n.options.other as Node[]), pound);
        }
      }
    }
    return out;
  };
  return render(parseMessage(src));
}
