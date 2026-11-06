import { AppError, type BackupStatus, type SessionView, type Settings } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import BackupsSection from './BackupsSection.svelte';
import { deviceLabel, formatBytes } from './ops.js';
import SessionsSection from './SessionsSection.svelte';

const NOW = '2026-10-31T17:48:00+08:00';

afterEach(() => {
  settings.reset();
  toasts.clear();
  i18n.locale = 'en';
});

async function withSettings(initial: Settings, extra: Parameters<typeof installFakeApi>[0] = {}) {
  let stored = initial;
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      stored = { ...stored, ...body, updated_at: NOW };
      return stored;
    },
    ...extra,
  });
  await settings.load(true);
  return api;
}

const status = (over: Partial<BackupStatus> = {}): BackupStatus => ({
  enabled: true,
  time: '03:30',
  keep: 7,
  tz: 'Asia/Kuala_Lumpur',
  encrypted: true,
  next_run_at: '2026-11-01T03:30:00+08:00',
  backup: {
    at: '2026-10-31T03:30:02+08:00',
    ok: true,
    trigger: 'schedule',
    bytes: 1_572_864,
    error: null,
  },
  mirror: {
    at: '2026-10-31T03:30:05+08:00',
    ok: true,
    trigger: 'schedule',
    bytes: null,
    error: null,
  },
  items: [
    {
      name: 'seshatlas-backup-20261030T193000Z.tar.gz.age',
      bytes: 1_572_864,
      created_at: '2026-10-31T03:30:00+08:00',
      encrypted: true,
    },
  ],
  ...over,
});

describe('formatters', () => {
  it('writes sizes in the interface language and names a device', () => {
    expect(formatBytes(0)).toBe('0B');
    expect(formatBytes(1536)).toBe('1.5kB');
    expect(formatBytes(1_572_864)).toBe('1.5MB');
    expect(deviceLabel({ browser: 'Chrome', os: 'macOS' })).toBe('Chrome on macOS');
    expect(deviceLabel({ browser: 'Firefox', os: null })).toBe('Firefox');
    expect(deviceLabel({ browser: null, os: null })).toBe('Unknown device');
    i18n.locale = 'zh-CN';
    expect(deviceLabel({ browser: 'Chrome', os: 'macOS' })).toBe('macOS 上的 Chrome');
  });
});

describe('BackupsSection', () => {
  it('shows the last runs, the encryption note and the archives; Back up now writes one and refreshes', async () => {
    let current = status();
    const api = await withSettings(fx.settings(), {
      'GET /api/backups': () => current,
      'POST /api/backups/run': () => {
        current = status({
          items: [
            {
              name: 'seshatlas-backup-20261031T094800Z.tar.gz.age',
              bytes: 2048,
              created_at: NOW,
              encrypted: true,
            },
            ...current.items,
          ],
        });
        return {
          name: 'seshatlas-backup-20261031T094800Z.tar.gz.age',
          bytes: 2048,
          created_at: NOW,
          encrypted: true,
          files: 12,
          pruned: 0,
        };
      },
    });
    render(BackupsSection);
    expect(
      await screen.findByText('seshatlas-backup-20261030T193000Z.tar.gz.age'),
    ).toBeInTheDocument();
    // a quiet status line (decision 16): the sentence, no how-to when it is already encrypted
    expect(screen.getByText('New backups are encrypted with your age key.')).toBeInTheDocument();
    expect(screen.queryByText(/not encrypted/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/SESHATLAS_BACKUP_AGE_RECIPIENT/)).not.toBeInTheDocument();
    expect(screen.getByText(/Last backup/)).toBeInTheDocument();
    expect(screen.getAllByText('Succeeded')).toHaveLength(2);
    expect(screen.getAllByText(/\(nightly\)/)).toHaveLength(2);

    await userEvent.click(screen.getByRole('button', { name: 'Back up now' }));
    expect(
      await screen.findByText('seshatlas-backup-20261031T094800Z.tar.gz.age'),
    ).toBeInTheDocument();
    expect(api.callsTo('POST /api/backups/run')).toHaveLength(1);
    expect(toasts.items.at(-1)?.message).toContain('Backup written');
    expect(await axeViolations()).toEqual([]);
  });

  it('says so plainly when archives are not encrypted, and shows why a run failed', async () => {
    await withSettings(fx.settings(), {
      'GET /api/backups': () =>
        status({
          encrypted: false,
          items: [],
          backup: {
            at: NOW,
            ok: false,
            trigger: 'schedule',
            bytes: null,
            error: 'ENOSPC: no space left on device',
          },
          mirror: null,
        }),
    });
    render(BackupsSection);
    expect(
      await screen.findByText(
        /New backups are not encrypted: anyone who gets the file can read it\./,
      ),
    ).toBeInTheDocument();
    // one line on how to fix it, and no alarm: not an alert, not a dialog
    expect(
      screen.getByText(/set SESHATLAS_BACKUP_AGE_RECIPIENT to your public age key/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('Reason: ENOSPC: no space left on device')).toBeInTheDocument();
    expect(screen.getByText('Never')).toBeInTheDocument();
    expect(screen.getByText(/No backups yet/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('a run that is already going is explained, not a generic failure', async () => {
    await withSettings(fx.settings(), {
      'GET /api/backups': () => status(),
      'POST /api/backups/run': () => {
        throw new AppError('JOB_RUNNING');
      },
    });
    render(BackupsSection);
    await userEvent.click(await screen.findByRole('button', { name: 'Back up now' }));
    expect(
      await screen.findByText('A backup is already running. Wait for it to finish.'),
    ).toBeInTheDocument();
  });

  it('saves the schedule with the rest of the settings and refreshes the next run', async () => {
    let current = status();
    const api = await withSettings(
      fx.settings({ saved_filters: [{ name: 'Work', filter: { tags: ['w'] } }] }),
      {
        'GET /api/backups': () => current,
      },
    );
    render(BackupsSection);
    const nightly = await screen.findByRole('region', { name: 'Nightly backup and mirror' });
    const user = userEvent.setup();
    const time = within(nightly).getByLabelText('Time');
    expect(time).toHaveValue('03:30');
    expect(within(nightly).getByLabelText('Backups to keep')).toHaveValue(7);
    await user.clear(within(nightly).getByLabelText('Backups to keep'));
    await user.type(within(nightly).getByLabelText('Backups to keep'), '3');
    await user.click(within(nightly).getByRole('switch', { name: 'Run every night' }));
    current = status({ enabled: false, next_run_at: null, keep: 3 });
    await user.click(within(nightly).getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(api.callsTo('PUT /api/settings')).toHaveLength(1));
    expect((api.callsTo('PUT /api/settings')[0]?.input as { body?: object })?.body).toMatchObject({
      backup_enabled: false,
      backup_time: '03:30',
      backup_keep: 3,
      saved_filters: [{ name: 'Work', filter: { tags: ['w'] } }],
    });
    expect(await screen.findByText('The nightly backup is switched off.')).toBeInTheDocument();
  });

  it('refuses a keep count outside 1 to 60 before sending anything', async () => {
    const api = await withSettings(fx.settings(), { 'GET /api/backups': () => status() });
    render(BackupsSection);
    const nightly = await screen.findByRole('region', { name: 'Nightly backup and mirror' });
    const keep = within(nightly).getByLabelText('Backups to keep');
    await userEvent.clear(keep);
    await userEvent.type(keep, '0');
    await userEvent.click(within(nightly).getByRole('button', { name: /Save/ }));
    expect(
      await within(nightly).findByText('Enter a whole number from 1 to 60.'),
    ).toBeInTheDocument();
    expect(keep).toHaveFocus();
    expect(api.callsTo('PUT /api/settings')).toHaveLength(0);
  });

  it('is complete and axe-clean in Chinese', async () => {
    await withSettings(fx.settings({ ui_locale: 'zh-CN' }), { 'GET /api/backups': () => status() });
    render(BackupsSection);
    expect(await screen.findByRole('button', { name: '立即备份' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '夜间备份与镜像' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

const me: SessionView = {
  id: 'a'.repeat(32),
  created_at: '2026-10-31T17:00:00+08:00',
  last_seen_at: NOW,
  expires_at: '2026-11-30T17:00:00+08:00',
  browser: 'Chrome',
  os: 'macOS',
  network: '203.0.113.0/24',
  current: true,
};
const phone: SessionView = {
  ...me,
  id: 'b'.repeat(32),
  browser: 'Safari',
  os: 'iOS',
  network: '2001:db8:1::/48',
  current: false,
};
const oldLaptop: SessionView = {
  ...phone,
  id: 'c'.repeat(32),
  browser: null,
  os: null,
  network: null,
};

describe('SessionsSection', () => {
  it('lists devices, marks this one, and logs another out', async () => {
    let items = [me, phone, oldLaptop];
    const api = await withSettings(fx.settings(), {
      'GET /api/sessions': () => ({ items }),
      'DELETE /api/sessions/:id': ({ params }) => {
        items = items.filter((x) => x.id !== params.id);
        return { id: params.id };
      },
    });
    render(SessionsSection);
    const list = await screen.findByRole('list', { name: 'Logged-in sessions' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getByText('Chrome on macOS')).toBeInTheDocument();
    expect(within(list).getByText('This device')).toBeInTheDocument();
    expect(within(list).getByText('Unknown device')).toBeInTheDocument();
    expect(screen.getByText(/Network 203\.0\.113\.0\/24/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Log out: Chrome on macOS/ })).toBeNull(); // no button on this device
    expect(await axeViolations()).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Log out: Safari on iOS' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    expect(api.callsTo('DELETE /api/sessions/:id')[0]?.input).toMatchObject({
      params: { id: phone.id },
    });
    expect(toasts.items.at(-1)?.message).toBe('Logged out Safari on iOS.');
  });

  it('logs out everywhere else, then says this is the only device', async () => {
    let items = [me, phone, oldLaptop];
    const api = await withSettings(fx.settings(), {
      'GET /api/sessions': () => ({ items }),
      'POST /api/sessions/revoke-others': () => {
        items = [me];
        return { revoked: 2 };
      },
    });
    render(SessionsSection);
    await userEvent.click(await screen.findByRole('button', { name: 'Log out everywhere else' }));
    expect(await screen.findByText('This is the only device logged in.')).toBeInTheDocument();
    expect(api.callsTo('POST /api/sessions/revoke-others')).toHaveLength(1);
    expect(toasts.items.at(-1)?.message).toBe('2 other sessions were logged out.');
    expect(screen.queryByRole('button', { name: 'Log out everywhere else' })).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the failure and keeps the list when a log-out is refused', async () => {
    await withSettings(fx.settings(), {
      'GET /api/sessions': () => ({ items: [me, phone] }),
      'DELETE /api/sessions/:id': () => {
        throw new AppError('SESSION_CURRENT');
      },
    });
    render(SessionsSection);
    await userEvent.click(await screen.findByRole('button', { name: 'Log out: Safari on iOS' }));
    expect(await screen.findByText(/This is the device you are using/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('is complete in Chinese', async () => {
    await withSettings(fx.settings({ ui_locale: 'zh-CN' }), {
      'GET /api/sessions': () => ({ items: [me, phone] }),
    });
    i18n.locale = 'zh-CN';
    render(SessionsSection);
    expect(await screen.findByText('macOS 上的 Chrome')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '退出登录：iOS 上的 Safari' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '退出其他所有设备' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
