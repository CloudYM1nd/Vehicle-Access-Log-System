"use client";

export interface QueuedPatrolScan {
  clientScanId: string;
  sessionId: string;
  checkpointQr: string;
  checkpointLabel?: string;
  scannedAt: string;
  photoDataUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  note?: string | null;
  isAbnormal: boolean;
}

const DB_NAME = "val_guard_tour_offline_v1";
const STORE_NAME = "pending_scans";
const FALLBACK_STORAGE_KEY = "val_guard_tour_pending_scans_v1";

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "clientScanId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readFallback(): QueuedPatrolScan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as QueuedPatrolScan[]) : [];
  } catch {
    return [];
  }
}

function writeFallback(items: QueuedPatrolScan[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in fallback mode
  }
}

export async function enqueueOfflinePatrolScan(
  scan: QueuedPatrolScan,
): Promise<void> {
  if (!isIndexedDbAvailable()) {
    const items = readFallback().filter(
      (i) => i.clientScanId !== scan.clientScanId,
    );
    items.push(scan);
    writeFallback(items);
    return;
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(scan);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const items = readFallback().filter(
      (i) => i.clientScanId !== scan.clientScanId,
    );
    items.push(scan);
    writeFallback(items);
  }
}

export async function listOfflinePatrolScans(): Promise<QueuedPatrolScan[]> {
  if (!isIndexedDbAvailable()) return readFallback();

  try {
    const db = await openDb();
    const items = await new Promise<QueuedPatrolScan[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as QueuedPatrolScan[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => a.scannedAt.localeCompare(b.scannedAt));
  } catch {
    return readFallback();
  }
}

export async function removeOfflinePatrolScans(
  clientScanIds: string[],
): Promise<void> {
  if (clientScanIds.length === 0) return;
  const idSet = new Set(clientScanIds);

  if (!isIndexedDbAvailable()) {
    writeFallback(readFallback().filter((i) => !idSet.has(i.clientScanId)));
    return;
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const id of clientScanIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    writeFallback(readFallback().filter((i) => !idSet.has(i.clientScanId)));
  }
}
