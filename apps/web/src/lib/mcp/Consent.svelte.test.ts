import {
  AppError,
  GRANTABLE_SCOPES,
  type GrantableScope,
  type OAuthRequestView,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import Consent from './Consent.svelte';
import { mcpStatus, oauthRequest, scopeInfos } from './test-fixtures.js';
import { leave } from './text.js';

polyfillDialog();

const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const GRANTED = `${REDIRECT}?code=abc&state=s1&iss=https%3A%2F%2Fjournal.example`;

let go: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  i18n.locale = 'en';
  settings.reset();
  go = vi.spyOn(leave, 'to').mockImplementation(() => {});
});
afterEach(() => {
  go.mockRestore();
  toasts.clear();
});

type Handlers = Parameters<typeof installFakeApi>[0];
function setup(view = oauthRequest(), extra: Handlers = {}, id = view.id) {
  const api = installFakeApi({
    'GET /api/oauth/requests/:id': () => view,
    'POST /api/oauth/requests/:id/decision': ({ body }) => ({
      redirect_to:
        body.decision === 'approve' ? GRANTED : `${REDIRECT}?error=access_denied&state=s1`,
    }),
    ...extra,
  });
  render(Consent, { requestId: id });
  return api;
}
const decisionBody = (api: ReturnType<typeof installFakeApi>) =>
  api.callsTo('POST /api/oauth/requests/:id/decision')[0]?.input as {
    body: Record<string, unknown>;
  };

describe('consent screen', () => {
  it('shows the app, where the browser goes, the scopes and the profile that will apply', async () => {
    setup();
    expect(await screen.findByText('A new app is asking to connect.')).toBeInTheDocument();
    expect(screen.getByText('Claude', { selector: 'bdi' })).toBeInTheDocument();
    expect(screen.getByText('claude.ai', { selector: 'strong' })).toBeInTheDocument();
    expect(
      screen.getByText(/Approving also approves this app for the first time/),
    ).toBeInTheDocument();
    // what it asked for is ticked, except the powerful permissions: the owner ticks those on purpose
    for (const name of ['Decks, spreads and card meanings', 'Your readings'])
      expect(screen.getByRole('checkbox', { name })).toBeChecked();
    for (const name of ['Private details of people', 'Propose interpretations']) {
      const box = screen.getByRole('checkbox', { name });
      expect(box).not.toBeChecked();
      expect(box).toHaveAccessibleDescription(/High risk/);
      expect(box).toHaveAccessibleDescription(
        /The app asked for this\. It is powerful: tick it only if you mean to\./,
      );
    }
    expect(screen.getByRole('group', { name: 'What it asked for' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Pseudonyms' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Let this app see your clients' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(
      screen.getByText(/waits in your Pending queue|Adds text to your Pending queue/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/any program running here could be listening/),
    ).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('warns when the redirect address is on this computer', async () => {
    setup(
      oauthRequest({
        redirect_uri: 'http://127.0.0.1:7777/cb',
        redirect_host: '127.0.0.1:7777',
        redirect_is_loopback: true,
      }),
    );
    expect(
      await screen.findByText(/any program running here could be listening/),
    ).toBeInTheDocument();
    expect(screen.getByText('127.0.0.1:7777', { selector: 'strong' })).toBeInTheDocument();
  });

  it('shows a hostile name as plain text, isolated and capped', async () => {
    const RLO = String.fromCharCode(0x202e);
    const hostile = `<img src=x onerror="alert(1)"><script>alert(2)</script>${RLO}evil ${'A'.repeat(300)}`;
    setup(oauthRequest({ client_name: hostile }));
    await screen.findByText('A new app is asking to connect.');
    const name = document.querySelector('bdi.name') as HTMLElement;
    expect(name.querySelector('img, script')).toBeNull();
    expect(document.querySelector('main img, img[src="x"]')).toBeNull();
    expect(name.textContent).toContain('<img src=x onerror="alert(1)">');
    expect(name.textContent).not.toContain(RLO);
    expect([...(name.textContent ?? '')].length).toBeLessThanOrEqual(80);
    expect(await axeViolations()).toEqual([]);
  });

  it('keeps a right-to-left name inside its own isolate', async () => {
    const arabic = String.fromCharCode(0x62a, 0x637, 0x628, 0x64a, 0x642);
    setup(oauthRequest({ client_name: arabic }));
    await screen.findByText('A new app is asking to connect.');
    const name = document.querySelector('bdi.name') as HTMLElement;
    expect(name.textContent).toBe(arabic);
    expect(name.tagName).toBe('BDI');
  });

  it('sends only the scopes that stay ticked, with the chosen profile and visibility', async () => {
    const api = setup();
    // the powerful ones were never ticked, so approving as it opens gives the app less than it asked for
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Statistics' }));
    await userEvent.click(screen.getByRole('radio', { name: 'People removed' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Let this app see your clients' }));
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith(GRANTED));
    expect(decisionBody(api).body).toEqual({
      decision: 'approve',
      scopes: ['packs:read', 'readings:read', 'entities:read', 'context:read'],
      redaction_profile: 'strip',
      can_see_clients: true,
    });
    expect(await screen.findByRole('heading', { name: 'Approved' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Continue to claude\.ai/ })).toHaveAttribute(
      'href',
      GRANTED,
    );
  });

  it('warns before real names leave, and only then', async () => {
    const api = setup();
    await screen.findByText('A new app is asking to connect.');
    expect(screen.queryByText(/Real names and details of the people/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'No redaction' }));
    expect(
      screen.getByText(
        /Real names and details of the people in your journal will leave this server/,
      ),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(decisionBody(api).body.redaction_profile).toBe('none'));
  });

  it('cannot approve with nothing ticked, and says why', async () => {
    const api = setup(
      oauthRequest({
        scopes_requested: scopeInfos(['readings:read']),
        scopes_default: ['readings:read'],
      }),
    );
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Your readings' }));
    expect(screen.getByText('Choose at least one permission.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(0);
  });

  it('denies with one click and goes back to the app', async () => {
    const api = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Deny' }));
    await waitFor(() =>
      expect(go).toHaveBeenCalledWith(`${REDIRECT}?error=access_denied&state=s1`),
    );
    expect(decisionBody(api).body).toEqual({ decision: 'deny' });
    expect(await screen.findByRole('heading', { name: 'Denied' })).toBeInTheDocument();
  });

  it('does not follow an answer that leads anywhere but the registered address', async () => {
    setup(oauthRequest(), {
      'POST /api/oauth/requests/:id/decision': () => ({
        redirect_to: 'https://evil.example/cb?code=abc',
      }),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(
      await screen.findByRole('heading', { name: /I did not follow the link/ }),
    ).toBeInTheDocument();
    expect(go).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: /Continue to/ })).not.toBeInTheDocument();
  });

  it('tells a returning app apart and shows what it has today', async () => {
    setup(
      oauthRequest({
        first_time: false,
        client_status: 'approved',
        current: { scopes: ['readings:read'], redaction_profile: 'strip', can_see_clients: false },
        scopes_new: [],
        redaction_profile_default: 'strip',
      }),
    );
    expect(await screen.findByText('This app is already connected.')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Today it may use 1 permission, people appear as people removed, and it cannot see clients/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'People removed' })).toBeChecked();
  });

  it('explains an expired or already decided request, on load and on deciding', async () => {
    const closed = () => {
      throw new AppError('OAUTH_REQUEST_CLOSED');
    };
    setup(oauthRequest(), { 'GET /api/oauth/requests/:id': closed });
    expect(
      await screen.findByRole('heading', { name: 'This request has ended' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nothing was shared/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('explains a request that ended while the page was open', async () => {
    setup(oauthRequest(), {
      'POST /api/oauth/requests/:id/decision': () => {
        throw new AppError('OAUTH_REQUEST_CLOSED');
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(
      await screen.findByRole('heading', { name: 'This request has ended' }),
    ).toBeInTheDocument();
    expect(go).not.toHaveBeenCalled();
  });

  it('treats an unknown request like an ended one, and a link without an id as incomplete', async () => {
    setup(oauthRequest(), {
      'GET /api/oauth/requests/:id': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    expect(
      await screen.findByRole('heading', { name: 'This request has ended' }),
    ).toBeInTheDocument();
  });

  it('is incomplete without a request id and makes no call', async () => {
    const api = installFakeApi({});
    render(Consent, { requestId: '' });
    expect(
      await screen.findByRole('heading', { name: 'This link is incomplete' }),
    ).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('never decides by itself: nothing is sent until a button is pressed', async () => {
    const api = setup();
    await screen.findByText('A new app is asking to connect.');
    await new Promise((r) => setTimeout(r, 50));
    expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(0);
    expect(go).not.toHaveBeenCalled();
  });

  it('reads in Chinese and passes axe', async () => {
    i18n.locale = 'zh-CN';
    setup();
    expect(await screen.findByText('有一个新的应用请求连接。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '批准' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '拒绝' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: '不处理' }));
    expect(screen.getByText(/真实姓名和资料/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    const region = screen.getByRole('group', { name: '它申请的' });
    expect(within(region).getAllByRole('checkbox')).toHaveLength(GRANTABLE_SCOPES.length);
  });
});

describe('permissions on the consent screen (decision 12)', () => {
  // Deliberately not the server's real default: the screen must read it from the request, not know it.
  const START: GrantableScope[] = ['stats:read', 'packs:read'];
  const startRequest = (over: Partial<OAuthRequestView> = {}) =>
    oauthRequest({
      scope_source: 'default',
      scopes_requested: scopeInfos(START),
      scopes_default: START,
      scopes_new: START,
      ...over,
    });

  it('says the app did not ask, lists the starting set, and ticks exactly that', async () => {
    setup(startRequest());
    expect(
      await screen.findByText(
        /This app did not say what it needs, so it starts with the minimal set: Statistics . Decks, spreads and card meanings\./,
      ),
    ).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'What it starts with' });
    for (const name of ['Decks, spreads and card meanings', 'Statistics'])
      expect(within(group).getByRole('checkbox', { name })).toBeChecked();
    expect(screen.getByText('You are giving it 2 permissions.')).toBeInTheDocument();
    // everything else is offered, folded away, and nothing in it is ticked
    const more = screen.getByText('Also give it (it did not ask for these)').closest('details');
    const extra = within(more as HTMLElement).getAllByRole('checkbox', { hidden: true });
    expect(extra).toHaveLength(GRANTABLE_SCOPES.length - START.length);
    for (const box of extra) expect(box).not.toBeChecked();
  });

  it('shows "this is what it asked for" when the app sent a scope', async () => {
    setup(
      oauthRequest({
        scopes_requested: scopeInfos(['readings:read']),
        scopes_default: ['readings:read'],
        scopes_new: ['readings:read'],
      }),
    );
    expect(await screen.findByText('This app asks for: Your readings.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'What it asked for' })).toBeInTheDocument();
  });

  it('lets the owner give more than was asked, labels the risk, and sends exactly what is ticked', async () => {
    const api = setup(startRequest());
    await userEvent.click(await screen.findByText('Also give it (it did not ask for these)'));
    const more = screen.getByRole('group', { name: 'Also give it (it did not ask for these)' });
    // risk comes from the server's catalogue, and the high-risk rows are marked loudly
    const sensitive = within(more).getByRole('checkbox', { name: 'Private details of people' });
    expect(sensitive).toHaveAccessibleDescription(/High risk/);
    expect(
      within(more).getByRole('checkbox', { name: 'Your readings' }),
    ).toHaveAccessibleDescription(/Medium risk/);
    await userEvent.click(within(more).getByRole('checkbox', { name: 'Your readings' }));
    await userEvent.click(sensitive);
    expect(
      screen.getByText(
        'You are giving it 4 permissions. 2 of them are more than it asked for. 1 is high risk.',
      ),
    ).toBeInTheDocument();
    expect(sensitive.closest('.row')).toHaveClass('high');
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await yesGiveThese();
    await waitFor(() => expect(go).toHaveBeenCalledWith(GRANTED));
    const sent = decisionBody(api).body.scopes as string[];
    expect([...sent].sort()).toEqual([...START, 'readings:read', 'entities:read_sensitive'].sort());
  });

  it('says what a returning app already has and what it now asks for', async () => {
    const api = setup(
      oauthRequest({
        first_time: false,
        client_status: 'approved',
        scope_source: 'requested',
        scopes_requested: scopeInfos(['context:read', 'readings:read']),
        scopes_new: ['readings:read'],
        scopes_default: ['context:read', 'readings:read'],
        current: {
          scopes: ['context:read'],
          redaction_profile: 'pseudonymize',
          can_see_clients: false,
        },
      }),
    );
    expect(
      await screen.findByText(
        'This app already has Calendar and sky facts and is asking for Your readings.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('A new app is asking to connect.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect((decisionBody(api).body.scopes as string[]).sort()).toEqual([
      'context:read',
      'readings:read',
    ]);
  });

  it('offers a permission it already holds and did not ask for again, ticked, so approving drops nothing', async () => {
    setup(
      oauthRequest({
        first_time: false,
        client_status: 'approved',
        scopes_requested: scopeInfos(['readings:read']),
        scopes_new: ['readings:read'],
        scopes_default: ['readings:read', 'stats:read'],
        current: { scopes: ['stats:read'], redaction_profile: 'strip', can_see_clients: false },
      }),
    );
    const has = await screen.findByRole('group', { name: 'What it already has' });
    expect(within(has).getByRole('checkbox', { name: 'Statistics' })).toBeChecked();
    expect(screen.getByText('Untick one to take it away when you approve.')).toBeInTheDocument();
  });

  it('never approves by default: ticking nothing disables Approve', async () => {
    const api = setup(startRequest());
    for (const name of ['Decks, spreads and card meanings', 'Statistics'])
      await userEvent.click(await screen.findByRole('checkbox', { name }));
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(0);
  });

  it('is honest when MCP was switched off since: the request is closed because MCP is off', async () => {
    setup(oauthRequest(), {
      'GET /api/oauth/requests/:id': () => {
        throw new AppError('OAUTH_REQUEST_CLOSED');
      },
      'GET /api/mcp/status': () => mcpStatus({ enabled: false, endpoint_url: null }),
    });
    expect(await screen.findByRole('heading', { name: 'MCP is switched off' })).toBeInTheDocument();
    expect(screen.getByText(/Nothing was shared/)).toBeInTheDocument();
    expect(screen.queryByText('This request has ended')).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('blames the operator only when the operator did it', async () => {
    setup(oauthRequest(), {
      'GET /api/oauth/requests/:id': () => {
        throw new AppError('OAUTH_REQUEST_CLOSED');
      },
      'GET /api/mcp/status': () =>
        mcpStatus({ enabled: false, source: 'operator', locked_by_operator: true }),
    });
    expect(
      await screen.findByText(/The operator of this server has switched MCP off/),
    ).toBeInTheDocument();
  });

  it('keeps the plain "ended" message when MCP is on', async () => {
    setup(oauthRequest(), {
      'GET /api/oauth/requests/:id': () => {
        throw new AppError('OAUTH_REQUEST_CLOSED');
      },
      'GET /api/mcp/status': () => mcpStatus(),
    });
    expect(
      await screen.findByRole('heading', { name: 'This request has ended' }),
    ).toBeInTheDocument();
  });

  it('reads in Chinese, step-up included, and passes axe', async () => {
    i18n.locale = 'zh-CN';
    setup(
      oauthRequest({
        first_time: false,
        client_status: 'approved',
        scopes_requested: scopeInfos(['context:read', 'readings:read']),
        scopes_new: ['readings:read'],
        scopes_default: ['context:read', 'readings:read'],
        current: {
          scopes: ['context:read'],
          redaction_profile: 'pseudonymize',
          can_see_clients: false,
        },
      }),
    );
    expect(
      await screen.findByText('这个应用已经有日历与星象信息，现在又申请你的占卜。'),
    ).toBeInTheDocument();
    expect(screen.getByText('你要给它 2 项权限。')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

// The second question when a powerful permission is ticked (ADR-0053).
const yesGiveThese = async () =>
  userEvent.click(
    within(await screen.findByRole('dialog', { name: /powerful access/ })).getByRole('button', {
      name: /^Yes, give it/,
    }),
  );

describe('powerful permissions are never pre-ticked (decision 18, ADR-0035)', () => {
  const ASKED: GrantableScope[] = [
    'readings:read',
    'entities:read_sensitive',
    'interpretations:write',
  ];
  // What the server sends for an app that asked for the three: the two powerful ones are not in scopes_default.
  const asked = (over: Partial<OAuthRequestView> = {}) =>
    oauthRequest({
      scopes_requested: scopeInfos(ASKED),
      scopes_new: ASKED,
      scopes_default: ['readings:read'],
      ...over,
    });
  const sensitive = () => screen.findByRole('checkbox', { name: 'Private details of people' });

  it('starts them unticked, says in words that the app asked and that they are powerful, and counts them', async () => {
    setup(asked());
    const box = await sensitive();
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(/High risk/);
    expect(box).toHaveAccessibleDescription(
      /The app asked for this\. It is powerful: tick it only if you mean to\./,
    );
    expect(screen.getByRole('checkbox', { name: 'Propose interpretations' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Your readings' })).toBeChecked();
    expect(
      screen.getByText(
        'The app asked for 2 powerful permissions. 2 are not ticked. Tick only the ones you mean to give.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('You are giving it 1 permission.')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('gives the app only what is ticked: approving as it opens leaves the powerful ones out', async () => {
    const api = setup(asked());
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith(GRANTED));
    expect(decisionBody(api).body.scopes).toEqual(['readings:read']);
  });

  it('gives a powerful permission when the owner ticks it on purpose, and only that one', async () => {
    const api = setup(asked());
    await userEvent.click(await sensitive());
    expect(
      screen.getByText(
        'The app asked for 2 powerful permissions. 1 is not ticked. Tick it only if you mean to give it.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('You are giving it 2 permissions. 1 is high risk.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await yesGiveThese();
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect(decisionBody(api).body.scopes).toEqual(['readings:read', 'entities:read_sensitive']);
  });

  it('asks a second time before giving a powerful permission: names it and the app, starts on Go back, and going back sends nothing', async () => {
    const api = setup(asked({ client_name: 'Bridge' }));
    await userEvent.click(await sensitive());
    const approve = screen.getByRole('button', { name: 'Approve' });
    await userEvent.click(approve);
    const dialog = await screen.findByRole('dialog', {
      name: /^Give .*Bridge.* powerful access\?$/,
    });
    expect(
      within(dialog).getByText(/Bridge.* would be able to use this high-risk permission:$/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Private details of people')).toBeInTheDocument();
    expect(within(dialog).getByText(/Birth data, gender and life stories/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Go back' })).toHaveFocus();
    expect(await axeViolations()).toEqual([]);
    // nothing was sent; Go back (Escape does the same in a browser, e2e covers it) keeps the choices and the focus
    expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
    expect(approve).toHaveFocus();
    expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(0);
    expect(await sensitive()).toBeChecked();
  });

  it('does not ask a second time when only ordinary permissions are ticked', async () => {
    const api = setup(asked());
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(1),
    );
  });

  it('does not ask again for a powerful permission the app already holds', async () => {
    const api = setup(
      asked({
        first_time: false,
        client_status: 'approved',
        current: {
          scopes: ['entities:read_sensitive'],
          redaction_profile: 'pseudonymize',
          can_see_clients: false,
        },
        scopes_default: ['readings:read', 'entities:read_sensitive'],
      }),
    );
    expect(await sensitive()).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(1),
    );
  });

  it('works from the keyboard: Tab to the box, Space ticks it, Space again unticks it', async () => {
    setup(asked());
    const box = await sensitive();
    box.focus();
    await userEvent.keyboard(' ');
    expect(box).toBeChecked();
    await userEvent.keyboard(' ');
    expect(box).not.toBeChecked();
  });

  it('can start with nothing ticked: Approve is off, and the screen says why; Deny still works', async () => {
    const api = setup(
      asked({
        scopes_requested: scopeInfos(['interpretations:write']),
        scopes_new: ['interpretations:write'],
        scopes_default: [],
      }),
    );
    const approve = await screen.findByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    expect(approve).toHaveAccessibleDescription(
      'Approve is off because nothing is ticked. Tick at least one permission, or choose Deny.',
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Propose interpretations' }));
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Propose interpretations' }));
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Deny' }));
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect(decisionBody(api).body).toEqual({ decision: 'deny' });
  });

  it('keeps ticked a powerful permission a returning app already holds, and says it already has it', async () => {
    setup(
      asked({
        first_time: false,
        client_status: 'approved',
        current: {
          scopes: ['entities:read_sensitive'],
          redaction_profile: 'pseudonymize',
          can_see_clients: false,
        },
        // the server keeps a held scope in the default and leaves the new powerful one out
        scopes_default: ['readings:read', 'entities:read_sensitive'],
        scopes_new: ['readings:read', 'interpretations:write'],
      }),
    );
    expect(await sensitive()).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Propose interpretations' })).not.toBeChecked();
    // only the one it does not hold yet carries the "asked for this" line
    expect(
      screen.getByRole('checkbox', { name: 'Private details of people' }),
    ).not.toHaveAccessibleDescription(/The app asked for this/);
    expect(
      screen.getByRole('checkbox', { name: 'Propose interpretations' }),
    ).toHaveAccessibleDescription(/The app asked for this/);
  });

  it('says nothing about powerful permissions when none was asked for', async () => {
    setup(
      oauthRequest({
        scopes_requested: scopeInfos(['readings:read']),
        scopes_new: ['readings:read'],
        scopes_default: ['readings:read'],
      }),
    );
    await screen.findByRole('checkbox', { name: 'Your readings' });
    expect(screen.queryByText(/powerful permission/)).not.toBeInTheDocument();
    expect(screen.queryByText(/It is powerful/)).not.toBeInTheDocument();
  });

  it('reads in Chinese', async () => {
    i18n.locale = 'zh-CN';
    setup(asked());
    const box = await screen.findByRole('checkbox', { name: '人物的私密资料' });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(/应用申请了这一项。它的权力很大/);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('where the app came from, and when (decision 19, ADR-0035)', () => {
  it('shows when it registered, whether and when it was approved, when it was last used, and a coarse network', async () => {
    setup();
    const region = (await screen.findByRole('heading', { name: 'Where this app came from' }))
      .parentElement as HTMLElement;
    expect(within(region).getByText('Registered')).toBeInTheDocument();
    expect(within(region).getByText('Oct 31, 2026, 5:48 PM')).toBeInTheDocument();
    expect(within(region).getByText('First approved')).toBeInTheDocument();
    expect(
      within(region).getByText('Not yet: approving now is the first time'),
    ).toBeInTheDocument();
    expect(within(region).getByText('Never')).toBeInTheDocument();
    expect(within(region).getByText('Registered from')).toBeInTheDocument();
    expect(within(region).getByText('Network 203.0.113.0/24')).toBeInTheDocument();
    // honest about what the label is
    expect(
      within(region).getByText(
        /The network is a hint, not proof of who the app is: anyone can register an app from anywhere\./,
      ),
    ).toBeInTheDocument();
    // the host it sends the browser back to is the large one above, and not repeated here
    expect(within(region).queryByText('Sends you back to')).not.toBeInTheDocument();
    expect(screen.getByText('claude.ai', { selector: 'strong' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('says "unknown" for an app registered before the network was recorded, and never a made-up value', async () => {
    setup(
      oauthRequest({
        provenance: {
          registered_at: '2026-10-31T18:00:00+08:00',
          approved_at: '2026-10-31T18:05:00+08:00',
          last_used_at: '2026-10-31T19:00:00+08:00',
          registered_from: null,
          redirect_hosts: ['claude.ai'],
        },
        first_time: false,
        client_status: 'approved',
      }),
    );
    expect(await screen.findByText('Unknown (not recorded)')).toBeInTheDocument();
    expect(screen.getByText('Oct 31, 2026, 6:05 PM')).toBeInTheDocument();
    expect(screen.getByText('Oct 31, 2026, 7:00 PM')).toBeInTheDocument();
  });

  it('says "this computer" for the loopback network and shows no address anywhere', async () => {
    setup(
      oauthRequest({
        provenance: {
          registered_at: '2026-10-31T18:00:00+08:00',
          approved_at: null,
          last_used_at: null,
          registered_from: '127.0.0.0/24',
          redirect_hosts: ['127.0.0.1:7777'],
        },
      }),
    );
    expect(await screen.findByText('This computer (127.0.0.0/24)')).toBeInTheDocument();
    // a network, never a host address: no dotted quad ending in a number other than 0 appears as the source
    expect(document.body.textContent).not.toMatch(/203\.0\.113\.\d*[1-9]\b/);
  });

  it('reads in Chinese and passes axe', async () => {
    i18n.locale = 'zh-CN';
    setup();
    expect(await screen.findByRole('heading', { name: '这个应用从哪里来' })).toBeInTheDocument();
    expect(screen.getByText('网络 203.0.113.0/24')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
