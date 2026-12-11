import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Save, X } from 'lucide-react';
import {
  saveReviewedItem,
  type ContentPartStoredRecord,
  type StudioStepOverview,
} from '../../lib/studioService';
import type { StudioPartType } from '../../lib/studioValidator';

interface StudioReviewModalProps {
  open: boolean;
  overview: StudioStepOverview | null;
  validMaterialIds: Set<string>;
  onClose: () => void;
  onUpdatedRecord: (stepId: number, part: StudioPartType, next: ContentPartStoredRecord) => void;
}

const PART_TABS: Array<{ id: StudioPartType; label: string }> = [
  { id: 'kanji', label: 'Kanji' },
  { id: 'kaiwa', label: 'Kaiwa' },
  { id: 'dokkai', label: 'Dokkai' },
];

function getItemSummary(part: StudioPartType, item: unknown, index: number): {
  title: string;
  subtitle: string;
  needsReview: boolean;
} {
  if (!item || typeof item !== 'object') {
    return { title: `Item #${index + 1}`, subtitle: '', needsReview: false };
  }
  const obj = item as Record<string, unknown>;
  const needsReview = obj.needs_review === true;

  if (part === 'kanji') {
    return {
      title: `${String(obj.id || `#${index + 1}`)} · ${String(obj.kanji || '')}`,
      subtitle: `${String(obj.meaning_id || '')} (${Array.isArray(obj.materialIds) ? obj.materialIds.join(', ') : ''})`,
      needsReview,
    };
  }
  if (part === 'kaiwa') {
    const nodeCount = Array.isArray(obj.nodes) ? obj.nodes.length : 0;
    return {
      title: `${String(obj.sceneId || `#${index + 1}`)} · ${String(obj.title_id || '')}`,
      subtitle: `${nodeCount} node · ${Array.isArray(obj.materialIds) ? obj.materialIds.join(', ') : ''}`,
      needsReview,
    };
  }
  const docCount = Array.isArray(obj.documents) ? obj.documents.length : 0;
  const qCount = Array.isArray(obj.questions) ? obj.questions.length : 0;
  return {
    title: `${String(obj.caseId || `#${index + 1}`)} · ${String(obj.title_id || '')}`,
    subtitle: `${obj.mini === true ? 'Mini' : 'Penuh'} · ${docCount} dokumen · ${qCount} soal`,
    needsReview,
  };
}

export function StudioReviewModal({
  open,
  overview,
  validMaterialIds,
  onClose,
  onUpdatedRecord,
}: StudioReviewModalProps) {
  const [activePart, setActivePart] = useState<StudioPartType>('kanji');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editorText, setEditorText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !overview) return;
    const firstAvailable =
      PART_TABS.find((t) => Boolean(overview.parts[t.id]))?.id || 'kanji';
    setActivePart(firstAvailable);
    setEditingIndex(null);
    setEditorText('');
    setError(null);
    setSuccessMsg(null);
  }, [open, overview]);

  if (!open || !overview) return null;

  const currentRecord = overview.parts[activePart];

  const handleOpenEditor = (idx: number, item: unknown) => {
    setEditingIndex(idx);
    setEditorText(JSON.stringify(item, null, 2));
    setError(null);
    setSuccessMsg(null);
  };

  const handleSaveItem = async () => {
    if (!currentRecord || editingIndex === null) return;
    setError(null);
    setSuccessMsg(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(editorText);
    } catch (e) {
      setError(
        `Sintaks JSON tidak valid: ${e instanceof Error ? e.message : String(e)}`,
      );
      return;
    }

    setSaving(true);
    try {
      const updated = await saveReviewedItem({
        stepId: overview.stepId,
        part: activePart,
        itemIndex: editingIndex,
        updatedItem: parsed,
        currentRecord,
        validMaterialIds,
      });
      onUpdatedRecord(overview.stepId, activePart, updated);
      setSuccessMsg(`Item #${editingIndex + 1} berhasil divalidasi dan disimpan.`);
      setEditingIndex(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan item.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tinjau Konten STEP ${overview.stepId}`}
      className="fixed inset-0 z-50 bg-[#2E3A40]/45 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="paper-card rounded-3xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2E3A40]/12 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#43684B]">
              Tinjau &amp; Edit Konten · STEP {overview.stepId}
            </p>
            <h2 className="text-lg font-semibold text-[#2E3A40]">
              Pemeriksaan Item &amp; Validasi JSON
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela tinjau"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] hover:bg-[#EFE6D2] flex items-center justify-center text-[#2E3A40] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-[#2E3A40]/10 flex flex-wrap gap-2">
          {PART_TABS.map((tab) => {
            const rec = overview.parts[tab.id];
            const active = activePart === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActivePart(tab.id);
                  setEditingIndex(null);
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#43684B] text-[#FBF7EE]'
                    : 'bg-[#F6EFE0] text-[#5A6A72] border border-[#2E3A40]/12'
                }`}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-85">
                  ({rec ? rec.items.length : 0})
                </span>
                {rec && rec.needsReviewCount > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#E8C872] text-[#2E3A40]">
                    {rec.needsReviewCount} perlu tinjau
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/40 p-3.5 text-xs text-[#2E3A40] whitespace-pre-line"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="rounded-2xl bg-[#8FB996]/25 border border-[#43684B]/40 p-3.5 text-xs text-[#2E3A40] flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-[#43684B] shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {!currentRecord ? (
            <p className="text-sm text-[#5A6A72]">
              Belum ada konten tersimpan untuk bagian {activePart} di STEP{' '}
              {overview.stepId}.
            </p>
          ) : editingIndex !== null ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#2E3A40]">
                  Mengedit Item #{editingIndex + 1} ({activePart})
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingIndex(null);
                    setError(null);
                  }}
                  className="text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] underline cursor-pointer"
                >
                  Kembali ke daftar item
                </button>
              </div>

              <textarea
                value={editorText}
                onChange={(e) => setEditorText(e.target.value)}
                rows={16}
                spellCheck={false}
                className="w-full rounded-2xl border border-[#2E3A40]/20 bg-[#FBF7EE] p-3.5 font-mono text-xs text-[#2E3A40] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#43684B]/40"
              />

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingIndex(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#2E3A40]/18 text-xs font-semibold text-[#2E3A40] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveItem()}
                  className="min-h-[42px] px-5 rounded-xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>Validasi &amp; Simpan</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-[#5A6A72]">
                Status:{' '}
                <strong className="text-[#2E3A40]">{currentRecord.status}</strong>{' '}
                · Sumber: {currentRecord.sourceFiles.join(', ') || '-'} · Model:{' '}
                {currentRecord.model}
              </p>

              <div className="divide-y divide-[#2E3A40]/10 rounded-2xl border border-[#2E3A40]/12 bg-[#F6EFE0]/50 overflow-hidden">
                {currentRecord.items.map((item, idx) => {
                  const summary = getItemSummary(activePart, item, idx);
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        summary.needsReview ? 'bg-[#E8C872]/20' : ''
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#2E3A40] truncate">
                            {summary.title}
                          </p>
                          {summary.needsReview && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#E8C872]/60 text-[#2E3A40]">
                              <AlertTriangle className="w-3 h-3 text-[#8D6526]" />
                              Perlu Tinjauan
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#5A6A72] truncate">
                          {summary.subtitle}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenEditor(idx, item)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#2E3A40]/18 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-semibold text-[#2E3A40] shrink-0 self-start sm:self-auto cursor-pointer"
                      >
                        Edit JSON
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
