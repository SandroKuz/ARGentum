import { Check, X, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { useToastProvider, type Toast } from "../hooks/useToast";

const ICONS: Record<string, LucideIcon> = {
  success: Check,
  error:   X,
  info:    Info,
  warning: TriangleAlert,
};

const COLORS: Record<string, string> = {
  success: "#34c759",
  error:   "#ff3b30",
  info:    "#0071e3",
  warning: "#ff9500",
};

function ToastItem({ t, onDismiss }: { t: Toast; onDismiss: () => void; [k: string]: unknown }) {
  const Icon = ICONS[t.type];
  return (
    <div className="toast-item" role="alert" onClick={onDismiss}>
      <span className="toast-icon" style={{ background: COLORS[t.type] }} aria-hidden="true">
        <Icon size={16} strokeWidth={2.4} />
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
