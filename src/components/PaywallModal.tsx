import { useState } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { toast } from "../hooks/useToast";
import { apiFetch } from "../lib/api";
import { metrica } from "../lib/metrica";

export function PaywallModal({ onClose }: { onClose: () => void }) {
  const { user } = useSession();
  const [paying, setPaying] = useState(false);

  const handleUpgrade = async () => {
    if (!user) { onClose(); window.location.href = "/login"; return; }
    setPaying(true);
    try {
      const data = await apiFetch<{ checkout_url: string; demo?: boolean; message?: string }>(
        "/api/payments/create",
        { method: "POST", body: JSON.stringify({ email: user.email }) },
      );
      if (data.demo) {
        toast.info(data.message ?? "Оплата скоро будет доступна. Напишите: pay@ardesign.by", "📧");
        onClose();
      } else {
        metrica.paymentInitiated();
        window.location.href = data.checkout_url;
      }
    } catch {
      toast.error("Ошибка соединения. Попробуйте позже или напишите pay@ardesign.by");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Закрыть">✕</button>

        <div className="modal-icon">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#0058a3" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </div>

        <h2 className="modal-title">Бесплатные просмотры закончились</h2>
        <p className="modal-text">
          {user?.ar_credits != null && user.ar_credits > 0
            ? `У вас осталось ${user.ar_credits} AR-просмотров. Пополните пакет или перейдите на Pro.`
            : "Оформите Pro для безлимитного AR-просмотра дверей в вашем пространстве."}
        </p>

        <div className="plan-card">
          <span className="plan-name">Pro</span>
          <span className="plan-price">20 BYN / мес</span>
          <span className="plan-desc">Безлимитные AR-просмотры</span>
        </div>

        <button className="submit-btn" onClick={handleUpgrade} disabled={paying}>
          {paying ? "Переход к оплате..." : "Оформить Pro"}
        </button>

        {!user && (
          <p className="modal-hint">
            Уже есть Pro? <Link to="/login" onClick={onClose}>Войдите</Link>
          </p>
        )}
      </div>
    </div>
  );
}
