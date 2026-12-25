export type AvatarVideoSlot = 'listening' | 'speaking';

export interface StoredVideoEntry {
  kind: 'blob' | 'url';
  blob?: Blob;
  url?: string;
  name: string;
  updatedAt: number;
}

export interface AvatarVideoState {
  listening: { src: string; name: string; isObjectUrl: boolean } | null;
  speaking: { src: string; name: string; isObjectUrl: boolean } | null;
}

const DB_NAME = 'pec_i_glas_avatar_media';
const DB_VERSION = 1;
const STORE_NAME = 'videos';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Nije moguće otvoriti skladište videa.'));
  });
}

export async function saveAvatarVideoBlob(
  slot: AvatarVideoSlot,
  file: File,
): Promise<string> {
  const db = await openMediaDb();
  const entry: StoredVideoEntry = {
    kind: 'blob',
    blob: file,
    name: file.name || (slot === 'listening' ? 'video-slusanje.mp4' : 'video-govor.mp4'),
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry, slot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju videa.'));
  });
  db.close();
  return URL.createObjectURL(file);
}

export async function saveAvatarVideoUrl(
  slot: AvatarVideoSlot,
  url: string,
): Promise<string> {
  const cleanUrl = url.trim();
  const db = await openMediaDb();
  let displayName = cleanUrl;
  try {
    const parsed = new URL(cleanUrl);
    const tail = parsed.pathname.split('/').filter(Boolean).pop();
    displayName = tail || parsed.hostname;
  } catch {
    // keep raw string
  }

  const entry: StoredVideoEntry = {
    kind: 'url',
    url: cleanUrl,
    name: displayName,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry, slot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju linka.'));
  });
  db.close();
  return cleanUrl;
}

export async function deleteAvatarVideo(slot: AvatarVideoSlot): Promise<void> {
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(slot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Greška pri uklanjanju videa.'));
  });
  db.close();
}

export async function loadAllAvatarVideos(): Promise<AvatarVideoState> {
  const db = await openMediaDb();
  const readSlot = (slot: AvatarVideoSlot) =>
    new Promise<StoredVideoEntry | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(slot);
      req.onsuccess = () => resolve(req.result as StoredVideoEntry | undefined);
      req.onerror = () => reject(req.error);
    });

  const [listeningEntry, speakingEntry] = await Promise.all([
    readSlot('listening'),
    readSlot('speaking'),
  ]);
  db.close();

  const toResolved = (entry?: StoredVideoEntry) => {
    if (!entry) return null;
    if (entry.kind === 'blob' && entry.blob) {
      return {
        src: URL.createObjectURL(entry.blob),
        name: entry.name,
        isObjectUrl: true,
      };
    }
    if (entry.kind === 'url' && entry.url) {
      return {
        src: entry.url,
        name: entry.name,
        isObjectUrl: false,
      };
    }
    return null;
  };

  return {
    listening: toResolved(listeningEntry),
    speaking: toResolved(speakingEntry),
  };
}
