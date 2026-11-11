import { CaseSettings, type DeriveResult } from '@seshatlas/core';
import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import ChartCompare from '#lib/rectify/compare/ChartCompare.svelte';
import RunPanel from '#lib/rectify/run/RunPanel.svelte';
import SoftPanel from '#lib/rectify/soft/SoftPanel.svelte';
import SoftToggle from '#lib/rectify/soft/SoftToggle.svelte';
import { axeViolations } from '../../test/axe.js';
import Start from './+page.svelte';
import Case from './[id]/+page.svelte';
import Candidates from './[id]/candidates/+page.svelte';
import Questions from './[id]/questions/+page.svelte';
import Review from './[id]/review/+page.svelte';
import Setup from './[id]/setup/+page.svelte';

describe('the stub screens of Reverse engineer', () => {
  it.each([
    ['start', Start],
    ['case', Case],
    ['setup', Setup],
    ['questions', Questions],
    ['candidates', Candidates],
    ['review', Review],
  ] as const)('%s renders its name, a heading and an empty state', async (screen, component) => {
    const { container } = render(component);
    expect(container.querySelector(`[data-screen="${screen}"]`)).not.toBeNull();
    expect(container.querySelector('h1')?.textContent).toBe('Reverse engineer');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('the stub components later briefs replace whole', () => {
  it('RunPanel takes no props', () => {
    expect(render(RunPanel).container.querySelector('[data-stub="run-panel"]')).not.toBeNull();
  });

  it('SoftToggle, SoftPanel and ChartCompare accept the fixed props and render', () => {
    // The shapes only matter to the type checker; the stubs read none of them.
    const settings = CaseSettings.parse({});
    const toggle = render(SoftToggle, { settings, pack: null, onchange: () => {} });
    expect(toggle.container.querySelector('[data-stub="soft-toggle"]')).not.toBeNull();
    const compare = render(ChartCompare, { windows: [], settings });
    expect(compare.container.querySelector('[data-stub="chart-compare"]')).not.toBeNull();
    // A DeriveResult is large; the stub is typed on it but never reads it.
    const result = {} as DeriveResult;
    const panel = render(SoftPanel, { result, settings, pack: null });
    expect(panel.container.querySelector('[data-stub="soft-panel"]')).not.toBeNull();
  });
});
