/**
 * ProductReviews — star ratings + text reviews with AR badge.
 * Features: star rating display, add review form, AR-verified badge.
 */
import { useEffect, useState } from "react";
import { Star, MessageCircle } from "lucide-react";
import { useSession } from "../hooks/useSession";
import { toast } from "../hooks/useToast";
import { apiFetch, isApiError } from "../lib/api";

interface Review {
  id: number;
  rating: number;
  text: string | null;
  ar_used: number;
  user_email: string;
  created_at: string;
}

interface ReviewStats {
  count: number;
  avg: number;
  ar_count: number;
}

function Stars({ n, size = 16, interactive = false, onChange }: {
  n: number; size?: number; interactive?: boolean; onChange?: (n: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const display = hover || n;
  return (
    <span
      className="stars-row"
      style={{ fontSize: size, lineHeight: 1 }}
      role={interactive ? "group" : "img"}
      aria-label={interactive ? "Выберите оценку" : `Оценка ${n} из 5`}
    >
      {[1, 2, 3, 4, 5].map(i => (
        <span
          key={i}
          className={`star ${i <= display ? "star-filled" : "star-empty"}`}
          style={{ cursor: interactive ? "pointer" : "default" }}
          onMouseEnter={() => interactive && setHover(i)}
          onMouseLeave={() => interactive && setHover(0)}
          onClick={() => interactive && onChange?.(i)}
          role={interactive ? "button" : undefined}
          aria-label={interactive ? `Оценка ${i} из 5` : undefined}
          aria-hidden={interactive ? undefined : true}
        >
          <Star size={size} strokeWidth={1.8} fill={i <= display ? "currentColor" : "none"} aria-hidden="true" />
        </span>
      ))}
    </span>
  );
}

function RatingBar({ label, count, total }: { label: string; count: number; total: number }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="rating-bar-row">
      <span className="rating-bar-label" aria-label={`Оценка ${label} из 5`}>{label}<Star size={11} fill="currentColor" strokeWidth={0} aria-hidden="true" style={{ marginLeft: 2, verticalAlign: "-1px" }} /></span>
      <div className="rating-bar-track">
        <div className="rating-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="rating-bar-count">{count}</span>
    </div>
  );
}

export function ProductReviews({ productId, arUsed = false }: { productId: number; arUsed?: boolean }) {
  const { user } = useSession();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<ReviewStats>({ count: 0, avg: 0, ar_count: 0 });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const fetchReviews = () => {
    apiFetch<{ reviews: Review[]; stats: ReviewStats }>(`/api/products/${productId}/reviews`)
      .then(d => { setReviews(d.reviews); setStats(d.stats); })
      .catch(() => {});
  };

  useEffect(() => {
    setLoading(true);
    const ctrl = new AbortController();
    apiFetch<{ reviews: Review[]; stats: ReviewStats }>(`/api/products/${productId}/reviews`)
      .then(d => { if (!ctrl.signal.aborted) { setReviews(d.reviews); setStats(d.stats); setLoading(false); } })
      .catch(() => { if (!ctrl.signal.aborted) setLoading(false); });
    return () => ctrl.abort();
  }, [productId]);

  const submitReview = async () => {
    if (rating === 0) { toast.warn("Выберите оценку от 1 до 5"); return; }
    setSubmitting(true);
    try {
      await apiFetch(`/api/products/${productId}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating, text: text.trim(), ar_used: arUsed }),
      });
      toast.success("Отзыв опубликован! Спасибо");
      setSubmitted(true);
      setShowForm(false);
      fetchReviews();
    } catch (e: unknown) {
      if (isApiError(e) && e.status === 409) { toast.info("Вы уже оставили отзыв на этот товар"); setShowForm(false); return; }
      toast.error("Не удалось отправить отзыв");
    } finally {
      setSubmitting(false);
    }
  };

  // Distribution by star
  const dist = [5, 4, 3, 2, 1].map(s => ({
    label: `${s}`,
    count: reviews.filter(r => r.rating === s).length,
  }));

  const formatDate = (s: string) =>
    new Date(s).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });

  return (
    <section className="reviews-section">
      <div className="reviews-header">
        <h3 className="reviews-title">Отзывы покупателей</h3>
        {!submitted && !showForm && (
          <button className="reviews-add-btn" onClick={() => setShowForm(true)}>
            + Написать отзыв
          </button>
        )}
      </div>

      {/* Aggregate stats */}
      {stats.count > 0 && (
        <div className="reviews-stats">
          <div className="reviews-avg">
            <span className="reviews-avg-num">{stats.avg}</span>
            <Stars n={Math.round(stats.avg)} size={20} />
            <span className="reviews-avg-count">{stats.count} отзывов</span>
            {stats.ar_count > 0 && (
              <span className="reviews-ar-badge">{stats.ar_count} через AR</span>
            )}
          </div>
          <div className="reviews-dist">
            {dist.map(d => (
              <RatingBar key={d.label} label={d.label} count={d.count} total={stats.count} />
            ))}
          </div>
        </div>
      )}

      {/* Add review form */}
      {showForm && (
        <div className="review-form">
          <p className="review-form-title">Ваша оценка</p>
          <Stars n={rating} size={32} interactive onChange={setRating} />
          <textarea
            className="review-form-textarea"
            placeholder="Расскажите о двери — качество, установка, впечатления…"
            value={text}
            onChange={e => setText(e.target.value)}
            maxLength={500}
            rows={4}
          />
          <p className="review-form-hint">{text.length}/500</p>
          {arUsed && (
            <div className="review-ar-note">Ваш отзыв отметится как «проверено через AR»</div>
          )}
          <div className="review-form-actions">
            <button className="review-cancel-btn" onClick={() => setShowForm(false)} disabled={submitting}>
              Отмена
            </button>
            <button className="review-submit-btn" onClick={submitReview} disabled={submitting || rating === 0}>
              {submitting ? "Отправка…" : "Опубликовать"}
            </button>
          </div>
        </div>
      )}

      {/* Reviews list */}
      {loading ? (
        <div className="reviews-loading">
          {[1, 2, 3].map(i => <div key={i} className="skeleton review-skeleton" />)}
        </div>
      ) : reviews.length === 0 ? (
        <div className="reviews-empty">
          <MessageCircle size={32} strokeWidth={1.6} aria-hidden="true" />
          <p>Отзывов пока нет. Будьте первым!</p>
        </div>
      ) : (
        <div className="reviews-list">
          {reviews.map(r => (
            <div key={r.id} className="review-card">
              <div className="review-card-top">
                <Stars n={r.rating} size={14} />
                {r.ar_used ? <span className="review-ar-chip">AR</span> : null}
                <span className="review-card-date">{formatDate(r.created_at)}</span>
              </div>
              <p className="review-card-author">{r.user_email}</p>
              {r.text && <p className="review-card-text">{r.text}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
