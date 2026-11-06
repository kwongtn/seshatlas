import { describe, expect, it } from 'vitest';
import { i18n } from '../i18n/index.svelte.js';
import { actionOf, isolate, scopeList } from './words.js';

describe('what a refused call tried to do, in words', () => {
  it('has a sentence for every tool of the server', async () => {
    i18n.locale = 'en';
    // the tool names come from the MCP package, so a new tool without a sentence fails here
    const { TOOLS } = await import('../../../../../packages/mcp/src/tools.js');
    for (const tool of TOOLS) {
      const sentence = actionOf(tool.name);
      expect(sentence, tool.name).not.toMatch(/^use “/);
      expect(sentence, tool.name).not.toContain(tool.name);
    }
  });

  it('describes resources and prompts of this server', () => {
    i18n.locale = 'en';
    expect(actionOf('resource:deck')).toBe('open a deck by its address');
    expect(actionOf('resource:entity')).toBe('open a person or thing by its address');
    expect(actionOf('prompt:tpl.standard-tarot')).toBe(
      'use the prompt “tpl.standard-tarot”, which builds the text of a reading',
    );
  });

  it('names an unknown tool plainly, as text, and caps it', () => {
    i18n.locale = 'en';
    expect(actionOf('do_something_new')).toBe('use “do_something_new”');
    const long = actionOf(`<b>${'x'.repeat(200)}`);
    expect(long).toContain('<b>');
    expect([...long].length).toBeLessThan(80);
  });

  it('is in Chinese too', () => {
    i18n.locale = 'zh-CN';
    expect(actionOf('search_readings')).toBe('搜索你的占卜');
    expect(actionOf('resource:spread')).toBe('通过地址打开一个牌阵');
    i18n.locale = 'en';
  });

  it('lists scopes as words and isolates a name inside a sentence', () => {
    i18n.locale = 'en';
    expect(scopeList(['readings:read'])).toBe('Your readings');
    expect(scopeList([])).toBe('');
    expect(isolate('Claude')).toBe('⁨Claude⁩');
  });
});
