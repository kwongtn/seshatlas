import { CaseSettings } from '@seshatlas/core';
import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import ChartCompare from '#lib/rectify/compare/ChartCompare.svelte';

// The Review screen is real now (U6); its tests are beside it in lib/rectify/review. No stub screen is left.
describe('the stub components later briefs replace whole', () => {
  // RunPanel is real now (U3); it needs the two stores of a case, so its tests are beside it in lib/rectify/run.
  // SoftToggle and SoftPanel are real now (SO6); their tests are beside them in lib/rectify/soft.
  // ChartCompare is real now (C1); its tests are beside it in lib/rectify/compare. It still takes the two fixed props.
  it('ChartCompare accepts the fixed props and renders', () => {
    const settings = CaseSettings.parse({});
    const compare = render(ChartCompare, { windows: [], settings });
    expect(compare.container.querySelector('[data-compare]')).not.toBeNull();
  });
});
