import { useEffect, useState } from "react";
import type { Badge } from "../lib/achievements";

/**
 * AchievementToast — one-shot unlock celebration.
 *
 * Mounts post-AR placement in ModelPage. Receives a Badge (or null) and, when
 * non-null, slides in from the top with a soft confetti-less premiere. Auto-
 * dismisses after 4500ms; tap-to-dismiss available.
 *
 * Why no canvas-confetti: ArConfetti already fires on the first ever AR
 * placement. Stacking two celebrations on the same surface reads as Vegas,
 * not Apple. The badge IS the celebration.
 */
interface Props {
  badge: Badge | null;
  /** Called after fade-out animation completes so parent can clear state. */
  onDismiss: () => void;
}

export function AchievementToast({ badge, onDismiss }: Props) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!badge) return;
    setLeaving(false);
    const hideId = window.setTimeout(() => setLeaving(true), 4500);
    return () => window.clearTimeout(hideId);
  }, [badge?.id]);

  // After the leaving animation finishes, let the parent clear the badge.
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(onDismiss, 320);
    return () => window.clearTimeout(id);
  }, [leaving, onDismiss]);

  if (!badge) return null;

  return (
    <div
      className={`ach-toast ${leaving ? "ach-toast--leaving" : ""}`}
      role="status"
      aria-live="polite"
      onClick={() => setLeaving(true)}
    >
      <div className="ach-toast-emoji" aria-hidden><badge.icon size={26} strokeWidth={1.8} /></div>
      <div className="ach-toast-body">
        <p className="ach-toast-eyebrow">Достижение разблокировано</p>
        <p className="ach-toast-title">{badge.title}</p>
        <p className="ach-toast-blurb">{badge.blurb}</p>
      </div>
    </div>
  );
}
