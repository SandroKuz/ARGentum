/**
 * Global toast system — call toast() from anywhere.
 * Toasts auto-dismiss after 3s. Max 3 visible at once.
 */
import { useState, useCallback, useEffect, useRef } from "react";

export type ToastType = "success" | "error" | "info" | "warning";

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
  icon?: string;
}

type ToastListener = (toast: Omit<Toast, "id">) => void;
const listeners: ToastListener[] = [];
let nextId = 1;

// Public API — call from anywhere, no context needed
export function toast(message: string, type: ToastType = "success", icon?: string) {
  listeners.forEach(fn => fn({ message, type, icon }));
}
toast.success = (msg: string, icon?: string) => toast(msg, "success", icon);
toast.error   = (msg: string, icon?: string) => toast(msg, "error",   icon);
toast.info    = (msg: string, icon?: string) => toast(msg, "info",    icon);
toast.warn    = (msg: string, icon?: string) => toast(msg, "warning", icon);

export function useToastProvider() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
    const t = timers.current.get(id);
    if (t) { clearTimeout(t); timers.current.delete(id); }
  }, []);

  useEffect(() => {
    const listener: ToastListener = (t) => {
      const id = nextId++;
      setToasts(prev => [...prev.slice(-2), { ...t, id }]); // max 3
      const timer = setTimeout(() => dismiss(id), 3000);
      timers.current.set(id, timer);
    };
    listeners.push(listener);
    return () => {
      const idx = listeners.indexOf(listener);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }, [dismiss]);

  return { toasts, dismiss };
}
