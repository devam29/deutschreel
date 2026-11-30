import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortcutFor } from '../src/lib/ui/useShortcuts';

const key = (k: string, extra: Partial<{ ctrlKey: boolean; metaKey: boolean; repeat: boolean }> = {}) => ({
  key: k, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...extra,
});
const page = { tag: 'body', editable: false };

test('keyboard shortcuts on the page', () => {
  assert.deepEqual([' ', '1', '4', 'K', 'k', 'Enter', 'Escape', '?'].map((k) => shortcutFor(key(k), page)), ['space', '1', '4', 'k', 'k', 'enter', 'escape', '?']);
  assert.equal(shortcutFor(key('5'), page), null);
  assert.equal(shortcutFor(key('a'), page), null);
});

test('typing is never interrupted: only Esc works inside a text field', () => {
  const field = { tag: 'input', editable: true };
  for (const k of [' ', '1', 'k', '?', 'Enter']) assert.equal(shortcutFor(key(k), field), null, k);
  assert.equal(shortcutFor(key('Escape'), field), 'escape');
});

test('browser shortcuts, held keys and focused buttons are left alone', () => {
  assert.equal(shortcutFor(key('1', { ctrlKey: true }), page), null);
  assert.equal(shortcutFor(key('k', { metaKey: true }), page), null);
  assert.equal(shortcutFor(key(' ', { repeat: true }), page), null);
  assert.equal(shortcutFor(key('Enter'), { tag: 'button', editable: false }), null, 'the button clicks itself');
  assert.equal(shortcutFor(key('2'), { tag: 'button', editable: false }), '2');
});
