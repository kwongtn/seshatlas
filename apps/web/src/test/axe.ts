// axe-core over a rendered component. jsdom has no layout, so colour contrast is checked separately
// (src/lib/styles/tokens.test.ts); every other WCAG 2.x A/AA rule runs.
import axe from 'axe-core';

export async function axeViolations(root: Element = document.body): Promise<string[]> {
  const result = await axe.run(root, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return result.violations.map(
    (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
  );
}
