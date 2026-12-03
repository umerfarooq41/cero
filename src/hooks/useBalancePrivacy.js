import { useSyncExternalStore } from 'react';

const key = 'cero.hideBalances';
const subscribers = new Set();
let fallback;

function read() {
  if (typeof window === 'undefined') return false;
  if (fallback !== undefined) return fallback;
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function subscribe(listener) {
  subscribers.add(listener);
  function handleStorage(event) {
    if (event.key === key || event.key === null) listener();
  }
  window.addEventListener('storage', handleStorage);
  return () => {
    subscribers.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

function setHideBalances(value) {
  const next = Boolean(value);
  try {
    window.localStorage.setItem(key, String(next));
    fallback = undefined;
  } catch {
    // Retain the preference for this session if storage is unavailable.
    fallback = next;
  }
  subscribers.forEach(listener => listener());
}

export default function useBalancePrivacy() {
  return [useSyncExternalStore(subscribe, read, () => false), setHideBalances];
}
