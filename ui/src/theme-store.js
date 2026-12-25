import { useSyncExternalStore } from 'react';

const EVENT = 'fieldwork:theme';

export function currentTheme() {
  if (typeof window === 'undefined') return 'light';
  if (window.FieldworkTheme) return window.FieldworkTheme.get();
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function subscribe(onChange) {
  const onStorage = (event) => {
    if (event.key !== 'fieldwork.theme' || !window.FieldworkTheme) return;
    const next = event.newValue === 'dark' ? 'dark' : 'light';
    window.FieldworkTheme.set(next, { persist: false });
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useTheme() {
  return useSyncExternalStore(subscribe, currentTheme, () => 'light');
}

export function applyTheme(theme, origin) {
  const next = theme === 'dark' ? 'dark' : 'light';
  if (window.FieldworkTheme) return window.FieldworkTheme.set(next, origin ? { origin } : undefined);
  const root = document.documentElement;
  root.dataset.theme = next;
  try { localStorage.setItem('fieldwork.theme', next); } catch (error) {}
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { theme: next } }));
  return next;
}

export function toggleTheme(origin) {
  if (window.FieldworkTheme) return window.FieldworkTheme.toggle(origin);
  return applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', origin);
}
