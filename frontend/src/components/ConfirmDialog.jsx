import { useEffect } from "react";

export default function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", cancelLabel = "Keep", danger, loading, onConfirm, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && !loading && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" onClick={() => !loading && onClose()}>
      <div className="card w-full max-w-md animate-fadeUp p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-ink">{title}</h3>
        {message && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{message}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button className="btn-ghost" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </button>
          <button className={danger ? "btn-danger" : "btn-primary"} onClick={onConfirm} disabled={loading}>
            {loading ? "Please wait…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
