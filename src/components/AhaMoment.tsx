/**
 * AhaMoment — shown once after the very first AR placement.
 * Explains the core value in 1 sentence, then auto-dismisses.
 * Stored in localStorage so it only fires once per device.
 */
import { useState, useEffect } from "react";

const STORAGE_KEY = "dsar_aha_shown";

interface Props {
  visible: boolean;
}

export function AhaMoment({ visible }: Props) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (visible && !localStorage.getItem(STORAGE_KEY)) {
      setShow(true);
      localStorage.setItem(STORAGE_KEY, "1");
      const t = setTimeout(() => setShow(false), 5000);
      return () => clearTimeout(t);
    }
  }, [visible]);

  if (!show) return null;

  return (
    <div className="aha-moment" role="status" aria-live="polite">
      <div className="aha-moment-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0071e3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4l3 3" />
        </svg>
      </div>
      <div className="aha-moment-text">
        <strong>Вот это и есть AR-примерка</strong>
        <span>Вы только что поставили предмет у себя в комнате в натуральную величину. Перед заказом сверьте размеры с карточкой товара</span>
      </div>
      <button className="aha-moment-close" onClick={() => setShow(false)} aria-label="Закрыть">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
}
