import { useState } from "react";
import { captureLead, isApiError } from "../lib/api";
import { toast } from "../hooks/useToast";

/**
 * BusinessLeadForm — компактная форма «Хочу подключить магазин».
 *
 * Single source: /api/leads (POST) — те же rate-limit и audit, что у
 * других лид-форм. source="b2b-seller", чтобы потом фильтровать.
 *
 * Honest design (не выдумываем цифры): без обещаний «+30% продаж» — только
 * реальный value-prop («покупатели примеряют — меньше возвратов, выше
 * конверсия»). После отправки — toast + предлагаем написать напрямую на
 * admin@ardesign.by для длинных вопросов.
 */
export function BusinessLeadForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || busy) return;
    setBusy(true);
    try {
      await captureLead(email, "b2b-seller");
      setSent(true);
      toast.success("Заявка отправлена. Напишем на email в течение 2 рабочих дней.", "✓");
      setEmail("");
    } catch (err) {
      toast.error(isApiError(err) ? err.message : "Не удалось отправить. Напишите напрямую: admin@ardesign.by");
    } finally { setBusy(false); }
  };

  return (
    <section className="biz" id="business">
      <div className="biz-card">
        <div className="biz-body">
          <p className="biz-eyebrow">Для бизнеса</p>
          <h2 className="biz-title">Подключите магазин к&nbsp;ARdesign</h2>
          <p className="biz-sub">
            Покупатели примеряют ваш товар у себя дома до покупки —
            меньше возвратов, выше конверсия, аналитика предпочтений
            в личном кабинете.
          </p>
          <ul className="biz-list">
            <li>3D-модели генерируем мы из ваших фото</li>
            <li>Аналитика просмотров и кликов</li>
            <li>Реферальные ссылки и скидки в один клик</li>
            <li>Подключение по инвайту, без публичной регистрации</li>
          </ul>
        </div>

        <form className="biz-form" onSubmit={onSubmit}>
          {sent ? (
            <div className="biz-done">
              <span className="biz-done-icon" aria-hidden>
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
              <p className="biz-done-title">Заявка отправлена</p>
              <p className="biz-done-sub">
                Свяжемся в течение 2 рабочих дней. Если срочно —{" "}
                <a href="mailto:admin@ardesign.by">admin@ardesign.by</a>.
              </p>
            </div>
          ) : (
            <>
              <label className="biz-label" htmlFor="biz-email">Email для связи</label>
              <input
                id="biz-email"
                type="email" required autoComplete="email" inputMode="email"
                className="biz-input"
                placeholder="company@example.by"
                value={email}
                onChange={e => setEmail(e.target.value)}
                disabled={busy}
              />
              <button type="submit" className="biz-cta" disabled={busy || !email}>
                {busy ? "…" : "Оставить заявку"}
              </button>
              <p className="biz-hint">
                Или напишите сразу:{" "}
                <a href="mailto:admin@ardesign.by">admin@ardesign.by</a>
              </p>
            </>
          )}
        </form>
      </div>
    </section>
  );
}
