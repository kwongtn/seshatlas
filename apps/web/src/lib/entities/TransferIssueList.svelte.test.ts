// The findings of an import check: each says its severity in words next to an icon, and a code this build does not know gets a
// safe generic line instead of a bare code.
import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { i18n } from '../i18n/index.svelte.js';
import TransferIssueList from './TransferIssueList.svelte';

describe('TransferIssueList', () => {
  it('words known codes by severity, the alias form of a pseudonym clash, and an unknown code generically', () => {
    i18n.locale = 'en';
    render(TransferIssueList, {
      issues: [
        { code: 'CONSENT_RESET', severity: 'warning' },
        { code: 'NAME_IS_PSEUDONYM', severity: 'blocking' },
        { code: 'NAME_IS_PSEUDONYM', severity: 'warning', params: { count: 2 } },
        { code: 'LINKS_DROPPED', severity: 'warning', params: { count: 1 } },
        { code: 'FROM_THE_FUTURE', severity: 'surprising' },
      ],
    });
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText(/starts as “not recorded”/)).toBeInTheDocument();
    expect(screen.getByText(/Must settle\./)).toBeInTheDocument();
    expect(
      screen.getByText(/The name in the file is the pseudonym of another/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/2 aliases were left out, because they are pseudonyms/),
    ).toBeInTheDocument();
    expect(screen.getByText(/1 link was left out/)).toBeInTheDocument();
    expect(screen.getByText(/Note\./)).toBeInTheDocument();
    expect(screen.getByText(/needs your attention \(code FROM_THE_FUTURE\)/)).toBeInTheDocument();
  });
});
