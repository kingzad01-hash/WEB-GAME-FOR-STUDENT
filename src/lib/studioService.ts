import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { CONTENT_MODEL } from '../config/studioConfig';
import { logAdminAction } from './adminService';
import { invalidateContentMetaMemoryCache } from './contentService';
import { downloadDrivePdfBytes, type DriveFileMeta } from './driveService';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import {
  countNeedsReviewItems,
  validatePartItems,
  type StudioPartType,
} from './studioValidator';

export type FileHandlePayload =
  | { mode: 'fileUri'; fileUri: string; mimeType?: string; size: number; fileName: string }
  | { mode: 'cache'; cacheId: string; size: number; fileName: string };

export interface StudioFileRecord {
  driveFile: DriveFileMeta;
  serverHandle?: FileHandlePayload;
  rawBytes?: ArrayBuffer;
  book: 'A1' | 'A2-1' | 'A2-2';
  lessons: number[];
  confidence: number;
  materialIds: string[];
  mappedSteps: number[];
}

export interface ContentPartStoredRecord {
  stepId: number;
  part: StudioPartType;
  items: unknown[];
  status: 'draft' | 'published';
  partial: boolean;
  generatedAt: Date | null;
  model: string;
  sourceFiles: string[];
  needsReviewCount: number;
  version: number;
  chunkDocIds: string[];
}

export interface StudioStepOverview {
  stepId: number;
  parts: Partial<Record<StudioPartType, ContentPartStoredRecord>>;
}

export interface StudioContentBackupJson {
  version: number;
  exportedAt?: string;
  steps: Record<
    string,
    {
      kanji?: unknown[];
      kaiwa?: unknown[];
      dokkai?: unknown[];
    }
  >;
}

const MAX_DOC_BYTES = 850_000;

function padStep(stepId: number): string {
  return String(Math.floor(stepId)).padStart(2, '0');
}

function makePartDocId(stepId: number, part: StudioPartType, chunkIndex = 1): string {
  const base = `step${padStep(stepId)}_${part}`;
  return chunkIndex <= 1 ? base : `${base}_part${chunkIndex}`;
}

function parseDocIdParts(docId: string): {
  stepId: number;
  part: StudioPartType;
  chunkIndex: number;
} | null {
  const match = /^step(0[2-9]|1[0-5])_(kanji|kaiwa|dokkai)(?:_part([0-9]+))?$/.exec(
    docId,
  );
  if (!match) return null;
  return {
    stepId: Number(match[1]),
    part: match[2] as StudioPartType,
    chunkIndex: match[3] ? Number(match[3]) : 1,
  };
}

function toNullableDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

async function getFirebaseIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Pengguna belum login.');
  }
  return user.getIdToken();
}

export async function checkStudioAvailability(): Promise<{
  available: boolean;
  model: string;
}> {
  try {
    const response = await fetch('/api/studio/status');
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) {
      return { available: false, model: CONTENT_MODEL };
    }
    const data = (await response.json()) as {
      available?: boolean;
      model?: string;
    };
    return {
      available: data.available === true,
      model: typeof data.model === 'string' ? data.model : CONTENT_MODEL,
    };
  } catch {
    return { available: false, model: CONTENT_MODEL };
  }
}

export async function uploadPdfToStudioServer(
  fileMeta: DriveFileMeta,
  bytes: ArrayBuffer,
  signal?: AbortSignal,
): Promise<FileHandlePayload> {
  const idToken = await getFirebaseIdToken();
  const response = await fetch('/api/studio/prepare-file', {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/pdf',
      'X-File-Name': encodeURIComponent(fileMeta.name),
    },
    body: bytes,
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Endpoint Studio Konten tidak tersedia pada server ini.');
  }

  const data = (await response.json()) as FileHandlePayload & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Gagal mengunggah "${fileMeta.name}" ke server.`);
  }

  return data;
}

async function ensureServerHandle(
  record: StudioFileRecord,
  driveToken: string | null,
  onLog: (msg: string) => void,
  signal?: AbortSignal,
): Promise<FileHandlePayload> {
  if (record.serverHandle) {
    return record.serverHandle;
  }

  let bytes = record.rawBytes;
  if (!bytes) {
    onLog(`Mengunduh ${record.driveFile.name} dari Google Drive...`);
    bytes = await downloadDrivePdfBytes(record.driveFile.id, driveToken);
    record.rawBytes = bytes;
  }

  onLog(
    `Mengirim ${record.driveFile.name} (${(bytes.byteLength / (1024 * 1024)).toFixed(2)} MB) ke Studio...`,
  );
  const handle = await uploadPdfToStudioServer(record.driveFile, bytes, signal);
  record.serverHandle = handle;
  return handle;
}

async function postStudioJson<T>(
  url: string,
  payload: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const idToken = await getFirebaseIdToken();
  const response = await fetch(url, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    const err = new Error(data.error || `Permintaan ${url} gagal (${response.status}).`);
    if (response.status === 410 || data.error === 'CACHE_EXPIRED') {
      err.name = 'CacheExpiredError';
    }
    throw err;
  }
  return data;
}

export async function classifyPdfRecord(params: {
  record: StudioFileRecord;
  driveToken: string | null;
  onLog: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<{ book: 'A1' | 'A2-1' | 'A2-2'; lessons: number[]; confidence: number }> {
  const handle = await ensureServerHandle(
    params.record,
    params.driveToken,
    params.onLog,
    params.signal,
  );

  try {
    return await postStudioJson<{
      book: 'A1' | 'A2-1' | 'A2-2';
      lessons: number[];
      confidence: number;
    }>(
      '/api/studio/classify',
      {
        fileName: params.record.driveFile.name,
        fileHandle: handle,
      },
      params.signal,
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'CacheExpiredError') {
      params.record.serverHandle = undefined;
      const freshHandle = await ensureServerHandle(
        params.record,
        params.driveToken,
        params.onLog,
        params.signal,
      );
      return postStudioJson(
        '/api/studio/classify',
        {
          fileName: params.record.driveFile.name,
          fileHandle: freshHandle,
        },
        params.signal,
      );
    }
    throw err;
  }
}

async function generateWithAutoRefreshHandles<T>(params: {
  url: string;
  bodyBuilder: (handles: FileHandlePayload[]) => unknown;
  records: StudioFileRecord[];
  driveToken: string | null;
  onLog: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<T> {
  const handles = await Promise.all(
    params.records.map((r) =>
      ensureServerHandle(r, params.driveToken, params.onLog, params.signal),
    ),
  );

  try {
    return await postStudioJson<T>(
      params.url,
      params.bodyBuilder(handles),
      params.signal,
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'CacheExpiredError') {
      params.records.forEach((r) => {
        if (r.serverHandle?.mode === 'cache') {
          r.serverHandle = undefined;
        }
      });
      const freshHandles = await Promise.all(
        params.records.map((r) =>
          ensureServerHandle(r, params.driveToken, params.onLog, params.signal),
        ),
      );
      return postStudioJson<T>(
        params.url,
        params.bodyBuilder(freshHandles),
        params.signal,
      );
    }
    throw err;
  }
}

function splitItemsForFirestore(
  stepId: number,
  part: StudioPartType,
  items: unknown[],
  baseMetadata: {
    status: 'draft' | 'published';
    partial: boolean;
    model: string;
    sourceFiles: string[];
    needsReviewCount: number;
    version: number;
  },
): Array<{ docId: string; items: unknown[]; chunkIndex: number; totalChunks: number }> {
  const encoder = new TextEncoder();
  const singlePayloadSize = encoder.encode(
    JSON.stringify({ ...baseMetadata, stepId, part, items }),
  ).byteLength;

  if (singlePayloadSize <= MAX_DOC_BYTES) {
    return [
      {
        docId: makePartDocId(stepId, part, 1),
        items,
        chunkIndex: 1,
        totalChunks: 1,
      },
    ];
  }

  const rawChunks: unknown[][] = [];
  let current: unknown[] = [];

  for (const item of items) {
    const candidate = [...current, item];
    const size = encoder.encode(
      JSON.stringify({ ...baseMetadata, stepId, part, items: candidate }),
    ).byteLength;
    if (size > MAX_DOC_BYTES && current.length > 0) {
      rawChunks.push(current);
      current = [item];
    } else {
      current = candidate;
    }
  }

  if (current.length > 0) {
    rawChunks.push(current);
  }

  return rawChunks.map((chunkItems, idx) => ({
    docId: makePartDocId(stepId, part, idx + 1),
    items: chunkItems,
    chunkIndex: idx + 1,
    totalChunks: rawChunks.length,
  }));
}

export async function saveContentPartToFirestore(params: {
  stepId: number;
  part: StudioPartType;
  items: unknown[];
  status: 'draft' | 'published';
  partial: boolean;
  sourceFiles: string[];
  version?: number;
  existingChunkDocIds?: string[];
}): Promise<ContentPartStoredRecord> {
  const needsReviewCount = countNeedsReviewItems(params.items);
  const version = Math.max(1, Math.floor(params.version ?? 1));
  const chunks = splitItemsForFirestore(params.stepId, params.part, params.items, {
    status: params.status,
    partial: params.partial,
    model: CONTENT_MODEL,
    sourceFiles: params.sourceFiles.slice(0, 50),
    needsReviewCount,
    version,
  });

  try {
    const batch = writeBatch(db);
    const nextChunkIds = new Set<string>();

    for (const chunk of chunks) {
      nextChunkIds.add(chunk.docId);
      const ref = doc(db, 'content', chunk.docId);
      const docData: Record<string, unknown> = {
        stepId: params.stepId,
        part: params.part,
        items: chunk.items,
        status: params.status,
        partial: params.partial,
        generatedAt: serverTimestamp(),
        model: CONTENT_MODEL,
        sourceFiles: params.sourceFiles.slice(0, 50),
        needsReviewCount,
        version,
      };
      if (chunks.length > 1) {
        docData.chunkIndex = chunk.chunkIndex;
        docData.totalChunks = chunk.totalChunks;
      }
      batch.set(ref, docData);
    }

    // Hapus potongan lama bila hasil terbaru lebih ringkas
    for (const oldId of params.existingChunkDocIds || []) {
      if (!nextChunkIds.has(oldId)) {
        batch.delete(doc(db, 'content', oldId));
      }
    }

    await batch.commit();

    return {
      stepId: params.stepId,
      part: params.part,
      items: params.items,
      status: params.status,
      partial: params.partial,
      generatedAt: new Date(),
      model: CONTENT_MODEL,
      sourceFiles: params.sourceFiles,
      needsReviewCount,
      version,
      chunkDocIds: Array.from(nextChunkIds),
    };
  } catch (error) {
    console.error(`Gagal menyimpan content STEP ${params.stepId} (${params.part}):`, error);
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `content/${makePartDocId(params.stepId, params.part)}`,
    );
  }
}

export async function generateAndValidateStepPart(params: {
  stepId: number;
  part: StudioPartType;
  stepMaterials: string[];
  filesForStep: StudioFileRecord[];
  partial: boolean;
  validMaterialIds: Set<string>;
  driveToken: string | null;
  existingRecord?: ContentPartStoredRecord;
  signal?: AbortSignal;
  onLog: (msg: string) => void;
}): Promise<
  | { ok: true; record: ContentPartStoredRecord }
  | { ok: false; items: unknown[]; errors: string[] }
> {
  const {
    stepId,
    part,
    stepMaterials,
    filesForStep,
    partial,
    validMaterialIds,
    driveToken,
    existingRecord,
    signal,
    onLog,
  } = params;

  const ensureNotAborted = () => {
    if (signal?.aborted) {
      throw new DOMException('Proses dihentikan oleh pengguna.', 'AbortError');
    }
  };

  ensureNotAborted();

  let generatedItems: unknown[] = [];

  if (part === 'kanji') {
    onLog(`STEP ${stepId} · Membuat daftar kanji dari ${filesForStep.length} PDF...`);
    const res = await generateWithAutoRefreshHandles<{ items: unknown[] }>({
      url: '/api/studio/generate',
      records: filesForStep,
      driveToken,
      onLog,
      signal,
      bodyBuilder: (handles) => ({
        stepId,
        part: 'kanji',
        materials: stepMaterials,
        files: handles,
        startIndex: 1,
      }),
    });
    generatedItems = res.items || [];
  } else if (part === 'kaiwa') {
    const coveredMats = Array.from(
      new Set(
        filesForStep
          .flatMap((f) => f.materialIds)
          .filter((m) => stepMaterials.includes(m)),
      ),
    );
    const groups =
      coveredMats.length > 0 ? coveredMats : [stepMaterials[0] || 'BASIC'];

    const existingTitles: string[] = [];
    for (let i = 0; i < groups.length; i += 1) {
      ensureNotAborted();
      const targetMat = groups[i];
      const matchingFiles = filesForStep.filter((f) =>
        f.materialIds.includes(targetMat),
      );
      const callFiles = matchingFiles.length > 0 ? matchingFiles : filesForStep;
      onLog(
        `STEP ${stepId} · Membuat adegan kaiwa materi ${targetMat} (${i + 1}/${groups.length})...`,
      );
      const res = await generateWithAutoRefreshHandles<{ items: unknown[] }>({
        url: '/api/studio/generate',
        records: callFiles,
        driveToken,
        onLog,
        signal,
        bodyBuilder: (handles) => ({
          stepId,
          part: 'kaiwa',
          materials: stepMaterials,
          targetMaterials: [targetMat],
          files: handles,
          startIndex: generatedItems.length + 1,
          existingTitles,
        }),
      });
      const batchItems = (res.items || []).slice(0, 2);
      batchItems.forEach((item) => {
        if (item && typeof item === 'object' && 'title_id' in item) {
          existingTitles.push(String((item as { title_id: unknown }).title_id));
        }
      });
      generatedItems.push(...batchItems);
    }
  } else {
    // dokkai: 1 kasus penuh per materi + 1 kasus mini untuk STEP
    const coveredMats = Array.from(
      new Set(
        filesForStep
          .flatMap((f) => f.materialIds)
          .filter((m) => stepMaterials.includes(m)),
      ),
    );
    const groups =
      coveredMats.length > 0 ? coveredMats : [stepMaterials[0] || 'BASIC'];
    const existingTitles: string[] = [];

    for (let i = 0; i < groups.length; i += 1) {
      ensureNotAborted();
      const targetMat = groups[i];
      const matchingFiles = filesForStep.filter((f) =>
        f.materialIds.includes(targetMat),
      );
      const callFiles = matchingFiles.length > 0 ? matchingFiles : filesForStep;
      onLog(
        `STEP ${stepId} · Membuat kasus dokkai penuh materi ${targetMat} (${i + 1}/${groups.length})...`,
      );
      const res = await generateWithAutoRefreshHandles<{ items: unknown[] }>({
        url: '/api/studio/generate',
        records: callFiles,
        driveToken,
        onLog,
        signal,
        bodyBuilder: (handles) => ({
          stepId,
          part: 'dokkai',
          materials: stepMaterials,
          targetMaterials: [targetMat],
          mini: false,
          files: handles,
          startIndex: generatedItems.length + 1,
          existingTitles,
        }),
      });
      const firstCase = (res.items || [])[0];
      if (firstCase) {
        if (typeof firstCase === 'object' && 'title_id' in firstCase) {
          existingTitles.push(
            String((firstCase as { title_id: unknown }).title_id),
          );
        }
        generatedItems.push(firstCase);
      }
    }

    ensureNotAborted();
    onLog(`STEP ${stepId} · Membuat 1 kasus mini dokkai untuk Langkah Hari Ini...`);
    const miniRes = await generateWithAutoRefreshHandles<{ items: unknown[] }>({
      url: '/api/studio/generate',
      records: filesForStep,
      driveToken,
      onLog,
      signal,
      bodyBuilder: (handles) => ({
        stepId,
        part: 'dokkai',
        materials: stepMaterials,
        targetMaterials: groups,
        mini: true,
        files: handles,
        startIndex: generatedItems.length + 1,
        existingTitles,
      }),
    });
    const miniCase = (miniRes.items || [])[0];
    if (miniCase) {
      generatedItems.push(miniCase);
    }
  }

  // Langkah 4: Validasi sisi klien + perbaiki otomatis maksimal 2x
  let validation = validatePartItems(
    part,
    generatedItems,
    stepId,
    validMaterialIds,
  );
  let repairAttempts = 0;

  while (!validation.valid && repairAttempts < 2) {
    ensureNotAborted();
    repairAttempts += 1;
    onLog(
      `STEP ${stepId} (${part}) · Ditemukan ${validation.errors.length} error validasi. Mencoba perbaikan otomatis #${repairAttempts}...`,
    );
    const repaired = await postStudioJson<{ items: unknown[] }>(
      '/api/studio/repair',
      {
        stepId,
        part,
        materials: stepMaterials,
        brokenJson: generatedItems,
        errors: validation.errors,
      },
      signal,
    );
    generatedItems = repaired.items || generatedItems;
    validation = validatePartItems(
      part,
      generatedItems,
      stepId,
      validMaterialIds,
    );
  }

  if (!validation.valid) {
    onLog(
      `STEP ${stepId} (${part}) · Masih gagal validasi setelah 2 perbaikan. Ditandai perlu perbaikan.`,
    );
    return {
      ok: false,
      items: generatedItems,
      errors: validation.errors,
    };
  }

  const nextVersion = (existingRecord?.version ?? 0) + 1;
  const saved = await saveContentPartToFirestore({
    stepId,
    part,
    items: generatedItems,
    status: 'draft',
    partial,
    sourceFiles: filesForStep.map((f) => f.driveFile.name),
    version: nextVersion,
    existingChunkDocIds: existingRecord?.chunkDocIds,
  });

  await logAdminAction(
    'studio_proses',
    `STEP ${stepId} (${part}) · ${saved.items.length} item${partial ? ' [parsial]' : ''}`,
  );
  onLog(
    `STEP ${stepId} (${part}) · Valid & tersimpan sebagai draft (${saved.items.length} item, perlu tinjau: ${saved.needsReviewCount}).`,
  );

  return { ok: true, record: saved };
}

export async function fetchAllStudioContentOverview(): Promise<{
  stepsMap: Map<number, StudioStepOverview>;
  metaVersion: number;
  stepsAvailable: number[];
}> {
  try {
    const snap = await getDocs(collection(db, 'content'));
    const stepsMap = new Map<number, StudioStepOverview>();
    for (let s = 2; s <= 15; s += 1) {
      stepsMap.set(s, { stepId: s, parts: {} });
    }

    let metaVersion = 1;
    let stepsAvailable: number[] = [];

    const chunkBuckets = new Map<
      string,
      Array<{ chunkIndex: number; docId: string; raw: Record<string, unknown> }>
    >();

    snap.docs.forEach((d) => {
      if (d.id === 'meta') {
        const raw = d.data() as Record<string, unknown>;
        metaVersion = typeof raw.version === 'number' ? raw.version : 1;
        stepsAvailable = Array.isArray(raw.stepsAvailable)
          ? raw.stepsAvailable.map(Number).filter((n) => n >= 2 && n <= 15)
          : [];
        return;
      }

      const parsed = parseDocIdParts(d.id);
      if (!parsed) return;
      const bucketKey = `${parsed.stepId}_${parsed.part}`;
      const list = chunkBuckets.get(bucketKey) ?? [];
      list.push({
        chunkIndex: parsed.chunkIndex,
        docId: d.id,
        raw: d.data() as Record<string, unknown>,
      });
      chunkBuckets.set(bucketKey, list);
    });

    for (const [key, chunks] of chunkBuckets.entries()) {
      chunks.sort((a, b) => a.chunkIndex - b.chunkIndex);
      const first = chunks[0];
      const [stepStr, partStr] = key.split('_');
      const stepId = Number(stepStr);
      const part = partStr as StudioPartType;
      const mergedItems = chunks.flatMap((c) =>
        Array.isArray(c.raw.items) ? c.raw.items : [],
      );

      const entry = stepsMap.get(stepId) ?? { stepId, parts: {} };
      entry.parts[part] = {
        stepId,
        part,
        items: mergedItems,
        status: first.raw.status === 'published' ? 'published' : 'draft',
        partial: first.raw.partial === true,
        generatedAt: toNullableDate(first.raw.generatedAt),
        model: typeof first.raw.model === 'string' ? first.raw.model : CONTENT_MODEL,
        sourceFiles: Array.isArray(first.raw.sourceFiles)
          ? first.raw.sourceFiles.map(String)
          : [],
        needsReviewCount:
          typeof first.raw.needsReviewCount === 'number'
            ? first.raw.needsReviewCount
            : countNeedsReviewItems(mergedItems),
        version: typeof first.raw.version === 'number' ? first.raw.version : 1,
        chunkDocIds: chunks.map((c) => c.docId),
      };
      stepsMap.set(stepId, entry);
    }

    return { stepsMap, metaVersion, stepsAvailable };
  } catch (error) {
    console.error('Gagal memuat konten Studio dari Firestore:', error);
    handleFirestoreError(error, OperationType.LIST, 'content');
  }
}

async function syncContentMetaFromFirestore(
  stepsMap: Map<number, StudioStepOverview>,
): Promise<{ version: number; stepsAvailable: number[] }> {
  const metaSnap = await getDoc(doc(db, 'content', 'meta'));
  const prevVersion =
    metaSnap.exists() && typeof metaSnap.data()?.version === 'number'
      ? (metaSnap.data().version as number)
      : 0;
  const nextVersion = prevVersion + 1;

  const stepsAvailable: number[] = [];
  for (let step = 2; step <= 15; step += 1) {
    const overview = stepsMap.get(step);
    if (!overview) continue;
    const partRecords = Object.values(overview.parts);
    if (
      partRecords.length > 0 &&
      partRecords.every((rec) => rec?.status === 'published')
    ) {
      stepsAvailable.push(step);
    }
  }

  await setDoc(doc(db, 'content', 'meta'), {
    version: nextVersion,
    stepsAvailable,
    updatedAt: serverTimestamp(),
  });

  invalidateContentMetaMemoryCache();
  return { version: nextVersion, stepsAvailable };
}

export async function setStepPublishStatus(params: {
  stepId: number;
  targetStatus: 'published' | 'draft';
  stepsMap: Map<number, StudioStepOverview>;
}): Promise<{ version: number; stepsAvailable: number[] }> {
  const overview = params.stepsMap.get(params.stepId);
  if (!overview || Object.keys(overview.parts).length === 0) {
    throw new Error(`Belum ada konten yang dihasilkan untuk STEP ${params.stepId}.`);
  }

  try {
    const batch = writeBatch(db);
    Object.values(overview.parts).forEach((rec) => {
      if (!rec) return;
      rec.status = params.targetStatus;
      rec.chunkDocIds.forEach((docId) => {
        batch.update(doc(db, 'content', docId), { status: params.targetStatus });
      });
    });
    await batch.commit();

    const meta = await syncContentMetaFromFirestore(params.stepsMap);
    await logAdminAction(
      params.targetStatus === 'published'
        ? 'studio_terbitkan'
        : 'studio_tarik_kembali',
      `STEP ${params.stepId} (versi ${meta.version})`,
    );
    return meta;
  } catch (error) {
    console.error(`Gagal mengubah status terbit STEP ${params.stepId}:`, error);
    handleFirestoreError(error, OperationType.WRITE, 'content');
  }
}

export async function saveReviewedItem(params: {
  stepId: number;
  part: StudioPartType;
  itemIndex: number;
  updatedItem: unknown;
  currentRecord: ContentPartStoredRecord;
  validMaterialIds: Set<string>;
}): Promise<ContentPartStoredRecord> {
  const nextItems = [...params.currentRecord.items];
  nextItems[params.itemIndex] = params.updatedItem;

  const check = validatePartItems(
    params.part,
    nextItems,
    params.stepId,
    params.validMaterialIds,
  );
  if (!check.valid) {
    throw new Error(check.errors.join('\n'));
  }

  const saved = await saveContentPartToFirestore({
    stepId: params.stepId,
    part: params.part,
    items: nextItems,
    status: params.currentRecord.status,
    partial: params.currentRecord.partial,
    sourceFiles: params.currentRecord.sourceFiles,
    version: params.currentRecord.version + 1,
    existingChunkDocIds: params.currentRecord.chunkDocIds,
  });

  await logAdminAction(
    'studio_tinjau_simpan',
    `STEP ${params.stepId} (${params.part}) item #${params.itemIndex + 1}`,
  );
  return saved;
}

export function buildContentJsonBackup(
  stepsMap: Map<number, StudioStepOverview>,
  version: number,
): StudioContentBackupJson {
  const steps: StudioContentBackupJson['steps'] = {};
  for (let s = 2; s <= 15; s += 1) {
    const ov = stepsMap.get(s);
    if (!ov) continue;
    const entry: { kanji?: unknown[]; kaiwa?: unknown[]; dokkai?: unknown[] } = {};
    if (ov.parts.kanji) entry.kanji = ov.parts.kanji.items;
    if (ov.parts.kaiwa) entry.kaiwa = ov.parts.kaiwa.items;
    if (ov.parts.dokkai) entry.dokkai = ov.parts.dokkai.items;
    if (Object.keys(entry).length > 0) {
      steps[String(s)] = entry;
    }
  }
  return {
    version,
    exportedAt: new Date().toISOString(),
    steps,
  };
}

export async function importContentJsonBackup(params: {
  rawJson: unknown;
  validMaterialIds: Set<string>;
  existingStepsMap: Map<number, StudioStepOverview>;
  onLog: (msg: string) => void;
}): Promise<number> {
  if (!params.rawJson || typeof params.rawJson !== 'object') {
    throw new Error('Format berkas content.json harus berupa objek JSON.');
  }

  const data = params.rawJson as Partial<StudioContentBackupJson>;
  if (!data.steps || typeof data.steps !== 'object') {
    throw new Error('Berkas content.json tidak memiliki objek "steps".');
  }

  let importedPartsCount = 0;

  for (const [stepKey, stepBody] of Object.entries(data.steps)) {
    const stepId = Number(stepKey);
    if (!Number.isInteger(stepId) || stepId < 2 || stepId > 15 || !stepBody) {
      throw new Error(`Kunci STEP "${stepKey}" tidak valid (harus 2-15).`);
    }

    const parts: StudioPartType[] = ['kanji', 'kaiwa', 'dokkai'];
    for (const part of parts) {
      const arr = (stepBody as Record<string, unknown>)[part];
      if (!Array.isArray(arr) || arr.length === 0) continue;

      const check = validatePartItems(
        part,
        arr,
        stepId,
        params.validMaterialIds,
      );
      if (!check.valid) {
        throw new Error(
          `Validasi impor gagal pada STEP ${stepId} (${part}):\n${check.errors.slice(0, 5).join('\n')}`,
        );
      }

      const existing = params.existingStepsMap.get(stepId)?.parts[part];
      await saveContentPartToFirestore({
        stepId,
        part,
        items: arr,
        status: 'draft',
        partial: false,
        sourceFiles: existing?.sourceFiles || ['impor-content.json'],
        version: (existing?.version ?? 0) + 1,
        existingChunkDocIds: existing?.chunkDocIds,
      });

      importedPartsCount += 1;
      params.onLog(
        `Impor STEP ${stepId} (${part}) tersimpan sebagai draft (${arr.length} item).`,
      );
    }
  }

  if (importedPartsCount === 0) {
    throw new Error('Tidak ada bagian konten valid yang ditemukan untuk diimpor.');
  }

  await logAdminAction('studio_impor', `${importedPartsCount} bagian konten`);
  return importedPartsCount;
}

export async function deleteStepPartDraft(
  record: ContentPartStoredRecord,
): Promise<void> {
  try {
    await Promise.all(
      record.chunkDocIds.map((id) => deleteDoc(doc(db, 'content', id))),
    );
  } catch (error) {
    console.error('Gagal menghapus dokumen konten:', error);
    handleFirestoreError(error, OperationType.DELETE, 'content');
  }
}
