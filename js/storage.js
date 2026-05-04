// storage.js — IndexedDB wrapper for takes.

const DB_NAME = 'musiketch';
const DB_VERSION = 1;
const STORE = 'takes';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('recordedAt', 'recordedAt');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    let result;
    Promise.resolve(fn(store)).then((r) => (result = r));
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export async function saveTake(take) {
  return tx('readwrite', (store) => {
    return new Promise((resolve, reject) => {
      const req = take.id ? store.put(take) : store.add(take);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
}

export async function listTakes() {
  return tx('readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const items = req.result || [];
        items.sort((a, b) => b.recordedAt - a.recordedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  });
}

export async function getTake(id) {
  return tx('readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
}

export async function deleteTake(id) {
  return tx('readwrite', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });
}

export async function storageEstimate() {
  if (navigator.storage?.estimate) {
    const e = await navigator.storage.estimate();
    return e;
  }
  return null;
}
