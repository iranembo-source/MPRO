import type { SavedJobState } from '../../shared/types.ts';

const DB_NAME = 'persian-srt-rewriter-db';
const STORE_NAME = 'jobs';
const CURRENT_KEY = 'current-job';
const FALLBACK_LS_KEY = 'persian-srt-rewriter-current-job';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

export async function saveJobState(state: SavedJobState): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, CURRENT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Fallback to localStorage for environments where IndexedDB is restricted
    try {
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors silently — UI keeps running in memory
    }
  }
}

export async function loadJobState(): Promise<SavedJobState | null> {
  try {
    const db = await openDb();
    const result = await new Promise<SavedJobState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(CURRENT_KEY);
      req.onsuccess = () => resolve((req.result as SavedJobState) ?? null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
    if (result && result.version === 1 && Array.isArray(result.blocks)) {
      return result;
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedJobState;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.blocks)) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export async function clearJobState(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(CURRENT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // Ignore
  }
}
