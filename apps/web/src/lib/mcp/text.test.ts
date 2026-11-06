import { describe, expect, it } from 'vitest';
import { i18n } from '../i18n/index.svelte.js';
import { describe as describeEvent } from './audit.js';
import { groupScopes } from './scopes.js';
import { codeCommand, desktopConfig, serverUrl } from './snippets.js';
import { auditEvent } from './test-fixtures.js';
import { leadsTo, plainName } from './text.js';

describe('plainName', () => {
  it('strips control, bidi and zero-width characters and caps the length', () => {
    expect(plainName('Cla‮ude​\u0007')).toBe('Claude');
    expect(plainName('  Claude  ')).toBe('Claude');
    const long = plainName('A'.repeat(500));
    expect([...long]).toHaveLength(80);
    expect(long.endsWith('…')).toBe(true);
    expect(plainName('日本語'.repeat(40))).toHaveLength(80);
  });
});

describe('leadsTo', () => {
  const registered = 'https://claude.ai/api/mcp/auth_callback';
  it('accepts the registered address with the code, state and iss added', () => {
    expect(leadsTo(`${registered}?code=abc&state=s&iss=https%3A%2F%2Fj.example`, registered)).toBe(
      true,
    );
  });
  it('refuses another host, path, scheme or a lookalike', () => {
    for (const bad of [
      'https://evil.example/api/mcp/auth_callback?code=x',
      'https://claude.ai/other?code=x',
      'http://claude.ai/api/mcp/auth_callback?code=x',
      'https://claude.ai.evil.example/api/mcp/auth_callback?code=x',
      'javascript:alert(1)',
      'not a url',
    ])
      expect(leadsTo(bad, registered), bad).toBe(false);
  });
});

describe('snippets', () => {
  it('puts the url and token in both clients and keeps the config valid JSON', () => {
    const json = JSON.parse(desktopConfig('http://localhost:8731', 'slp_abc'));
    expect(json.mcpServers.seshatlas.env).toEqual({
      SESHATLAS_URL: 'http://localhost:8731',
      SESHATLAS_TOKEN: 'slp_abc',
    });
    expect(json.mcpServers.seshatlas.command).toBe('node');
    expect(codeCommand('http://localhost:8731', 'slp_abc')).toContain(
      '--env SESHATLAS_URL=http://localhost:8731 --env SESHATLAS_TOKEN=slp_abc',
    );
  });
  it('turns the MCP address into the bridge URL', () => {
    expect(serverUrl('https://journal.example/mcp')).toBe('https://journal.example');
    expect(serverUrl('http://127.0.0.1:8731/mcp')).toBe('http://127.0.0.1:8731');
    expect(serverUrl(null, 'http://x.test')).toBe('http://x.test');
  });
});

describe('scope groups', () => {
  it('orders read, people, write and leaves out empty groups', () => {
    const g = groupScopes([
      { scope: 'interpretations:write' as const },
      { scope: 'readings:read' as const },
      { scope: 'entities:read_sensitive' as const },
    ]);
    expect(g.map((x) => x.group)).toEqual(['read', 'people', 'write']);
    expect(groupScopes([{ scope: 'packs:read' as const }]).map((x) => x.group)).toEqual(['read']);
  });
});

describe('audit sentences', () => {
  it('describes a tool call and shows only the allowed details', () => {
    i18n.locale = 'en';
    const line = describeEvent(
      auditEvent(1, {
        details: {
          tool: 'get_reading',
          result: 'FORBIDDEN',
          ids: ['a', 'b', 'c'],
          body: 'secret text',
        },
      }),
    );
    expect(line.result).toBe('FORBIDDEN');
    expect(line.moreIds).toBe(2);
    expect(line.sentence).toContain('get_reading');
    expect(JSON.stringify(line)).not.toContain('secret text');
  });
  it('says what the owner decided, in both languages', () => {
    const accepted = auditEvent(2, {
      actor: 'user',
      action: 'interpretation.accepted',
      target_type: 'interpretation',
      details: { edited: true, predictions: 2, client_id: 'mcp_claude' },
    });
    i18n.locale = 'en';
    expect(describeEvent(accepted).sentence).toBe(
      'You accepted an interpretation after editing it.',
    );
    expect(describeEvent(accepted).notes).toEqual(['2 predictions created']);
    i18n.locale = 'zh-CN';
    expect(describeEvent(accepted).sentence).toBe('你采纳了一条解读（修改后采纳）。');
    i18n.locale = 'en';
  });
});
