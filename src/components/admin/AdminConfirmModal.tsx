import { AlertTriangle, Loader2 } from 'lucide-react';

interface AdminConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AdminConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: AdminConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2E3A40]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
    >
      <div className="paper-card rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              danger
                ? 'bg-[#E9B7B7]/45 text-[#9B3B3B]'
                : 'bg-[#E8C872]/35 text-[#8A6512]'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2
              id="admin-confirm-title"
              className="text-lg font-semibold text-[#2E3A40]"
            >
              {title}
            </h2>
            <p className="text-sm text-[#5A6A72] leading-relaxed whitespace-pre-line">
              {description}
            </p>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-2xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 text-sm font-medium text-[#2E3A40] cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[44px] px-5 py-2 rounded-2xl text-sm font-semibold text-[#FBF7EE] inline-flex items-center gap-2 cursor-pointer disabled:opacity-55 ${
              danger
                ? 'bg-[#B45D5D] hover:bg-[#9B4949]'
                : 'bg-[#43684B] hover:bg-[#36553D]'
            }`}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
