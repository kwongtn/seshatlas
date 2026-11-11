import { CaseSettings } from '@seshatlas/core';
import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import ChartCompare from '#lib/rectify/compare/ChartCompare.svelte';
import RunPanel from '#lib/rectify/run/RunPanel.svelte';
import { axeViolations } from '../../test/axe.js';
import Candidates from './[id]/candidates/+page.svelte';
import Questions from './[id]/questions/+page.svelte';
import Review from './[id]/review/+page.svelte';

describe('the stub screens of Reverse engineer', () => {
  it.each([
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

  // SoftToggle and SoftPanel are real now (SO6); their tests are beside them in lib/rectify/soft.
  // ChartCompare is real now (C1); its tests are beside it in lib/rectify/compare. It still takes the two fixed props.
  it('ChartCompare accepts the fixed props and renders', () => {
    const settings = CaseSettings.parse({});
    const compare = render(ChartCompare, { windows: [], settings });
    expect(compare.container.querySelector('[data-compare]')).not.toBeNull();
  });
});
