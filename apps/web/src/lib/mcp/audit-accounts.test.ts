// Audit lines about accounts, invitations and the M9 records (MU.5b): each reads as a sentence in English and Chinese, from the
// side of the person who reads it, and the raw action name never shows.
import type { AuditEventView } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loggedInAs } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { loadArea, setUiLocale } from '../i18n/index.svelte.js';
import { AUDIT_ACTIONS, describe as line } from './audit.js';
import { auditEvent } from './test-fixtures.js';

const ME = '018f0000-0000-7000-8000-000000000002';
const ADMIN = '018f0000-0000-7000-8000-000000000001';
const sentence = (action: string, details: AuditEventView['details'] = {}) =>
  line(auditEvent(1, { actor: 'user', action, target_type: 'user', target_id: null, details }))
    .sentence;

beforeEach(async () => {
  const s = loggedInAs('bea', 'member');
  session.set(s.state === 'logged_in' ? { ...s, user: { ...s.user, id: ME } } : s);
  await loadArea('mcp');
});
afterEach(async () => {
  session.reset();
  await setUiLocale('en');
});

describe('account audit lines', () => {
  it('say what happened to my account, from my side', () => {
    expect(sentence('account.created', { invite: 'i', role: 'member', by: ADMIN })).toBe(
      'Your account was created from an invitation.',
    );
    expect(sentence('account.disabled', { by: ADMIN, account: ME })).toMatch(
      /^An administrator disabled your account\./,
    );
    expect(sentence('account.enabled', { by: ADMIN, account: ME })).toBe(
      'An administrator enabled your account again.',
    );
    expect(
      sentence('account.role_changed', { by: ADMIN, account: ME, from: 'member', to: 'admin' }),
    ).toBe('An administrator changed your role from member to administrator.');
    expect(sentence('account.reset', { by: ADMIN, link: 'x' })).toMatch(
      /^An administrator reset your passphrase with a link\./,
    );
    expect(sentence('account.reset_issued', { by: ADMIN, account: ME })).toBe(
      'An administrator issued a link to reset your passphrase.',
    );
    expect(sentence('account.reset_dismissed')).toBe('You dismissed the notice about the reset.');
    expect(sentence('account.export', { files: 3 })).toBe('You downloaded your data.');
  });

  it('say what I did to another account, from the administrator’s side', () => {
    const other = '018f0000-0000-7000-8000-000000000003';
    expect(sentence('account.disabled', { by: ME, account: other, sessions: 1 })).toMatch(
      /^You disabled an account\./,
    );
    expect(
      sentence('account.role_changed', { by: ME, account: other, from: 'admin', to: 'member' }),
    ).toBe('You changed the role of an account from administrator to member.');
    expect(sentence('account.reset_issued', { by: ME, account: other })).toBe(
      'You issued a link to reset someone’s passphrase.',
    );
    expect(sentence('account.purged', { account: other, readings: 2 })).toBe(
      'You removed an account and everything it held.',
    );
    expect(sentence('invite.created', { role: 'admin' })).toBe(
      'You created an invitation with the role administrator.',
    );
    expect(sentence('invite.revoked', { role: 'member' })).toBe('You withdrew an invitation.');
    expect(sentence('invite.accepted', { invite: 'i', account: other })).toMatch(
      /^Someone accepted an invitation you made\./,
    );
  });

  it('say what the operator did and what an administrator did to my storage limit', () => {
    expect(sentence('account.reset', { by: 'operator' })).toMatch(
      /^The person who runs this server set a new passphrase for you\./,
    );
    expect(sentence('account.disabled', { by: 'operator', sessions: 1 })).toMatch(
      /^The person who runs this server disabled your account\./,
    );
    expect(sentence('account.quota_changed', { by: ADMIN, account: ME, from: null, to: 5 })).toBe(
      'An administrator changed how much room your photos may take.',
    );
    expect(
      sentence('account.quota_changed', {
        by: ME,
        account: '018f0000-0000-7000-8000-000000000003',
        from: 5,
        to: null,
      }),
    ).toBe('You changed how much room an account’s photos may take.');
  });

  it('say the M9 records without a name in them', () => {
    expect(sentence('consent_text.create', { version: 3 })).toBe(
      'You saved version 3 of your consent text.',
    );
    expect(sentence('report.create', { entity_ids: ['x'], interpretations: 1 })).toBe(
      'You made a report of a session.',
    );
    expect(sentence('report.delete', { entity_ids: ['x'] })).toBe('You deleted a report.');
    expect(
      sentence('retention.due', { count: 2, entity_ids: ['a', 'b'], trigger: 'schedule' }),
    ).toBe(
      '2 clients are past the retention period you set. Nothing was deleted: removing a client stays your decision.',
    );
    expect(sentence('retention.due', { count: 1 })).toMatch(/^1 client is past/);
    expect(sentence('retention.failed', { error: 'EIO: disk' })).toBe(
      'The monthly retention check could not run.',
    );
  });

  it('never fall back to the raw action name, in English or Chinese', async () => {
    const actions = [
      ...AUDIT_ACTIONS.filter((a) => /^(account|invite|consent_text|report|retention)\./.test(a)),
      'account.reset_dismissed',
    ];
    expect(actions.length).toBeGreaterThanOrEqual(18);
    for (const locale of ['en', 'zh-CN', 'zh-TW'] as const) {
      await setUiLocale(locale);
      for (const a of actions) {
        const s = sentence(a, {
          version: 1,
          count: 1,
          role: 'member',
          from: 'member',
          to: 'admin',
        });
        expect(s, `${locale} ${a}`).not.toContain(a);
        expect(s, `${locale} ${a}`).not.toMatch(/[a-z]+\.[a-z_]+/);
      }
    }
  });

  it('reads in Chinese too', async () => {
    await setUiLocale('zh-CN');
    expect(sentence('account.disabled', { by: ADMIN, account: ME })).toMatch(
      /^管理员停用了你的账户/,
    );
    expect(sentence('retention.due', { count: 2 })).toMatch(/^有 2 位客户已超过你设定的保留期。/);
    expect(sentence('invite.created', { role: 'member' })).toBe('你创建了一个角色为成员的邀请。');
  });
});
