import { AlertTriangle, RotateCcw } from "lucide-react";

export function EmptyState({ icon: Icon, title, message, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      {Icon && (
        <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-sand-100 text-ink-muted">
          <Icon className="h-6 w-6" />
        </span>
      )}
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {message && <p className="mt-1.5 max-w-sm text-sm text-ink-muted">{message}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, onRetry }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center" role="alert">
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {message && <p className="mt-1.5 max-w-md text-sm text-ink-muted">{message}</p>}
      {onRetry && (
        <button className="btn-ghost mt-6" onClick={onRetry}>
          <RotateCcw className="h-4 w-4" /> Try again
        </button>
      )}
    </div>
  );
}
