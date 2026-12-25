import type { AlarmLeadMinutes, AlarmRecord, MemoryItem } from '../shared/memoryData';
import {
  DEFAULT_PERSONALITY_SETTINGS,
  sanitizePersonalitySettings,
} from '../shared/personalityData';
import type { PersonalitySettings } from '../shared/personalityData';

const DB_NAME = 'ai_sekretarica_memory_v1';
const DB_VERSION = 1;
const STORE_MEMORIES = 'memories';
const STORE_MEDIA = 'media';
const STORE_ALARMS = 'alarms';
const STORE_SETTINGS = 'settings';

const SETTINGS_KEY = 'alarm_settings';
const PERSONALITY_KEY = 'personality_settings';

export interface AlarmSettings {
  defaultLeadMinutes: AlarmLeadMinutes;
}

function openMemoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEMORIES)) {
        db.createObjectStore(STORE_MEMORIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA);
      }
      if (!db.objectStoreNames.contains(STORE_ALARMS)) {
        db.createObjectStore(STORE_ALARMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Nije moguće otvoriti bazu memorije.'));
  });
}

export async function loadAllMemories(): Promise<MemoryItem[]> {
  const db = await openMemoryDb();
  const items = await new Promise<MemoryItem[]>((resolve, reject) => {
    const tx = db.transaction(STORE_MEMORIES, 'readonly');
    const req = tx.objectStore(STORE_MEMORIES).getAll();
    req.onsuccess = () => resolve((req.result as MemoryItem[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveMemoryItem(
  item: MemoryItem,
  mediaBlob?: Blob | null,
): Promise<void> {
  const db = await openMemoryDb();
  await new Promise<void>((resolve, reject) => {
    const stores = mediaBlob && item.mediaId ? [STORE_MEMORIES, STORE_MEDIA] : [STORE_MEMORIES];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore(STORE_MEMORIES).put(item);
    if (mediaBlob && item.mediaId) {
      tx.objectStore(STORE_MEDIA).put(mediaBlob, item.mediaId);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri čuvanju memorije.'));
  });
  db.close();
}

export async function deleteMemoryItem(
  id: string,
  mediaId?: string,
): Promise<void> {
  const db = await openMemoryDb();
  await new Promise<void>((resolve, reject) => {
    const stores = mediaId ? [STORE_MEMORIES, STORE_MEDIA] : [STORE_MEMORIES];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore(STORE_MEMORIES).delete(id);
    if (mediaId) {
      tx.objectStore(STORE_MEDIA).delete(mediaId);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri brisanju memorije.'));
  });
  db.close();
}

export async function getStoredMediaBlob(mediaId: string): Promise<Blob | null> {
  const db = await openMemoryDb();
  const blob = await new Promise<Blob | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).get(mediaId);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return blob ?? null;
}

export async function loadAllAlarms(): Promise<AlarmRecord[]> {
  const db = await openMemoryDb();
  const items = await new Promise<AlarmRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_ALARMS, 'readonly');
    const req = tx.objectStore(STORE_ALARMS).getAll();
    req.onsuccess = () => resolve((req.result as AlarmRecord[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items.sort((a, b) => a.triggerAtMs - b.triggerAtMs);
}

export async function saveAlarmRecord(alarm: AlarmRecord): Promise<void> {
  const db = await openMemoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ALARMS, 'readwrite');
    tx.objectStore(STORE_ALARMS).put(alarm);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju alarma.'));
  });
  db.close();
}

export async function deleteAlarmRecord(id: string): Promise<void> {
  const db = await openMemoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ALARMS, 'readwrite');
    tx.objectStore(STORE_ALARMS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri brisanju alarma.'));
  });
  db.close();
}

export async function loadAlarmSettings(): Promise<AlarmSettings> {
  try {
    const db = await openMemoryDb();
    const res = await new Promise<AlarmSettings | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
      req.onsuccess = () => resolve(req.result as AlarmSettings | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (res && [15, 30, 45, 60, 90].includes(res.defaultLeadMinutes)) {
      return res;
    }
  } catch {
    // default
  }
  return { defaultLeadMinutes: 45 };
}

export async function saveAlarmSettings(settings: AlarmSettings): Promise<void> {
  const db = await openMemoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju postavki alarma.'));
  });
  db.close();
}

const PERSONALITY_LS_KEY = 'amina_personality_settings_v1';

export function loadPersonalitySettingsSync(): PersonalitySettings {
  try {
    const raw = localStorage.getItem(PERSONALITY_LS_KEY);
    if (raw) {
      return sanitizePersonalitySettings(JSON.parse(raw) as Partial<PersonalitySettings>);
    }
  } catch {
    // ignore
  }
  return DEFAULT_PERSONALITY_SETTINGS;
}

export async function loadPersonalitySettings(): Promise<PersonalitySettings> {
  const lsCopy = loadPersonalitySettingsSync();
  const hasLs = (() => {
    try {
      return Boolean(localStorage.getItem(PERSONALITY_LS_KEY));
    } catch {
      return false;
    }
  })();

  try {
    const db = await openMemoryDb();
    const res = await new Promise<Partial<PersonalitySettings> | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(PERSONALITY_KEY);
      req.onsuccess = () => resolve(req.result as Partial<PersonalitySettings> | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (res && typeof res === 'object') {
      const idbCopy = sanitizePersonalitySettings(res);
      if (hasLs && lsCopy.updatedAt > idbCopy.updatedAt) {
        return lsCopy;
      }
      try {
        localStorage.setItem(PERSONALITY_LS_KEY, JSON.stringify(idbCopy));
      } catch {
        // ignore
      }
      return idbCopy;
    }
  } catch {
    // fallback to localStorage copy
  }
  return lsCopy;
}

export async function savePersonalitySettings(settings: PersonalitySettings): Promise<void> {
  const clean = sanitizePersonalitySettings({
    ...settings,
    updatedAt: settings.updatedAt || new Date().toISOString(),
  });
  try {
    localStorage.setItem(PERSONALITY_LS_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  const db = await openMemoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(clean, PERSONALITY_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju postavki ličnosti.'));
  });
  db.close();
}

export async function clearConversationMemories(): Promise<string[]> {
  const all = await loadAllMemories();
  const toDelete = all.filter((m) => !m.mediaId && (m.category === 'vazni_razgovori' || m.source === 'live_voice'));
  if (toDelete.length === 0) return [];
  const db = await openMemoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEMORIES, 'readwrite');
    const store = tx.objectStore(STORE_MEMORIES);
    for (const item of toDelete) {
      store.delete(item.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri brisanju memorije razgovora.'));
  });
  db.close();
  return toDelete.map((x) => x.id);
}

export async function getStorageUsageInfo(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  availableBytes: number;
}> {
  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const usage = est.usage ?? 0;
      const quota = est.quota ?? 0;
      return {
        usageBytes: usage,
        quotaBytes: quota,
        availableBytes: Math.max(0, quota - usage),
      };
    } catch {
      // ignore
    }
  }
  return { usageBytes: 0, quotaBytes: 0, availableBytes: 0 };
}
