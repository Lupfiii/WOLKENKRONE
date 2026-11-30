// Minimaler IndexedDB-Wrapper für eigene Songs (Chart-JSON + Audio-Blob).
const DB_NAME = 'photone';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB nicht verfügbar'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('songs')) db.createObjectStore('songs');
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('IndexedDB-Fehler'));
    };
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    db =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB-Fehler'));
        t.onabort = () => reject(t.error ?? new Error('Transaktion abgebrochen'));
      }),
  );
}

export const idb = {
  get<T>(store: 'songs' | 'audio', key: string): Promise<T | undefined> {
    return tx<T | undefined>(store, 'readonly', s => s.get(key) as IDBRequest<T | undefined>);
  },
  put(store: 'songs' | 'audio', key: string, value: unknown): Promise<IDBValidKey> {
    return tx(store, 'readwrite', s => s.put(value, key));
  },
  delete(store: 'songs' | 'audio', key: string): Promise<undefined> {
    return tx(store, 'readwrite', s => s.delete(key) as IDBRequest<undefined>);
  },
  keys(store: 'songs' | 'audio'): Promise<IDBValidKey[]> {
    return tx(store, 'readonly', s => s.getAllKeys());
  },
  all<T>(store: 'songs' | 'audio'): Promise<T[]> {
    return tx<T[]>(store, 'readonly', s => s.getAll() as IDBRequest<T[]>);
  },
};
