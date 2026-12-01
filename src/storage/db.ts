// Minimal promise wrapper around IndexedDB (no dependency). Attempts and assessments stay on the phone.

const DB_NAME = 'squat-poc';
const DB_VERSION = 1;
export const STORE_ASSESSMENTS = 'assessments';
export const STORE_ATTEMPTS = 'attempts';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ASSESSMENTS)) {
        db.createObjectStore(STORE_ASSESSMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ATTEMPTS)) {
        const s = db.createObjectStore(STORE_ATTEMPTS, { keyPath: 'id' });
        s.createIndex('assessmentId', 'assessmentId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function put<T>(store: string, value: T): Promise<void> {
  const db = await openDb();
  await wrap(db.transaction(store, 'readwrite').objectStore(store).put(value));
}

export async function get<T>(store: string, key: string): Promise<T | undefined> {
  const db = await openDb();
  return (await wrap(db.transaction(store, 'readonly').objectStore(store).get(key))) as T | undefined;
}

export async function getAll<T>(store: string): Promise<T[]> {
  const db = await openDb();
  return (await wrap(db.transaction(store, 'readonly').objectStore(store).getAll())) as T[];
}

export async function getAllByIndex<T>(store: string, index: string, key: string): Promise<T[]> {
  const db = await openDb();
  return (await wrap(db.transaction(store, 'readonly').objectStore(store).index(index).getAll(key))) as T[];
}

export async function del(store: string, key: string): Promise<void> {
  const db = await openDb();
  await wrap(db.transaction(store, 'readwrite').objectStore(store).delete(key));
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
