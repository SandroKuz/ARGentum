/**
 * /business — Premium B2B-onboarding для ИП/ЮЛ.
 * Стиль: Stripe Connect / Linear (dark luxe + coral accent), но адаптирован
 * под РБ-реальность: доверие к 99-З, МНС-валидация, явный consent, упоминание
 * договора + комиссионных правил.
 *
 * Layout:
 *   Desktop: 2-col split — value-prop слева, form-card справа (sticky).
 *   Mobile:  stacked, form вверху.
 *
 * Идемпотентность по УНП — на сервере (UNIQUE INDEX). UI выдаёт разный success
 * для нового vs. повторного УНП.
 */
import { useState } from "react";
import { Scale, Clock, Wallet } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";
import { captureBusinessLead, isApiError } from "../lib/api";
import { toast } from "../hooks/useToast";

const UNP_RE = /^\d{9}$/;
const PHONE_RE = /^[+\d\s()-]{7,20}$/;

export function BusinessPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+375 ");
  const [companyName, setCompanyName] = useState("");
  const [unp, setUnp] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { duplicate: boolean }>(null);
  const [error, setError] = useState("");
  const [focused, setFocused] = useState<string>("");

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^.+@.+\..+$/.test(email)) return setError("Введите корректный email");
    if (!PHONE_RE.test(phone)) return setError("Телефон в формате +375 XX XXX XX XX");
    if (companyName.trim().length < 2) return setError("Укажите название ИП или юр.лица");
    if (!UNP_RE.test(unp)) return setError("УНП — ровно 9 цифр (формат МНС РБ)");
    if (!consent) return setError("Нужно согласие на обработку данных (99-З)");

    setBusy(true);
    try {
      const r = await captureBusinessLead({
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        company_name: companyName.trim(),
        unp: unp.trim(),
      });
      setDone(r);
      if (r.duplicate) {
        toast.success("Заявка по этому УНП уже у нас — свяжемся в порядке очереди");
      } else {
        toast.success("Заявка принята. Свяжемся в течение 1 рабочего дня");
      }
    } catch (err) {
      setError(isApiError(err) ? err.message : "Не удалось отправить заявку");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="biz-page">
        <MetaTags title="Заявка принята — ARdesign для бизнеса" description="Заявка магазина на подключение к ARdesign принята" />
        <main className="biz-shell">
          <div className="biz-success-card">
            <div className="biz-success-mark" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h1 className="biz-success-title">
              {done.duplicate ? "Уже в очереди" : "Заявка принята"}
            </h1>
            <p className="biz-success-sub">
              {done.duplicate
                ? "Юр.лицо с этим УНП уже подавало заявку. Мы свяжемся в порядке очереди — ускорять повторными отправками не нужно."
                : "Свяжемся в течение 1 рабочего дня. Пришлём договор и пригласительный код для подключения каталога."}
            </p>
            <div className="biz-success-row">
              <a href="https://t.me/Design_AR_bot" target="_blank" rel="noopener noreferrer" className="biz-btn biz-btn-ghost">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M9.78 18.65 10 14.83l7.04-6.39c.31-.28-.07-.42-.48-.17L7.74 13.9 3.64 12.6c-.88-.27-.89-.88.2-1.32l16.06-6.18c.73-.34 1.43.17 1.15 1.29l-2.74 12.92c-.19.91-.74 1.13-1.5.7L12.6 17.05l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                </svg>
                Написать боту в Telegram
              </a>
              <button className="biz-btn biz-btn-primary" onClick={() => navigate("/")}>
                На главную
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="biz-page">
      <MetaTags
        title="ARdesign для бизнеса — подключить магазин"
        description="WebAR-каталог для ИП и юр.лиц РБ. 3D-модели из ваших фото, аналитика просмотров, реферальные ссылки. Подключение по инвайту."
        image="https://ardesign.by/og/business.jpg"
        url="https://ardesign.by/business"
      />
      <Link to="/" className="biz-back" aria-label="На главную">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        ARdesign
      </Link>

      <main className="biz-shell">
        <div className="biz-grid">
          {/* ── LEFT: value proposition ─────────────────────────── */}
          <aside className="biz-pitch">
            <span className="biz-eyebrow">Для бизнеса</span>
            <h1 className="biz-h1">
              Подключите магазин <br />
              к каталогу <span className="biz-h1-accent">ARdesign</span>
            </h1>
            <p className="biz-lede">
              Покупатели примеряют ваши товары у себя дома — прямо в браузере,
              без приложений. Меньше возвратов, выше конверсия, быстрее закрытие сделки.
            </p>

            <ul className="biz-bullets">
              <li>
                <span className="biz-bullet-num">01</span>
                <div>
                  <strong>3D-модели из ваших фото.</strong>
                  Загрузите 6-12 фото товара — за сутки соберём WebAR-модель
                  и опубликуем в каталоге.
                </div>
              </li>
              <li>
                <span className="biz-bullet-num">02</span>
                <div>
                  <strong>Аналитика просмотров и кликов.</strong>
                  Видите какие модели смотрят, по каким реф-ссылкам, в каких
                  городах — данные обновляются ежедневно.
                </div>
              </li>
              <li>
                <span className="biz-bullet-num">03</span>
                <div>
                  <strong>Реферальные ссылки в один клик.</strong>
                  Отправляйте клиенту персональную AR-ссылку — все продажи
                  по ней засчитываются на ваш аккаунт.
                </div>
              </li>
              <li>
                <span className="biz-bullet-num">04</span>
                <div>
                  <strong>Подключение по инвайту.</strong>
                  Проверяем юр.лицо по реестру МНС, подписываем договор,
                  выдаём пригласительный код. Без публичной саморегистрации.
                </div>
              </li>
            </ul>

            <Link to="/podkljuchenie" className="biz-howto-link">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
              </svg>
              Как встроить себе на сайт
              <svg className="biz-howto-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </Link>

            <div className="biz-trust">
              <div className="biz-trust-item">
                <span className="biz-trust-icon" aria-hidden="true"><Scale size={18} strokeWidth={1.8} /></span>
                <span>Договор · 99-З · 90-З · 231-З</span>
              </div>
              <div className="biz-trust-item">
                <span className="biz-trust-icon" aria-hidden="true"><Clock size={18} strokeWidth={1.8} /></span>
                <span>Ответ за 1 рабочий день</span>
              </div>
              <div className="biz-trust-item">
                <span className="biz-trust-icon" aria-hidden="true"><Wallet size={18} strokeWidth={1.8} /></span>
                <span>Расчёты в BYN · BePaid · ЕРИП</span>
              </div>
            </div>
          </aside>

          {/* ── RIGHT: form card ───────────────────────────────── */}
          <section className="biz-card" aria-label="Форма заявки">
            <div className="biz-card-glow" aria-hidden="true" />
            <div className="biz-card-inner">
              <header className="biz-card-head">
                <h2 className="biz-card-title">Заявка на подключение</h2>
                <p className="biz-card-sub">
                  Заполните данные юр.лица — свяжемся в течение 1 рабочего дня.
                </p>
              </header>

              {/* Альтернативный путь — DM боту. Master-prompt: «непонятно
                  где написать боту». Делаем явный premium-tile с avatarom бота
                  ВВЕРХУ формы, не маленьким текстом внизу. */}
              <a href="https://t.me/Design_AR_bot" target="_blank" rel="noopener noreferrer" className="biz-bot-cta">
                <span className="biz-bot-cta-icon" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M9.78 18.65 10 14.83l7.04-6.39c.31-.28-.07-.42-.48-.17L7.74 13.9 3.64 12.6c-.88-.27-.89-.88.2-1.32l16.06-6.18c.73-.34 1.43.17 1.15 1.29l-2.74 12.92c-.19.91-.74 1.13-1.5.7L12.6 17.05l-1.99 1.93c-.23.23-.42.42-.83.42z"/>
                  </svg>
                </span>
                <span className="biz-bot-cta-text">
                  <strong>Написать сразу боту в Telegram</strong>
                  <span>@Design_AR_bot — личный диалог, не публичный канал</span>
                </span>
                <svg className="biz-bot-cta-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
              </a>

              <div className="biz-divider" aria-hidden="true"><span>или заполни форму</span></div>

              <form className="biz-form" onSubmit={onSubmit} noValidate>
                <div className={`biz-field ${focused === "company" ? "biz-field-focus" : ""}`}>
                  <label className="biz-label" htmlFor="biz-company">Название ИП или юр.лица</label>
                  <input
                    id="biz-company"
                    className="biz-input"
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    onFocus={() => setFocused("company")}
                    onBlur={() => setFocused("")}
                    placeholder="ООО «Фирма»"
                    autoComplete="organization"
                    required
                    maxLength={200}
                  />
                </div>

                <div className={`biz-field ${focused === "unp" ? "biz-field-focus" : ""}`}>
                  <label className="biz-label" htmlFor="biz-unp">
                    УНП
                    <span className="biz-label-hint">9 цифр · сверим в МНС РБ</span>
                  </label>
                  <input
                    id="biz-unp"
                    className="biz-input biz-input-mono"
                    value={unp}
                    onChange={e => setUnp(e.target.value.replace(/\D/g, "").slice(0, 9))}
                    onFocus={() => setFocused("unp")}
                    onBlur={() => setFocused("")}
                    placeholder="291943813"
                    inputMode="numeric"
                    pattern="\d{9}"
                    maxLength={9}
                    required
                  />
                </div>

                <div className="biz-row">
                  <div className={`biz-field ${focused === "email" ? "biz-field-focus" : ""}`}>
                    <label className="biz-label" htmlFor="biz-email">Email</label>
                    <input
                      id="biz-email"
                      className="biz-input"
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      onFocus={() => setFocused("email")}
                      onBlur={() => setFocused("")}
                      placeholder="director@firma.by"
                      autoComplete="email"
                      required
                      maxLength={254}
                    />
                  </div>

                  <div className={`biz-field ${focused === "phone" ? "biz-field-focus" : ""}`}>
                    <label className="biz-label" htmlFor="biz-phone">Телефон</label>
                    <input
                      id="biz-phone"
                      className="biz-input"
                      type="tel"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      onFocus={() => setFocused("phone")}
                      onBlur={() => setFocused("")}
                      placeholder="+375 29 123 45 67"
                      autoComplete="tel"
                      required
                      maxLength={20}
                    />
                  </div>
                </div>

                <label className="biz-consent">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={e => setConsent(e.target.checked)}
                  />
                  <span>
                    Соглашаюсь на обработку email, телефона и УНП для связи
                    в рамках <Link to="/legal/privacy">Политики 99-З</Link>.
                  </span>
                </label>

                {error && (
                  <p className="biz-error" role="alert">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                    {error}
                  </p>
                )}

                <button type="submit" className="biz-btn biz-btn-primary biz-submit" disabled={busy}>
                  {busy ? "Отправляем…" : "Отправить заявку"}
                  {!busy && (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14M13 5l7 7-7 7" />
                    </svg>
                  )}
                </button>

              </form>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
