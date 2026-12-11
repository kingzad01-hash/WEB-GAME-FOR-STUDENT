import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FolderSearch,
  Loader2,
  Play,
  RefreshCw,
  Square,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { StudioReviewModal } from '../components/admin/StudioReviewModal';
import { CURRICULUM_STEPS } from '../data/curriculum';
import {
  buildMaterialLookup,
  formatIrodoriMaterialId,
  loadProjectCurriculum,
  type ProjectCurriculumData,
} from '../lib/curriculumLoader';
import {
  connectGoogleDrive,
  getCachedDriveToken,
  resolveDrivePdfsFromLink,
} from '../lib/driveService';
import {
  buildContentJsonBackup,
  checkStudioAvailability,
  classifyPdfRecord,
  fetchAllStudioContentOverview,
  generateAndValidateStepPart,
  importContentJsonBackup,
  setStepPublishStatus,
  type ContentPartStoredRecord,
  type StudioFileRecord,
  type StudioStepOverview,
} from '../lib/studioService';
import type { StudioPartType } from '../lib/studioValidator';

interface LogLine {
  id: number;
  time: string;
  text: string;
  tone: 'info' | 'success' | 'warn' | 'error';
}

function nowTimeStr(): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date());
}

export function AdminStudioPage() {
  const [checkingEnv, setCheckingEnv] = useState(true);
  const [studioAvailable, setStudioAvailable] = useState(false);

  const [curriculum, setCurriculum] = useState<ProjectCurriculumData | null>(null);
  const [stepsMap, setStepsMap] = useState<Map<number, StudioStepOverview>>(new Map());
  const [metaVersion, setMetaVersion] = useState<number>(1);
  const [loadingOverview, setLoadingOverview] = useState(false);

  const [driveLink, setDriveLink] = useState('');
  const [driveToken, setDriveToken] = useState<string | null>(() =>
    getCachedDriveToken(),
  );
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [readingDrive, setReadingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const [pdfRecords, setPdfRecords] = useState<StudioFileRecord[]>([]);
  const [processingStep, setProcessingStep] = useState<number | null>(null);
  const [processingPartLabel, setProcessingPartLabel] = useState<string | null>(null);
  const [publishingStep, setPublishingStep] = useState<number | null>(null);
  const [stepErrorsMap, setStepErrorsMap] = useState<
    Record<string, { part: StudioPartType; errors: string[] }>
  >({});

  const [reviewStepId, setReviewStepId] = useState<number | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const logSeqRef = useRef(0);

  const appendLog = useCallback(
    (text: string, tone: LogLine['tone'] = 'info') => {
      logSeqRef.current += 1;
      setLogs((prev) => [
        ...prev.slice(-250),
        {
          id: logSeqRef.current,
          time: nowTimeStr(),
          text,
          tone,
        },
      ]);
    },
    [],
  );

  useEffect(() => {
    const el = logContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logs]);

  const loadInitialData = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const [currData, contentOverview] = await Promise.all([
        loadProjectCurriculum(),
        fetchAllStudioContentOverview(),
      ]);
      setCurriculum(currData);
      setStepsMap(contentOverview.stepsMap);
      setMetaVersion(contentOverview.metaVersion);
    } catch (err) {
      console.error('Gagal memuat data awal Studio Konten:', err);
      appendLog(
        err instanceof Error
          ? err.message
          : 'Gagal memuat curriculum.json atau koleksi content Firestore.',
        'error',
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [appendLog]);

  useEffect(() => {
    let active = true;
    checkStudioAvailability()
      .then((res) => {
        if (!active) return;
        setStudioAvailable(res.available);
        if (res.available) {
          void loadInitialData();
        }
      })
      .finally(() => {
        if (active) setCheckingEnv(false);
      });

    return () => {
      active = false;
    };
  }, [loadInitialData]);

  const lookup = useMemo(() => {
    if (!curriculum) {
      return {
        validMaterialIds: new Set<string>(),
        materialToSteps: new Map<string, number[]>(),
        stepToMaterials: new Map<number, string[]>(),
      };
    }
    return buildMaterialLookup(curriculum);
  }, [curriculum]);

  const stepTitleLookup = useMemo(() => {
    const map = new Map<number, string>();
    CURRICULUM_STEPS.forEach((s) => map.set(s.step, s.title));
    return map;
  }, []);

  const allCurriculumMaterials = useMemo(() => {
    const list: string[] = [];
    for (let s = 2; s <= 15; s += 1) {
      (lookup.stepToMaterials.get(s) || []).forEach((m) => list.push(m));
    }
    return list;
  }, [lookup]);

  const handleConnectDrive = async () => {
    setConnectingDrive(true);
    setDriveError(null);
    try {
      const token = await connectGoogleDrive();
      setDriveToken(token);
      appendLog('Google Drive berhasil terhubung (mode baca drive.readonly).', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan akun Google Drive.';
      setDriveError(msg);
      appendLog(msg, 'error');
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleReadDriveMaterials = async () => {
    if (readingDrive || processingStep !== null) return;
    setDriveError(null);
    setReadingDrive(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      appendLog('Membaca tautan Google Drive...');
      const files = await resolveDrivePdfsFromLink(driveLink, driveToken);
      appendLog(`Ditemukan ${files.length} berkas PDF. Memulai pengenalan materi...`, 'info');

      const nextRecords: StudioFileRecord[] = [];
      for (let i = 0; i < files.length; i += 1) {
        if (controller.signal.aborted) {
          throw new DOMException('Dihentikan oleh pengguna.', 'AbortError');
        }
        const f = files[i];
        const rec: StudioFileRecord = {
          driveFile: f,
          book: 'A1',
          lessons: [],
          confidence: 0,
          materialIds: [],
          mappedSteps: [],
        };

        appendLog(`[${i + 1}/${files.length}] Mengenali ${f.name}...`);
        const classified = await classifyPdfRecord({
          record: rec,
          driveToken,
          signal: controller.signal,
          onLog: (m) => appendLog(m),
        });

        const materialIds = classified.lessons.map((l) =>
          formatIrodoriMaterialId(classified.book, l),
        );
        const mappedSteps = Array.from(
          new Set(
            materialIds.flatMap((mid) => lookup.materialToSteps.get(mid) ?? []),
          ),
        ).sort((a, b) => a - b);

        rec.book = classified.book;
        rec.lessons = classified.lessons;
        rec.confidence = classified.confidence;
        rec.materialIds = materialIds;
        rec.mappedSteps = mappedSteps;
        nextRecords.push(rec);

        appendLog(
          `${f.name} -> ${materialIds.join(', ') || 'belum dikenali'} (keyakinan ${Math.round(classified.confidence * 100)}%) -> STEP ${mappedSteps.join(', ') || '-'}`,
          mappedSteps.length > 0 ? 'success' : 'warn',
        );
      }

      setPdfRecords(nextRecords);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        appendLog('Pembacaan materi Drive dihentikan.', 'warn');
      } else {
        console.error('Error membaca materi Drive:', err);
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal membaca materi dari Google Drive.';
        setDriveError(msg);
        appendLog(msg, 'error');
      }
    } finally {
      abortRef.current = null;
      setReadingDrive(false);
    }
  };

  const handleToggleFileMaterial = (fileId: string, materialId: string) => {
    setPdfRecords((prev) =>
      prev.map((rec) => {
        if (rec.driveFile.id !== fileId) return rec;
        const exists = rec.materialIds.includes(materialId);
        const nextMaterials = exists
          ? rec.materialIds.filter((m) => m !== materialId)
          : [...rec.materialIds, materialId];
        const mappedSteps = Array.from(
          new Set(
            nextMaterials.flatMap((m) => lookup.materialToSteps.get(m) ?? []),
          ),
        ).sort((a, b) => a - b);
        return {
          ...rec,
          materialIds: nextMaterials,
          mappedSteps,
        };
      }),
    );
  };

  const handleProcessStepParts = async (
    stepId: number,
    partsToRun: StudioPartType[],
  ) => {
    if (processingStep !== null || readingDrive) return;
    const stepMaterials = lookup.stepToMaterials.get(stepId) || [];
    const filesForStep = pdfRecords.filter((f) => f.mappedSteps.includes(stepId));

    if (filesForStep.length === 0) {
      appendLog(
        `STEP ${stepId}: belum ada PDF yang dipetakan ke STEP ini. Muat atau tetapkan materi terlebih dahulu.`,
        'warn',
      );
      return;
    }

    const coveredMats = new Set(filesForStep.flatMap((f) => f.materialIds));
    const missingMats = stepMaterials.filter((m) => !coveredMats.has(m));
    const partial = missingMats.length > 0;

    const controller = new AbortController();
    abortRef.current = controller;
    setProcessingStep(stepId);

    try {
      for (const part of partsToRun) {
        if (controller.signal.aborted) {
          throw new DOMException('Proses dihentikan oleh pengguna.', 'AbortError');
        }
        setProcessingPartLabel(part);
        const existingRec = stepsMap.get(stepId)?.parts[part];

        const result = await generateAndValidateStepPart({
          stepId,
          part,
          stepMaterials,
          filesForStep,
          partial,
          validMaterialIds: lookup.validMaterialIds,
          driveToken,
          existingRecord: existingRec,
          signal: controller.signal,
          onLog: (m) => appendLog(m),
        });

        const errKey = `${stepId}_${part}`;
        if (result.ok) {
          setStepErrorsMap((prev) => {
            const copy = { ...prev };
            delete copy[errKey];
            return copy;
          });
          setStepsMap((prev) => {
            const next = new Map(prev);
            const currentOv = next.get(stepId) || { stepId, parts: {} };
            next.set(stepId, {
              stepId,
              parts: {
                ...currentOv.parts,
                [part]: result.record,
              },
            });
            return next;
          });
        } else {
          setStepErrorsMap((prev) => ({
            ...prev,
            [errKey]: { part, errors: result.errors },
          }));
          appendLog(
            `STEP ${stepId} (${part}) perlu perbaikan: ${result.errors[0] || ''}`,
            'error',
          );
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        appendLog(`Pemrosesan STEP ${stepId} dihentikan.`, 'warn');
      } else {
        console.error(`Error memproses STEP ${stepId}:`, err);
        appendLog(
          err instanceof Error
            ? err.message
            : `Gagal memproses STEP ${stepId}.`,
          'error',
        );
      }
    } finally {
      abortRef.current = null;
      setProcessingStep(null);
      setProcessingPartLabel(null);
    }
  };

  const handleStopProcessing = () => {
    abortRef.current?.abort();
    appendLog('Meminta penghentian proses aktif...', 'warn');
  };

  const handlePublishToggle = async (
    stepId: number,
    targetStatus: 'published' | 'draft',
  ) => {
    setPublishingStep(stepId);
    try {
      const nextMeta = await setStepPublishStatus({
        stepId,
        targetStatus,
        stepsMap,
      });
      setMetaVersion(nextMeta.version);
      setStepsMap((prev) => new Map(prev));
      appendLog(
        targetStatus === 'published'
          ? `STEP ${stepId} berhasil diterbitkan (content/meta v${nextMeta.version}).`
          : `STEP ${stepId} ditarik kembali ke status draft.`,
        'success',
      );
    } catch (err) {
      console.error('Gagal menerbitkan STEP:', err);
      appendLog(
        err instanceof Error ? err.message : 'Gagal mengubah status terbit STEP.',
        'error',
      );
    } finally {
      setPublishingStep(null);
    }
  };

  const handleExportBackup = () => {
    const payload = buildContentJsonBackup(stepsMap, metaVersion);
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `yura-content-v${metaVersion}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    appendLog(`Cadangan yura-content-v${metaVersion}.json diekspor.`, 'success');
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const importedCount = await importContentJsonBackup({
        rawJson: parsed,
        validMaterialIds: lookup.validMaterialIds,
        existingStepsMap: stepsMap,
        onLog: (m) => appendLog(m, 'success'),
      });
      appendLog(`Impor selesai (${importedCount} bagian tersimpan sebagai draft).`, 'success');
      await loadInitialData();
    } catch (err) {
      console.error('Gagal mengimpor content.json:', err);
      appendLog(
        err instanceof Error ? err.message : 'Gagal mengimpor berkas JSON.',
        'error',
      );
    } finally {
      if (importInputRef.current) {
        importInputRef.current.value = '';
      }
    }
  };

  const handleUpdatedReviewedRecord = (
    stepId: number,
    part: StudioPartType,
    nextRec: ContentPartStoredRecord,
  ) => {
    setStepsMap((prev) => {
      const next = new Map(prev);
      const ov = next.get(stepId) || { stepId, parts: {} };
      next.set(stepId, {
        stepId,
        parts: { ...ov.parts, [part]: nextRec },
      });
      return next;
    });
  };

  if (checkingEnv) {
    return (
      <div className="paper-card rounded-3xl p-8 flex items-center justify-center gap-3 min-h-[240px]">
        <Loader2 className="w-5 h-5 animate-spin text-[#43684B]" />
        <span className="text-sm text-[#5A6A72]">
          Memeriksa ketersediaan Studio Konten...
        </span>
      </div>
    );
  }

  // Sembunyikan fitur Studio sepenuhnya jika kunci Gemini tidak tersedia (misalnya build Vercel)
  if (!studioAvailable) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#43684B] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Panel Admin</span>
        </Link>

        <section className="paper-card rounded-3xl p-8 text-center space-y-2 max-w-xl mx-auto">
          <h1 className="text-xl font-semibold text-[#2E3A40]">
            Studio Konten
          </h1>
          <p className="text-sm text-[#5A6A72]">
            Studio Konten hanya tersedia di AI Studio
          </p>
        </section>
      </div>
    );
  }

  const isBusy = readingDrive || processingStep !== null;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#43684B] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Panel Admin</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
            Studio Konten
          </h1>
          <p className="text-xs text-[#5A6A72]">
            Ubah materi PDF Irodori dari Google Drive menjadi konten kanji,
            kaiwa, dan dokkai di Firestore (versi meta v{metaVersion}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleExportBackup}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#2E3A40]/16 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#43684B]" />
            <span>Ekspor content.json</span>
          </button>

          <label className="min-h-[40px] px-3.5 rounded-xl border border-[#2E3A40]/16 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-[#43684B]" />
            <span>Impor content.json</span>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              disabled={isBusy}
              onChange={(e) => void handleImportBackup(e.target.files?.[0])}
              className="hidden"
            />
          </label>
        </div>
      </header>

      {/* Peringatan tetap buka tab saat memproses */}
      <div
        role="status"
        className={`rounded-2xl border p-3.5 text-xs flex items-center gap-2.5 ${
          isBusy
            ? 'bg-[#E8C872]/35 border-[#B88C28]/50 text-[#2E3A40] font-semibold'
            : 'bg-[#F6EFE0] border-[#2E3A40]/12 text-[#5A6A72]'
        }`}
      >
        <AlertTriangle className="w-4 h-4 text-[#8D6526] shrink-0" />
        <span>
          Tab browser harus tetap terbuka selama proses berlangsung agar unggahan
          PDF, pembuatan konten, dan perbaikan otomatis selesai tuntas.
        </span>
      </div>

      {/* Langkah 1: Baca Link Google Drive */}
      <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#2E3A40]">
              1. Sumber Materi PDF Google Drive
            </h2>
            <p className="text-xs text-[#5A6A72]">
              Masukkan link file atau folder Drive (dibagikan publik atau lewat
              akun Drive Anda).
            </p>
          </div>

          <button
            type="button"
            disabled={connectingDrive || isBusy}
            onClick={() => void handleConnectDrive()}
            className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
              driveToken
                ? 'bg-[#8FB996]/25 border-[#43684B]/50 text-[#2E3A40]'
                : 'bg-[#FBF7EE] border-[#2E3A40]/20 hover:border-[#43684B]/50 text-[#2E3A40]'
            }`}
          >
            {connectingDrive ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
            ) : driveToken ? (
              <CheckCircle2 className="w-4 h-4 text-[#43684B]" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
            )}
            <span>{driveToken ? 'Drive Terhubung' : 'Hubungkan Drive'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={driveLink}
            onChange={(e) => setDriveLink(e.target.value)}
            placeholder="Link Google Drive (file atau folder)"
            aria-label="Link Google Drive (file atau folder)"
            disabled={isBusy}
            className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm text-[#2E3A40] placeholder:text-[#5A6A72]/70 focus:outline-none focus:ring-2 focus:ring-[#43684B]/40"
          />

          <button
            type="button"
            disabled={isBusy || !driveLink.trim()}
            onClick={() => void handleReadDriveMaterials()}
            className="min-h-[46px] px-5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            {readingDrive ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderSearch className="w-4 h-4" />
            )}
            <span>Baca materi</span>
          </button>
        </div>

        {driveError && (
          <div
            role="alert"
            className="rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/40 p-3.5 text-xs text-[#2E3A40]"
          >
            {driveError}
          </div>
        )}

        {/* Daftar pemetaan PDF -> materialIds -> STEP (dengan opsi koreksi manual) */}
        {pdfRecords.length > 0 && (
          <div className="pt-3 border-t border-[#2E3A40]/10 space-y-3">
            <p className="text-xs font-semibold text-[#2E3A40]">
              Pemetaan PDF ke Materi &amp; STEP ({pdfRecords.length} berkas)
            </p>
            <div className="divide-y divide-[#2E3A40]/10 rounded-2xl border border-[#2E3A40]/12 bg-[#F6EFE0]/50">
              {pdfRecords.map((rec) => (
                <div
                  key={rec.driveFile.id}
                  className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#43684B] shrink-0" />
                      <p className="text-sm font-semibold text-[#2E3A40] truncate">
                        {rec.driveFile.name}
                      </p>
                      <span className="text-[11px] text-[#5A6A72] tabular-nums shrink-0">
                        ({(rec.driveFile.size / (1024 * 1024)).toFixed(1)} MB)
                      </span>
                    </div>
                    <p className="text-xs text-[#5A6A72]">
                      Terdeteksi: <strong>{rec.book}</strong> · Lesson{' '}
                      {rec.lessons.join(', ') || '-'} · Keyakinan{' '}
                      {Math.round(rec.confidence * 100)}% · STEP{' '}
                      <strong>{rec.mappedSteps.join(', ') || 'belum cocok'}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Tambah atau ubah materi untuk ${rec.driveFile.name}`}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleToggleFileMaterial(rec.driveFile.id, e.target.value);
                        }
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#FBF7EE] border border-[#2E3A40]/18 text-xs text-[#2E3A40]"
                    >
                      <option value="">Ubah materi ({rec.materialIds.join(', ') || 'kosong'})...</option>
                      {allCurriculumMaterials.map((mid) => {
                        const checked = rec.materialIds.includes(mid);
                        return (
                          <option key={mid} value={mid}>
                            {checked ? '✓ ' : '+ '}
                            {mid} (STEP {(lookup.materialToSteps.get(mid) || []).join(',')})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Log Proses & Tombol Berhenti */}
      <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#2E3A40]">
            Log Proses Studio
          </h2>
          <div className="flex items-center gap-2">
            {isBusy && (
              <button
                type="button"
                onClick={handleStopProcessing}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#B45D5D] hover:bg-[#9B4949] text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Berhenti</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setLogs([])}
              disabled={logs.length === 0 || isBusy}
              className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] disabled:opacity-45 cursor-pointer"
            >
              Bersihkan
            </button>
          </div>
        </div>

        <div
          ref={logContainerRef}
          aria-live="polite"
          className="h-44 overflow-y-auto rounded-2xl bg-[#2E3A40] text-[#FBF7EE] p-3.5 font-mono text-xs space-y-1"
        >
          {logs.length === 0 ? (
            <p className="text-[#9DB4C0]">
              Siap. Masukkan link Google Drive lalu klik "Baca materi".
            </p>
          ) : (
            logs.map((line) => (
              <p
                key={line.id}
                className={
                  line.tone === 'error'
                    ? 'text-[#E9B7B7]'
                    : line.tone === 'warn'
                      ? 'text-[#E8C872]'
                      : line.tone === 'success'
                        ? 'text-[#8FB996]'
                        : 'text-[#FBF7EE]/90'
                }
              >
                <span className="opacity-60">[{line.time}]</span> {line.text}
              </p>
            ))
          )}
        </div>
      </section>

      {/* Daftar STEP 2-15 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#2E3A40]">
            2. Daftar STEP 2–15
          </h2>
          <button
            type="button"
            disabled={loadingOverview || isBusy}
            onClick={() => void loadInitialData()}
            className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>

        <div className="space-y-3">
          {Array.from({ length: 14 }, (_, idx) => idx + 2).map((stepId) => {
            const ov = stepsMap.get(stepId) || { stepId, parts: {} };
            const stepMats = lookup.stepToMaterials.get(stepId) || [];
            const filesForStep = pdfRecords.filter((f) =>
              f.mappedSteps.includes(stepId),
            );
            const coveredMats = new Set(filesForStep.flatMap((f) => f.materialIds));
            const missingMats = stepMats.filter((m) => !coveredMats.has(m));

            const kanjiRec = ov.parts.kanji;
            const kaiwaRec = ov.parts.kaiwa;
            const dokkaiRec = ov.parts.dokkai;
            const partList = [kanjiRec, kaiwaRec, dokkaiRec].filter(
              (r): r is ContentPartStoredRecord => Boolean(r),
            );

            const stepErrors = (['kanji', 'kaiwa', 'dokkai'] as StudioPartType[])
              .map((p) => stepErrorsMap[`${stepId}_${p}`])
              .filter(Boolean);

            const isStepProcessing = processingStep === stepId;
            const allPublished =
              partList.length > 0 &&
              partList.every((p) => p.status === 'published');
            const hasDraft = partList.length > 0;

            let statusText = 'belum';
            let statusCls = 'bg-[#2E3A40]/10 text-[#5A6A72]';

            if (isStepProcessing) {
              statusText = `diproses (${processingPartLabel || '...'})`;
              statusCls = 'bg-[#E8C872]/45 text-[#2E3A40]';
            } else if (stepErrors.length > 0) {
              statusText = 'perlu perbaikan';
              statusCls = 'bg-[#E9B7B7]/45 text-[#8A2F2F]';
            } else if (allPublished) {
              statusText = 'terbit';
              statusCls = 'bg-[#8FB996]/35 text-[#2D5035]';
            } else if (hasDraft) {
              statusText = 'draft';
              statusCls = 'bg-[#E8C872]/30 text-[#6F5317]';
            } else if (filesForStep.length > 0 && missingMats.length === 0) {
              statusText = 'siap';
              statusCls = 'bg-[#8FB996]/25 text-[#43684B]';
            } else if (filesForStep.length > 0 && missingMats.length > 0) {
              statusText = `kurang: ${missingMats.join(', ')}`;
              statusCls = 'bg-[#E8C872]/25 text-[#8D6526]';
            }

            const totalNeedsReview = partList.reduce(
              (acc, p) => acc + p.needsReviewCount,
              0,
            );

            return (
              <div
                key={stepId}
                className="paper-card rounded-3xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#2E3A40] tabular-nums">
                        STEP {stepId}
                      </span>
                      <span className="text-sm font-medium text-[#2E3A40]">
                        · {stepTitleLookup.get(stepId) || ''}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-lg ${statusCls}`}
                      >
                        {statusText}
                      </span>
                      {totalNeedsReview > 0 && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[#E8C872]/35 text-[#8D6526]">
                          {totalNeedsReview} perlu tinjau
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#5A6A72]">
                      Materi: {stepMats.join(', ') || '-'} · PDF cocok:{' '}
                      {filesForStep.length}
                      {partList.some((p) => p.partial) ? ' · tersimpan parsial' : ''}
                    </p>

                    <p className="text-xs text-[#2E3A40] tabular-nums">
                      Kanji: <strong>{kanjiRec?.items.length ?? 0}</strong> ·
                      Kaiwa: <strong>{kaiwaRec?.items.length ?? 0}</strong> ·
                      Dokkai: <strong>{dokkaiRec?.items.length ?? 0}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy || filesForStep.length === 0}
                      onClick={() =>
                        void handleProcessStepParts(stepId, [
                          'kanji',
                          'kaiwa',
                          'dokkai',
                        ])
                      }
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-45 text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Proses</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || filesForStep.length === 0}
                      onClick={() =>
                        void handleProcessStepParts(stepId, ['kanji'])
                      }
                      className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/16 bg-[#F6EFE0] hover:border-[#43684B]/50 disabled:opacity-45 text-xs font-medium text-[#2E3A40] cursor-pointer"
                    >
                      Ulangi kanji
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || filesForStep.length === 0}
                      onClick={() =>
                        void handleProcessStepParts(stepId, ['kaiwa'])
                      }
                      className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/16 bg-[#F6EFE0] hover:border-[#43684B]/50 disabled:opacity-45 text-xs font-medium text-[#2E3A40] cursor-pointer"
                    >
                      Ulangi kaiwa
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || filesForStep.length === 0}
                      onClick={() =>
                        void handleProcessStepParts(stepId, ['dokkai'])
                      }
                      className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/16 bg-[#F6EFE0] hover:border-[#43684B]/50 disabled:opacity-45 text-xs font-medium text-[#2E3A40] cursor-pointer"
                    >
                      Ulangi dokkai
                    </button>

                    <button
                      type="button"
                      disabled={!hasDraft}
                      onClick={() => setReviewStepId(stepId)}
                      className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/16 bg-[#FBF7EE] hover:border-[#43684B]/50 disabled:opacity-45 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#43684B]" />
                      <span>Tinjau</span>
                    </button>

                    {allPublished ? (
                      <button
                        type="button"
                        disabled={isBusy || publishingStep === stepId}
                        onClick={() =>
                          void handlePublishToggle(stepId, 'draft')
                        }
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#B88C28]/45 bg-[#E8C872]/25 hover:bg-[#E8C872]/40 disabled:opacity-45 text-xs font-semibold text-[#2E3A40] cursor-pointer"
                      >
                        Tarik kembali
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!hasDraft || isBusy || publishingStep === stepId}
                        onClick={() =>
                          void handlePublishToggle(stepId, 'published')
                        }
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#43684B]/45 bg-[#8FB996]/25 hover:bg-[#8FB996]/40 disabled:opacity-45 text-xs font-semibold text-[#2E3A40] cursor-pointer"
                      >
                        {publishingStep === stepId ? 'Menyimpan...' : 'Terbitkan'}
                      </button>
                    )}
                  </div>
                </div>

                {stepErrors.length > 0 && (
                  <div className="rounded-2xl bg-[#E9B7B7]/25 border border-[#B45D5D]/35 p-3 text-xs text-[#2E3A40] space-y-1">
                    {stepErrors.map((e) => (
                      <div key={e.part}>
                        <p className="font-semibold">
                          Kesalahan validasi ({e.part}):
                        </p>
                        <ul className="list-disc pl-5 space-y-0.5">
                          {e.errors.slice(0, 6).map((msg, i) => (
                            <li key={i}>{msg}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <StudioReviewModal
        open={reviewStepId !== null}
        overview={reviewStepId !== null ? stepsMap.get(reviewStepId) || null : null}
        validMaterialIds={lookup.validMaterialIds}
        onClose={() => setReviewStepId(null)}
        onUpdatedRecord={handleUpdatedReviewedRecord}
      />
    </div>
  );
}
