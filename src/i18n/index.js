import { useCallback, useSyncExternalStore } from 'react';
import { EN_DICT } from './dict/index.js';
import PATTERNS from './dict/patterns.js';

// Arabic is the source language; English is looked up by the Arabic text.
// If a string has no English entry, the Arabic text is shown as-is.
//
// The chosen language lives in sessionStorage, not localStorage: Arabic is the
// default on every fresh visit (and on every new tab), and a manual switch only
// lasts for that tab's visit. A stored `en` can no longer make the whole
// platform open in English for whoever uses that browser next.
export const LANG_KEY = 'icpc.lang';
export const LANGS = ['ar', 'en'];

const TITLES = {
  ar: 'ICPC Hub — منصة تدريب وإدارة مسابقات ICPC',
  en: 'ICPC Hub — ICPC training and contest management',
};

function readStored() {
  try {
    const v = globalThis.sessionStorage?.getItem(LANG_KEY);
    return v === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

let current = readStored();
const listeners = new Set();

function applyDocument(lang) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'en' ? 'ltr' : 'rtl';
  document.title = TITLES[lang];
}

applyDocument(current);

export function getLanguage() {
  return current;
}

export function setLanguage(next) {
  const lang = next === 'en' ? 'en' : 'ar';
  if (lang === current) return;
  current = lang;
  try {
    globalThis.sessionStorage?.setItem(LANG_KEY, lang);
  } catch {
    /* storage may be blocked; the switch still works for this visit */
  }
  applyDocument(lang);
  listeners.forEach((fn) => fn());
}

export function toggleLanguage() {
  setLanguage(current === 'ar' ? 'en' : 'ar');
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Plain translation (usable outside components, e.g. in adapters).
// Placeholders look like {name} and are filled from vars.
// Exact dictionary first, then pattern rules for strings built at runtime.
function lookup(text) {
  if (EN_DICT[text] !== undefined) return EN_DICT[text];
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m, lookup);
  }
  return text;
}

// الإنجليزية: «1 days» غلط. القاموس والأنماط بترجّع الجمع دايمًا، فبنصلّح
// المفرد بعد التعويض في مكان واحد — بيغطي النصوص الجاهزة والأنماط معًا.
const SINGULAR = {
  days: 'day',
  problems: 'problem',
  attempts: 'attempt',
  teams: 'team',
  contests: 'contest',
  tests: 'test',
  hours: 'hour',
  minutes: 'minute',
  submissions: 'submission',
  members: 'member',
  users: 'user',
  weeks: 'week',
  items: 'item',
  rounds: 'round',
};

function singularizeEnglish(out) {
  return out.replace(/\b1 (days|problems|attempts|teams|contests|tests|hours|minutes|submissions|members|users|weeks|items|rounds)\b/g, (m, plural) => `1 ${SINGULAR[plural]}`);
}

export function translate(text, vars) {
  if (typeof text !== 'string') return text;
  let out = current === 'en' ? lookup(text) : text;
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined ? String(vars[key]) : m));
  }
  return current === 'en' ? singularizeEnglish(out) : out;
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, getLanguage, getLanguage);
}

// Returns t(arabicText, vars). Its identity changes with the language so
// memoised values that depend on it recompute after a switch.
export function useT() {
  const lang = useLanguage();
  return useCallback((text, vars) => translate(text, vars), [lang]);
}
