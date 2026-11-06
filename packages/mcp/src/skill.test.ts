import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const packageCopy = readFileSync(
  fileURLToPath(new URL('../skill/SKILL.md', import.meta.url)),
  'utf8',
);
const repoCopy = readFileSync(root('skills/seshatlas/SKILL.md'), 'utf8');

describe('SKILL.md', () => {
  it('has the same bytes in packages/mcp/skill and skills/seshatlas', () => {
    expect(Buffer.from(packageCopy).equals(Buffer.from(repoCopy))).toBe(true);
  });

  it('has the frontmatter, ends with one newline and keeps the safety rules', () => {
    expect(repoCopy.startsWith('---\nname: seshatlas\n')).toBe(true);
    expect(repoCopy).toMatch(/[^\n]\n$/);
    expect(repoCopy).toContain('add_interpretation');
    expect(repoCopy).toContain('pending');
    expect(repoCopy).toContain('Never draw, shuffle or pick cards');
    // The only place the draw words may appear is that prohibition.
    const rest = repoCopy.replace('Never draw, shuffle or pick cards', '');
    expect(rest).not.toMatch(/shuffle|random|draw a card/i);
  });

  // SPEC.md is the source of truth (section 11.7); skip when the package is tested without it.
  it.skipIf(!existsSync(root('SPEC.md')))(
    'equals the markdown block of SPEC.md section 11.7',
    () => {
      const spec = readFileSync(root('SPEC.md'), 'utf8');
      const section = spec.slice(spec.indexOf('### 11.7 Skill file'));
      const block = /```markdown\n([\s\S]*?)\n```/.exec(section)?.[1];
      expect(block).toBeDefined();
      expect(`${block}\n`).toBe(repoCopy);
    },
  );
});
