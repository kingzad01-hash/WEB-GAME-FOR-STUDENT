import { doc, getDoc } from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import type { DokkaiCase, KaiwaScene, KanjiItem } from '../types/app';

export type ContentPartType = 'kanji' | 'kaiwa' | 'dokkai';

export interface ContentMetaState {
  version: number;
  stepsAvailable: number[];
  loadedFromServer: boolean;
  fromCache: boolean;
  updatedAtMs: number;
}

interface StoredMetaRecord {
  key: 'current';
  version: number;
  stepsAvailable: number[];
  updatedAtMs: number;
}

interface StoredPartRecord {
  key: string;
  version: number;
  stepId: number;
  part: ContentPartType;
  items: unknown[];
  updatedAtMs: number;
}

export class ContentUnavailableError extends Error {
  readonly stepId: number;
  readonly part?: ContentPartType;

  constructor(
    stepId: number,
    part?: ContentPartType,
    message = 'Konten segera hadir',
  ) {
    super(message);
    this.name = 'ContentUnavailableError';
    this.stepId = stepId;
    this.part = part;
  }
}

export class ContentOfflineError extends Error {
  constructor(
    message = 'Kamu sedang offline dan materi belum tersimpan di perangkat. Periksa koneksi internet lalu tekan Coba Lagi.',
  ) {
    super(message);
    this.name = 'ContentOfflineError';
  }
}

const IDB_NAME = 'yura_content_cache_v1';
const IDB_VERSION = 1;
const STORE_META = 'meta';
const STORE_PARTS = 'parts';
const META_KEY = 'current';

let memoryMeta: ContentMetaState | null = null;
let memoryMetaPromise: Promise<ContentMetaState> | null = null;
const memoryParts = new Map<string, { version: number; items: unknown[] }>();
const memoryPartPromises = new Map<string, Promise<unknown[]>>();

function padStep(stepId: number): string {
  return String(Math.max(2, Math.min(15, Math.floor(stepId)))).padStart(2, '0');
}

function makePartKey(stepId: number, part: ContentPartType): string {
  return `step${padStep(stepId)}_${part}`;
}

export function isOfflineLikeError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'network-request-failed'
  ) {
    return true;
  }
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable') ||
    msg.includes('client is offline')
  );
}

function openContentDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_META)) {
          database.createObjectStore(STORE_META, { keyPath: 'key' });
        }
        if (!database.objectStoreNames.contains(STORE_PARTS)) {
          database.createObjectStore(STORE_PARTS, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.error('Gagal membuka cache IndexedDB konten:', request.error);
        resolve(null);
      };
    } catch (error) {
      console.error('IndexedDB konten tidak tersedia:', error);
      resolve(null);
    }
  });
}

async function idbGetMeta(): Promise<StoredMetaRecord | null> {
  const database = await openContentDb();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_META, 'readonly');
      const store = tx.objectStore(STORE_META);
      const req = store.get(META_KEY);
      req.onsuccess = () => resolve((req.result as StoredMetaRecord) || null);
      req.onerror = () => {
        console.error('Gagal membaca meta konten dari IndexedDB:', req.error);
        resolve(null);
      };
    } catch (error) {
      console.error('Gagal membaca meta konten dari IndexedDB:', error);
      resolve(null);
    } finally {
      database.close();
    }
  });
}

async function idbPutMeta(record: StoredMetaRecord): Promise<void> {
  const database = await openContentDb();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_META, 'readwrite');
      const store = tx.objectStore(STORE_META);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        console.error('Gagal menyimpan meta konten ke IndexedDB:', tx.error);
        resolve();
      };
    } catch (error) {
      console.error('Gagal menyimpan meta konten ke IndexedDB:', error);
      resolve();
    } finally {
      database.close();
    }
  });
}

async function idbGetPart(key: string): Promise<StoredPartRecord | null> {
  const database = await openContentDb();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_PARTS, 'readonly');
      const store = tx.objectStore(STORE_PARTS);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as StoredPartRecord) || null);
      req.onerror = () => {
        console.error(`Gagal membaca cache IndexedDB (${key}):`, req.error);
        resolve(null);
      };
    } catch (error) {
      console.error(`Gagal membaca cache IndexedDB (${key}):`, error);
      resolve(null);
    } finally {
      database.close();
    }
  });
}

async function idbPutPart(record: StoredPartRecord): Promise<void> {
  const database = await openContentDb();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_PARTS, 'readwrite');
      const store = tx.objectStore(STORE_PARTS);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        console.error(`Gagal menyimpan cache IndexedDB (${record.key}):`, tx.error);
        resolve();
      };
    } catch (error) {
      console.error(`Gagal menyimpan cache IndexedDB (${record.key}):`, error);
      resolve();
    } finally {
      database.close();
    }
  });
}

async function idbClearParts(): Promise<void> {
  const database = await openContentDb();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_PARTS, 'readwrite');
      tx.objectStore(STORE_PARTS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        console.error('Gagal membersihkan cache parts IndexedDB:', tx.error);
        resolve();
      };
    } catch (error) {
      console.error('Gagal membersihkan cache parts IndexedDB:', error);
      resolve();
    } finally {
      database.close();
    }
  });
}

export function getCachedContentMetaSync(): ContentMetaState | null {
  return memoryMeta;
}

export function invalidateContentMetaMemoryCache(): void {
  memoryMeta = null;
  memoryMetaPromise = null;
  memoryParts.clear();
  memoryPartPromises.clear();
}

export async function readCachedContentMetaOnly(): Promise<ContentMetaState | null> {
  if (memoryMeta) return memoryMeta;
  const cached = await idbGetMeta();
  if (!cached) return null;
  const state: ContentMetaState = {
    version: cached.version,
    stepsAvailable: cached.stepsAvailable,
    loadedFromServer: false,
    fromCache: true,
    updatedAtMs: cached.updatedAtMs,
  };
  memoryMeta = state;
  return state;
}

/**
 * Membaca content/meta (version, stepsAvailable) dari Firestore saat aplikasi dibuka,
 * melakukan invalidasi cache IndexedDB + memori jika version berubah, serta fallback
 * ke IndexedDB jika sedang offline.
 */
export async function loadContentMeta(options?: {
  forceRefresh?: boolean;
}): Promise<ContentMetaState> {
  const forceRefresh = options?.forceRefresh === true;

  if (!forceRefresh && memoryMeta?.loadedFromServer) {
    return memoryMeta;
  }

  if (!forceRefresh && memoryMetaPromise) {
    return memoryMetaPromise;
  }

  const run = async (): Promise<ContentMetaState> => {
    const cachedMeta = await idbGetMeta();

    // Jika belum masuk akun (mis. sebelum login selesai), pakai cache bila ada
    if (!auth.currentUser) {
      if (cachedMeta) {
        const cachedState: ContentMetaState = {
          version: cachedMeta.version,
          stepsAvailable: cachedMeta.stepsAvailable,
          loadedFromServer: false,
          fromCache: true,
          updatedAtMs: cachedMeta.updatedAtMs,
        };
        memoryMeta = cachedState;
        return cachedState;
      }
      throw new ContentOfflineError(
        'Masuk ke akun terlebih dahulu untuk memuat materi perjalanan.',
      );
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineErr = new ContentOfflineError(
        'Kamu sedang offline dan daftar materi belum tersimpan di perangkat. Hubungkan internet lalu tekan Coba Lagi.',
      );
      console.error('Offline saat membaca content/meta:', offlineErr);
      if (cachedMeta) {
        const fallbackState: ContentMetaState = {
          version: cachedMeta.version,
          stepsAvailable: cachedMeta.stepsAvailable,
          loadedFromServer: false,
          fromCache: true,
          updatedAtMs: cachedMeta.updatedAtMs,
        };
        memoryMeta = fallbackState;
        return fallbackState;
      }
      throw offlineErr;
    }

    try {
      const snap = await getDoc(doc(db, 'content', 'meta'));
      const raw = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
      const nextVersion =
        typeof raw.version === 'number' && Number.isFinite(raw.version)
          ? Math.max(0, Math.floor(raw.version))
          : 0;
      const stepsAvailable = Array.isArray(raw.stepsAvailable)
        ? Array.from(
            new Set(
              raw.stepsAvailable
                .map((v) => Number(v))
                .filter((n) => Number.isInteger(n) && n >= 2 && n <= 15),
            ),
          ).sort((a, b) => a - b)
        : [];

      const versionChanged =
        cachedMeta !== null && cachedMeta.version !== nextVersion;

      if (versionChanged) {
        memoryParts.clear();
        await idbClearParts();
      }

      const nowMs = Date.now();
      await idbPutMeta({
        key: META_KEY,
        version: nextVersion,
        stepsAvailable,
        updatedAtMs: nowMs,
      });

      const nextState: ContentMetaState = {
        version: nextVersion,
        stepsAvailable,
        loadedFromServer: true,
        fromCache: false,
        updatedAtMs: nowMs,
      };
      memoryMeta = nextState;
      return nextState;
    } catch (error) {
      console.error('Gagal membaca content/meta dari Firestore:', error);

      if (isOfflineLikeError(error)) {
        if (cachedMeta) {
          const fallbackState: ContentMetaState = {
            version: cachedMeta.version,
            stepsAvailable: cachedMeta.stepsAvailable,
            loadedFromServer: false,
            fromCache: true,
            updatedAtMs: cachedMeta.updatedAtMs,
          };
          memoryMeta = fallbackState;
          return fallbackState;
        }
        throw new ContentOfflineError(
          'Kamu sedang offline dan daftar materi belum tersimpan di perangkat. Hubungkan internet lalu tekan Coba Lagi.',
        );
      }

      handleFirestoreError(error, OperationType.GET, 'content/meta');
    }
  };

  memoryMetaPromise = run().finally(() => {
    memoryMetaPromise = null;
  });

  return memoryMetaPromise;
}

function normalizeKanjiItems(rawItems: unknown[]): KanjiItem[] {
  return rawItems.filter(Boolean).map((raw) => raw as KanjiItem);
}

function normalizeKaiwaScenes(rawItems: unknown[]): KaiwaScene[] {
  return rawItems.filter(Boolean).map((raw) => raw as KaiwaScene);
}

function normalizeDokkaiCases(rawItems: unknown[]): DokkaiCase[] {
  return rawItems.filter(Boolean).map((raw) => {
    const item = raw as Record<string, unknown>;
    const rawQuestions = Array.isArray(item.questions) ? item.questions : [];
    const normalizedQuestions = rawQuestions.map((qRaw) => {
      const q = (qRaw && typeof qRaw === 'object' ? qRaw : {}) as Record<
        string,
        unknown
      >;
      const options = Array.isArray(q.options) ? q.options.map(String) : [];
      let answerStr = '';
      if (typeof q.answer === 'number' && Number.isInteger(q.answer)) {
        answerStr = options[q.answer] ?? options[0] ?? '';
      } else if (typeof q.answer === 'string') {
        answerStr = q.answer;
      }
      return {
        id: String(q.id ?? ''),
        prompt_id: String(q.prompt_id ?? ''),
        options,
        answer: answerStr,
        clueIds: Array.isArray(q.clueIds) ? q.clueIds.map(String) : [],
        explanation_id: String(q.explanation_id ?? ''),
      };
    });

    return {
      ...(item as unknown as DokkaiCase),
      questions: normalizedQuestions,
    };
  });
}

function normalizePartItems<T>(part: ContentPartType, rawItems: unknown[]): T[] {
  if (part === 'kanji') return normalizeKanjiItems(rawItems) as unknown as T[];
  if (part === 'kaiwa') return normalizeKaiwaScenes(rawItems) as unknown as T[];
  return normalizeDokkaiCases(rawItems) as unknown as T[];
}

/**
 * Memuat dokumen content/step{XX}_{part} berstatus published secara malas,
 * memakai cache memori dan IndexedDB berdasarkan nomor version dari content/meta.
 */
async function loadPublishedStepPart<T>(
  stepId: number,
  part: ContentPartType,
): Promise<T[]> {
  const safeStep = Math.floor(stepId);
  if (!Number.isInteger(safeStep) || safeStep < 2 || safeStep > 15) {
    throw new ContentUnavailableError(safeStep, part, 'Konten segera hadir');
  }

  const meta = await loadContentMeta();
  if (!meta.stepsAvailable.includes(safeStep)) {
    throw new ContentUnavailableError(safeStep, part, 'Konten segera hadir');
  }

  const cacheKey = makePartKey(safeStep, part);

  // 1) Cek cache memori
  const memEntry = memoryParts.get(cacheKey);
  if (
    memEntry &&
    (memEntry.version === meta.version || meta.fromCache)
  ) {
    return normalizePartItems<T>(part, memEntry.items);
  }

  // 2) Deduplikasi permintaan berjalan
  const inflight = memoryPartPromises.get(cacheKey);
  if (inflight) {
    const items = await inflight;
    return normalizePartItems<T>(part, items);
  }

  const fetchAndCache = async (): Promise<unknown[]> => {
    // 3) Cek IndexedDB (baca ulang dari server hanya bila version berbeda)
    const idbEntry = await idbGetPart(cacheKey);
    if (
      idbEntry &&
      Array.isArray(idbEntry.items) &&
      (idbEntry.version === meta.version || meta.fromCache)
    ) {
      memoryParts.set(cacheKey, {
        version: idbEntry.version,
        items: idbEntry.items,
      });
      return idbEntry.items;
    }

    if (meta.fromCache && !idbEntry) {
      throw new ContentOfflineError(
        `Kamu sedang offline dan konten STEP ${safeStep} belum tersimpan di perangkat. Hubungkan internet lalu tekan Coba Lagi.`,
      );
    }

    const baseDocId = makePartKey(safeStep, part);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineErr = new ContentOfflineError(
        `Kamu sedang offline dan konten STEP ${safeStep} belum tersimpan di perangkat. Hubungkan internet lalu tekan Coba Lagi.`,
      );
      console.error(`Offline saat memuat content/${baseDocId}:`, offlineErr);
      if (idbEntry && Array.isArray(idbEntry.items)) {
        memoryParts.set(cacheKey, {
          version: idbEntry.version,
          items: idbEntry.items,
        });
        return idbEntry.items;
      }
      throw offlineErr;
    }

    try {
      const baseSnap = await getDoc(doc(db, 'content', baseDocId));
      if (!baseSnap.exists()) {
        throw new ContentUnavailableError(safeStep, part, 'Konten segera hadir');
      }

      const baseData = baseSnap.data() as Record<string, unknown>;
      if (baseData.status !== 'published') {
        throw new ContentUnavailableError(safeStep, part, 'Konten segera hadir');
      }

      const allItems: unknown[] = Array.isArray(baseData.items)
        ? [...baseData.items]
        : [];

      const totalChunks =
        typeof baseData.totalChunks === 'number' && baseData.totalChunks > 1
          ? Math.min(50, Math.floor(baseData.totalChunks))
          : 1;

      if (totalChunks > 1) {
        const extraSnaps = await Promise.all(
          Array.from({ length: totalChunks - 1 }, (_, idx) =>
            getDoc(doc(db, 'content', `${baseDocId}_part${idx + 2}`)),
          ),
        );
        for (const extraSnap of extraSnaps) {
          if (!extraSnap.exists()) continue;
          const extraData = extraSnap.data() as Record<string, unknown>;
          if (
            extraData.status === 'published' &&
            Array.isArray(extraData.items)
          ) {
            allItems.push(...extraData.items);
          }
        }
      }

      if (allItems.length === 0) {
        throw new ContentUnavailableError(safeStep, part, 'Konten segera hadir');
      }

      memoryParts.set(cacheKey, {
        version: meta.version,
        items: allItems,
      });
      await idbPutPart({
        key: cacheKey,
        version: meta.version,
        stepId: safeStep,
        part,
        items: allItems,
        updatedAtMs: Date.now(),
      });

      return allItems;
    } catch (error) {
      if (error instanceof ContentUnavailableError) {
        throw error;
      }

      console.error(`Gagal memuat content/${baseDocId} dari Firestore:`, error);

      if (isOfflineLikeError(error)) {
        if (idbEntry && Array.isArray(idbEntry.items)) {
          memoryParts.set(cacheKey, {
            version: idbEntry.version,
            items: idbEntry.items,
          });
          return idbEntry.items;
        }
        throw new ContentOfflineError(
          `Kamu sedang offline dan konten STEP ${safeStep} belum tersimpan di perangkat. Hubungkan internet lalu tekan Coba Lagi.`,
        );
      }

      handleFirestoreError(error, OperationType.GET, `content/${baseDocId}`);
    }
  };

  const promise = fetchAndCache().finally(() => {
    memoryPartPromises.delete(cacheKey);
  });
  memoryPartPromises.set(cacheKey, promise);

  const rawItems = await promise;
  return normalizePartItems<T>(part, rawItems);
}

export async function getKanji(stepId: number): Promise<KanjiItem[]> {
  return loadPublishedStepPart<KanjiItem>(stepId, 'kanji');
}

export async function getKaiwa(stepId: number): Promise<KaiwaScene[]> {
  return loadPublishedStepPart<KaiwaScene>(stepId, 'kaiwa');
}

export async function getDokkai(stepId: number): Promise<DokkaiCase[]> {
  return loadPublishedStepPart<DokkaiCase>(stepId, 'dokkai');
}

export async function getMiniCases(stepId: number): Promise<DokkaiCase[]> {
  const cases = await getDokkai(stepId);
  return cases.filter((c) => c.mini === true);
}

function inferStepFromContentId(id: string, prefix: 'kaiwa' | 'dokkai'): number | null {
  const re = new RegExp(`(?:^|_)${prefix}_(\\d{2})_`, 'i');
  const match = re.exec(id);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 15) {
      return parsed;
    }
  }
  const altMatch = /^step(\d{2})_/i.exec(id);
  if (altMatch) {
    const parsed = Number(altMatch[1]);
    if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 15) {
      return parsed;
    }
  }
  return null;
}

export async function getScene(
  sceneId: string,
  stepHint?: number,
): Promise<KaiwaScene> {
  const trimmedId = sceneId.trim();
  const inferred =
    typeof stepHint === 'number' && stepHint >= 2 && stepHint <= 15
      ? Math.floor(stepHint)
      : inferStepFromContentId(trimmedId, 'kaiwa');

  if (inferred !== null) {
    const scenes = await getKaiwa(inferred);
    const found = scenes.find((s) => s.sceneId === trimmedId);
    if (found) return found;
  }

  // Fallback jika ID adegan tidak memuat nomor STEP: cari di stepsAvailable
  const meta = await loadContentMeta();
  for (const stepId of meta.stepsAvailable) {
    if (stepId === inferred) continue;
    try {
      const scenes = await getKaiwa(stepId);
      const found = scenes.find((s) => s.sceneId === trimmedId);
      if (found) return found;
    } catch (err) {
      if (err instanceof ContentUnavailableError) continue;
      throw err;
    }
  }

  throw new ContentUnavailableError(
    inferred ?? 2,
    'kaiwa',
    'Konten segera hadir',
  );
}

export async function getCase(
  caseId: string,
  stepHint?: number,
): Promise<DokkaiCase> {
  const trimmedId = caseId.trim();
  const inferred =
    typeof stepHint === 'number' && stepHint >= 2 && stepHint <= 15
      ? Math.floor(stepHint)
      : inferStepFromContentId(trimmedId, 'dokkai');

  if (inferred !== null) {
    const cases = await getDokkai(inferred);
    const found = cases.find((c) => c.caseId === trimmedId);
    if (found) return found;
  }

  const meta = await loadContentMeta();
  for (const stepId of meta.stepsAvailable) {
    if (stepId === inferred) continue;
    try {
      const cases = await getDokkai(stepId);
      const found = cases.find((c) => c.caseId === trimmedId);
      if (found) return found;
    } catch (err) {
      if (err instanceof ContentUnavailableError) continue;
      throw err;
    }
  }

  throw new ContentUnavailableError(
    inferred ?? 2,
    'dokkai',
    'Konten segera hadir',
  );
}
