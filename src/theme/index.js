import { useSyncExternalStore } from 'react';

// الوضع الداكن هو الافتراضي (الشكل الأصلي). الاختيار بيتحفظ في localStorage.
// public/theme-init.js بيطبّق الاختيار قبل أول رسم، والملف ده بيكمّل بعد التحميل.
export const THEME_KEY = 'icpc.theme';
export const THEMES = ['dark', 'light'];

function readStored() {
  try {
    const v = globalThis.localStorage?.getItem(THEME_KEY);
    return v === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

let current = readStored();
const listeners = new Set();

function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
}

applyTheme(current);

export function getTheme() {
  return current;
}

export function setTheme(next) {
  const theme = next === 'light' ? 'light' : 'dark';
  if (theme === current) return;
  current = theme;
  try {
    globalThis.localStorage?.setItem(THEME_KEY, theme);
  } catch {
    /* storage may be blocked; the switch still works for this visit */
  }
  applyTheme(theme);
  listeners.forEach((fn) => fn());
}

export function toggleTheme() {
  setTheme(current === 'dark' ? 'light' : 'dark');
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme, getTheme);
}
