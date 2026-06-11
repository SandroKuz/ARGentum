import { Link } from "react-router-dom";

/**
 * BusinessLeadForm — секция «Подключите магазин» на главной.
 *
 * Это TEASER: красивая тёмная карточка с value-prop, а сама заявка
 * (email + телефон + название юр.лица + УНП) живёт на отдельной премиум-
 * странице /business. Так мы не дублируем форму и не плодим коллизии
 * классов с .biz-* со страницы /business — здесь namespace .hbiz-*.
 */
export function BusinessLeadForm() {
  return (
    <section className="hbiz" id="business">
      <div className="hbiz-card">
        <div className="hbiz-body">
          <p className="hbiz-eyebrow">Для бизнеса</p>
          <h2 className="hbiz-title">Подключите магазин к&nbsp;ARdesign</h2>
          <p className="hbiz-sub">
            Покупатели примеряют ваш товар у себя дома до покупки —
            меньше возвратов, выше конверсия, аналитика предпочтений
            в личном кабинете.
          </p>
          <ul className="hbiz-list">
            <li>3D-модели генерируем мы из ваших фото</li>
            <li>Аналитика просмотров и кликов</li>
            <li>Реферальные ссылки и скидки в один клик</li>
            <li>Подключение по инвайту, без публичной регистрации</li>
          </ul>
        </div>

        <div className="hbiz-aside">
          <p className="hbiz-aside-title">Оставьте заявку</p>
          <p className="hbiz-aside-sub">
            Заполните данные юр.лица — свяжемся в течение 1 рабочего дня.
          </p>
          <Link to="/business" className="hbiz-cta">
            Оставить заявку
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </Link>
          <p className="hbiz-hint">
            Или напишите сразу:{" "}
            <a href="mailto:admin@ardesign.by">admin@ardesign.by</a>
          </p>
        </div>
      </div>
    </section>
  );
}
