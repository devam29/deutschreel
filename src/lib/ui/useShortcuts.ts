'use client';

import { useEffect, useRef } from 'react';

/*
 * Keyboard shortcuts for missions and drills (laptop). Keys:
 *   space, enter, escape, 1 2 3 4, k, ?
 * Typing is never interrupted: in a text field only Escape counts (Enter belongs to the form),
 * and Space / Enter on a focused button or link stay that button's own click.
 */

export type ShortcutKey = 'space' | 'enter' | 'escape' | '1' | '2' | '3' | '4' | 'k' | '?';
export type Shortcuts = Partial<Record<ShortcutKey, () => void>>;

export function shortcutFor(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat: boolean }, target: { tag: string; editable: boolean }): ShortcutKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const key = e.key === ' ' ? 'space' : e.key.toLowerCase();
  if (!['space', 'enter', 'escape', '1', '2', '3', '4', 'k', '?'].includes(key)) return null;
  const typing = target.editable;
  if (typing && key !== 'escape') return null;
  if ((key === 'space' || key === 'enter') && ['button', 'a', 'summary'].includes(target.tag)) return null;
  return key as ShortcutKey;
}

export function useShortcuts(shortcuts: Shortcuts, enabled = true) {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName.toLowerCase() ?? '';
      const writable = (tag === 'input' || tag === 'textarea') && !(el as HTMLInputElement).readOnly;
      const editable = Boolean(el && (el.isContentEditable || writable));
      const key = shortcutFor(e, { tag, editable });
      const run = key && latest.current[key];
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
