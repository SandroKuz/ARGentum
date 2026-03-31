import { useToastProvider, type Toast } from "../hooks/useToast";

const ICONS: Record<string, string> = {
  success: "✓",
  error:   "✕",
  info:    "ℹ",
  warning: "⚠",
};

const COLORS: Record<string, string> = {
  success: "#34c759",
  error:   "#ff3b30",
  info:    "#0071e3",
  warning: "#ff9500",
};

function ToastItem({ t, onDismiss }: { t: Toast; onDismiss: () => void; [k: string]: unknown }) {
  return (
    <div className="toast-item" role="alert" onClick={onDismiss}>
      <span className="toast-icon" style={{ background: COLORS[t.type] }}>
        {t.icon ?? ICONS[t.type]}
      </span>
      <span className="toast-msg">{t.message}</span>
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismiss } = useToastProvider();
  if (!toasts.length) return null;
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map(t => (
        <ToastItem key={t.id} t={t} onDismiss={() => dismiss(t.id)} />
      ))}
    </div>
  );
}
