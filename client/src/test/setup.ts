import 'fake-indexeddb/auto'; // Dexie needs IndexedDB, which jsdom doesn't implement.
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { db } from '../lib/db';

// Ant Design responsive observer requires window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// Polyfill ResizeObserver for Ant Design components in jsdom
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Full isolation between tests: AuthContext persists the session to
// localStorage (Step 9), and Dexie's fake-indexeddb-backed tables persist
// across tests in the same file/module otherwise.
afterEach(async () => {
  localStorage.clear();
  try {
    await Promise.allSettled([
      db.patients.clear(),
      db.opdVisits.clear(),
      db.prescriptions.clear(),
      db.invoices.clear(),
      db.syncQueue.clear(),
    ]);
  } catch {
    // Ignore cleanup errors
  }
});

