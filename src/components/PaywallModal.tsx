import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { toast } from "../hooks/useToast";

export function PaywallModal({ onClose }: { onClose: () => void }) {
  const { user } = useSession();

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
          Оформите Pro для безлимитного AR-просмотра дверей в вашем пространстве.
        </p>

        <div className="plan-card">
          <span className="plan-name">Pro</span>
          <span className="plan-price">20 BYN / мес</span>
          <span className="plan-desc">Безлимитные AR-просмотры</span>
        </div>

        <button
          className="submit-btn"
          onClick={() => toast.info("Оплата в разработке. Свяжитесь: pay@argentum.by", "📧")}
        >
          Оформить Pro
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
