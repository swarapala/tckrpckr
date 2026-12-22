import React, { useEffect, useId, useState } from 'react';

interface ConfirmDialogProps {
  title: string;
  confirmLabel: string;
  /** Shown on the button while the action runs */
  busyLabel: string;
  /** Does the action. Resolves to an error message to show, or null when it worked. */
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
  /** Keeps the confirm button off, for example until something is typed */
  confirmDisabled?: boolean;
  children: React.ReactNode;
}

/** Asks before something is deleted. Cancel has focus, so pressing Enter by accident deletes nothing. */
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title,
  confirmLabel,
  busyLabel,
  onConfirm,
  onClose,
  confirmDisabled,
  children,
}) => {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [busy, onClose]);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    const problem = await onConfirm();
    if (problem) {
      setError(problem);
      setBusy(false);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 !mt-0 bg-scrim/60 flex items-center justify-center z-50 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        className="bg-black border border-white/15 rounded-xl p-6 max-w-md w-full max-h-full overflow-y-auto"
      >
        <h3 id={`${id}-title`} className="text-xl mb-3">
          {title}
        </h3>
        <div id={`${id}-body`} className="text-white/80 space-y-3">
          {children}
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-400 mt-3">
            {error}
          </p>
        )}
        <div className="flex gap-3 pt-6">
          <button
            autoFocus
            onClick={onClose}
            disabled={busy}
            className="flex-1 border border-white/15 hover:bg-white/5 py-2.5 rounded-lg transition-colors disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={busy || confirmDisabled}
            className="flex-1 border border-red-400 text-red-400 hover:bg-red-500/10 py-2.5 rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
