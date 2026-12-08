// One-line messages that slide in at the top. Call toast() from anywhere.
import { useSyncExternalStore } from 'react';

let current = null;
let timer = null;
let n = 0;
const subs = new Set();
const set = (v) => { current = v; subs.forEach((f) => f()); };

export function toast(text, { ms = 2600, tone = 'plain' } = {}) {
  clearTimeout(timer);
  set({ id: ++n, text, tone });
  if (ms) timer = setTimeout(() => set(null), ms);
}
export const hideToast = () => set(null);
export const useToast = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
