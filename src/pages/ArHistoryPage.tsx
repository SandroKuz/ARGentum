/**
 * AR History — replay your saved AR sessions.
 * Data lives in localStorage (offline-first) and syncs to /api/ar-history.
 */
import { useArHistory } from "../hooks/useArHistory";
import { Link } from "react-router-dom";
import { formatPrice } from "../lib/utils";

function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.floor(diff / 60_000);
  const h = Math.floor(diff / 3_600_000);
  const d = Math.floor(diff / 86_400_000);
  if (m < 1)  return "только что";
  if (m < 60) return `${m} мин назад`;
  if (h < 24) return `${h} ч назад`;
  if (d < 7)  return `${d} дн назад`;
  return new Date(ms).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

export function ArHistoryPage() {
  const { history, remove } = useArHistory();

  return (
    <div className="page arh-page">
      <div className="page-header">
        <Link to="/" className="page-header-back" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
        </Link>
        <h1 className="page-header-title">История AR</h1>
      </div>

      {history.length === 0 ? (
        <div className="arh-empty">
          <div className="arh-empty-icon">
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
              <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <p className="arh-empty-title">Нет сохранённых примерок</p>
          <p className="arh-empty-sub">Сделайте скриншот во время AR-просмотра — он появится здесь</p>
          <Link to="/doors/entrance" className="arh-empty-cta">Открыть каталог</Link>
        </div>
      ) : (
        <>
          <p className="arh-count">{history.length} примерок сохранено</p>
          <div className="arh-grid">
            {history.map(snap => (
              <div key={snap.id} className="arh-card">
                {/* Thumbnail */}
                <Link to={`/model/${snap.productId}?ar=1`} className="arh-thumb-link">
                  <img
                    src={snap.thumbnail}
                    alt={snap.productName}
                    className="arh-thumb"
                    loading="lazy"
                    decoding="async"
                  />
                  {/* Replay badge */}
                  <div className="arh-replay-badge">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                      <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                    </svg>
                    AR
                  </div>
                </Link>

                {/* Info */}
                <div className="arh-info">
                  <p className="arh-name" title={snap.productName}>{snap.productName}</p>
                  <p className="arh-time">{timeAgo(snap.savedAt)}</p>
                </div>

                {/* Actions */}
                <div className="arh-actions">
                  <Link to={`/model/${snap.productId}?ar=1`} className="arh-btn-replay">
                    Повторить AR
                  </Link>
                  <button
                    className="arh-btn-delete"
                    onClick={() => remove(snap.id)}
                    aria-label="Удалить"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6M14 11v6" />
                      <path d="M9 6V4h6v2" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
