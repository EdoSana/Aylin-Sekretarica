import { AlertCircle, Check, X } from 'lucide-react';

export interface PendingConfirmAction {
  id: string;
  title: string;
  description: string;
  details?: Array<{ label: string; value: string }>;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface ConfirmActionModalProps {
  action: PendingConfirmAction | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmActionModal({
  action,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  if (!action) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
    >
      <div className="glass-panel w-full max-w-md rounded-3xl p-5 text-[#faf1ea] animate-sheet-up">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                action.destructive
                  ? 'bg-[#c4343e]/25 border-[#ff9da6]/40 text-[#ffb8be]'
                  : 'bg-[#e6ad8d]/20 border-[#f2c4ab]/35 text-[#f4cfb9]'
              }`}
            >
              <AlertCircle className="h-4.5 w-4.5" />
            </div>
            <h2
              id="confirm-action-title"
              className="font-display text-base font-semibold text-[#fff6f0]"
            >
              {action.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Zatvori"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#bfa296] hover:bg-white/[0.08] hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#e5cec3]">{action.description}</p>

        {action.details && action.details.length > 0 && (
          <div className="mt-3 rounded-2xl bg-black/30 border border-white/[0.1] p-3 space-y-1.5">
            {action.details.map((row, idx) => (
              <div key={idx} className="text-xs">
                <span className="text-[#b89a8e]">{row.label}: </span>
                <span className="text-[#fff4ec] whitespace-pre-wrap break-words">{row.value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-10 rounded-full border border-white/[0.15] bg-white/[0.06] px-4 text-xs font-medium text-[#e7cfc4] transition hover:bg-white/[0.12] disabled:opacity-50"
          >
            Odustani
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-60 ${
              action.destructive
                ? 'glass-pill-danger text-[#fff4f5]'
                : 'glass-pill-btn text-[#fff6f0]'
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            {busy ? 'Izvršavam...' : action.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
