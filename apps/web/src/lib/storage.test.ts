// Device storage once several people can use one browser (MU.3, ADR-0116 decision 13).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  bindUser,
  clearPersonal,
  lastUser,
  readJson,
  removeKey,
  removePrefix,
  unbindUser,
  userKey,
  writeJson,
} from './storage.js';

const keys = () => Object.keys(localStorage).sort();

beforeEach(() => {
  localStorage.clear();
  unbindUser();
});
afterEach(() => unbindUser());

describe('personal keys live under the account', () => {
  it('keeps the plain keys until an account is bound (older server, fixtures)', () => {
    writeJson('draft:new:reading', { q: 1 });
    expect(keys()).toEqual(['seshatlas:draft:new:reading']);
    expect(userKey('seshatlas.charts.last')).toBe('seshatlas.charts.last');
  });

  it('namespaces drafts, recent cards, the offline stamp and the other personal keys, and the raw chart keys', () => {
    bindUser('u1');
    for (const k of [
      'draft:new:reading',
      'draft:edit:r1',
      'draft:write:r1',
      'draft:paste:r1',
      'recent:method',
      'recent:rectify-screen:c1',
      'offline:warmed',
      'llm:recent',
      'rectify:candidates:sort',
    ])
      writeJson(k, 1);
    localStorage.setItem(userKey('seshatlas.charts.last'), 'bazi');
    localStorage.setItem(userKey('seshatlas.charts.western.layers'), '{}');
    expect(keys().filter((k) => !k.startsWith('seshatlas:u:u1:'))).toEqual(['seshatlas:last-user']);
    expect(keys()).toContain('seshatlas:u:u1:charts.last');
    expect(keys()).toContain('seshatlas:u:u1:charts.western.layers');
    expect(readJson('recent:method')).toBe(1);
    removeKey('recent:method');
    expect(readJson('recent:method')).toBeUndefined();
  });

  it('keeps the theme and the last-user record for the device', () => {
    bindUser('u1');
    writeJson('theme', 'dark');
    expect(localStorage.getItem('seshatlas:theme')).toBe('"dark"');
    expect(lastUser()).toBe('u1');
    bindUser('u2');
    expect(readJson('theme')).toBe('dark');
    expect(lastUser()).toBe('u2');
  });

  it('shows one account nothing of another', () => {
    bindUser('u1');
    writeJson('draft:new:reading', { question: 'private' });
    bindUser('u2');
    expect(readJson('draft:new:reading')).toBeUndefined();
  });
});

describe('clearing', () => {
  it('clearPersonal removes every personal key of every account and the chart keys, and leaves the theme and last-user', () => {
    localStorage.setItem('seshatlas.charts.last', 'old'); // a raw key from before MU.3
    localStorage.setItem('seshatlas:draft:x', '1');
    bindUser('u1');
    writeJson('llm:recent', 1);
    writeJson('theme', 'dark');
    bindUser('u2');
    writeJson('draft:new:reading', 1);
    localStorage.setItem(userKey('seshatlas.charts.ziwei.view'), 'grid');
    localStorage.setItem('unrelated', 'x');
    clearPersonal();
    expect(keys()).toEqual(['seshatlas:last-user', 'seshatlas:theme', 'unrelated']);
  });

  it('removePrefix reaches every account, not only the bound one', () => {
    bindUser('u1');
    writeJson('recent:a', 1);
    writeJson('draft:a', 1);
    bindUser('u2');
    writeJson('recent:b', 1);
    removePrefix('recent:');
    expect(keys().filter((k) => k.includes('recent:'))).toEqual([]);
    expect(keys()).toContain('seshatlas:u:u1:draft:a');
  });
});

describe('upgrade from keys without a namespace', () => {
  const legacy = () => {
    localStorage.setItem('seshatlas:draft:new:reading', '{"question":"mine"}');
    localStorage.setItem('seshatlas:recent:method', '"tarot"');
    localStorage.setItem('seshatlas:llm:recent', '{}');
    localStorage.setItem('seshatlas.charts.last', 'ziwei');
    localStorage.setItem('seshatlas:theme', '"dark"');
  };

  it('moves them under the first account of a device that never recorded one: a one-person diary keeps its drafts', () => {
    legacy();
    bindUser('u1');
    expect(keys()).toEqual([
      'seshatlas:last-user',
      'seshatlas:theme',
      'seshatlas:u:u1:charts.last',
      'seshatlas:u:u1:draft:new:reading',
      'seshatlas:u:u1:llm:recent',
      'seshatlas:u:u1:recent:method',
    ]);
    expect(readJson<{ question: string }>('draft:new:reading')?.question).toBe('mine');
    expect(localStorage.getItem(userKey('seshatlas.charts.last'))).toBe('ziwei');
  });

  it('does not move them once an account was recorded, and does not move them again', () => {
    writeJson('last-user', 'u1');
    legacy();
    bindUser('u1');
    expect(keys()).toContain('seshatlas:draft:new:reading');
    expect(keys()).not.toContain('seshatlas:u:u1:draft:new:reading');
  });
});
