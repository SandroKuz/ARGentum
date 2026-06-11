/**
 * Заявка от магазина (B2B-lead). Отдельная страница, чтобы не мусорить
 * buyer-facing homepage seller-targeted copy (master-prompt 2).
 *
 * Поля: email + phone + название юр.лица/ИП + УНП (9 цифр МНС РБ).
 * UNIQUE на УНП блокирует повторные заявки одним юр.лицом, но мы всё равно
 * шлём уведомление с пометкой «повторная», чтобы founder видел упорство.
 *
 * 99-З: явный consent-чекбокс ДО загрузки трекеров (тут трекеров нет — форма
 * чистая, согласие требуется только на ОПД).
 */
import { useState } from "react";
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

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Клиентская быстрая валидация — сервер всё равно перепроверяет.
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
        toast.success("Вы уже подавали заявку — мы свяжемся в порядке очереди", "📋");
      } else {
        toast.success("Заявка принята! Мы свяжемся в течение 1 рабочего дня", "✅");
      }
    } catch (err) {
      setError(isApiError(err) ? err.message : "Не удалось отправить заявку");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="page auth-v2-page">
        <MetaTags title="Заявка принята — ARdesign для магазинов" description="Заявка магазина на подключение к ARdesign принята" />
        <div className="auth-v2-card biz-success">
          <div className="biz-success-icon" aria-hidden="true">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h1 className="auth-v2-title">{done.duplicate ? "Заявка уже у нас" : "Заявка принята"}</h1>
          <p className="auth-v2-sub">
            {done.duplicate
              ? "Юр.лицо с этим УНП уже подавало заявку. Мы свяжемся в порядке очереди — ускорять повторными отправками не нужно."
              : "Свяжемся в течение 1 рабочего дня. Если потребуется — пришлём договор и пригласительный код для подключения каталога."}
          </p>
          <button className="auth-v2-input biz-back-btn" onClick={() => navigate("/")}>
            На главную
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page auth-v2-page">
      <MetaTags
        title="ARdesign для магазинов — оставить заявку"
        description="Подключение магазина мебели, дверей, декора к ARdesign WebAR-каталогу. Заявка на сотрудничество для ИП и юр.лиц РБ."
      />
      <Link to="/" className="auth-v2-back" aria-label="Назад">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
      </Link>

      <div className="auth-v2-card biz-card">
        <p className="biz-eyebrow">Для магазинов и производителей</p>
        <h1 className="auth-v2-title">Подключить каталог</h1>
        <p className="auth-v2-sub">
          Покупатели смотрят ваши товары в реальной обстановке — прямо в браузере,
          без приложений. Заявка для ИП и юр.лиц РБ.
        </p>

        <form className="auth-v2-form" onSubmit={onSubmit} noValidate>
          <div className="auth-v2-field">
            <label className="auth-v2-label" htmlFor="biz-company">Название ИП или юр.лица</label>
            <input
              id="biz-company"
              className="auth-v2-input"
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              placeholder="ООО «Двери Беларуси»"
              autoComplete="organization"
              required
              maxLength={200}
            />
          </div>

          <div className="auth-v2-field">
            <label className="auth-v2-label" htmlFor="biz-unp">УНП <span className="biz-hint">9 цифр</span></label>
            <input
              id="biz-unp"
              className="auth-v2-input biz-input-mono"
              value={unp}
              onChange={e => setUnp(e.target.value.replace(/\D/g, "").slice(0, 9))}
              placeholder="291943813"
              inputMode="numeric"
              pattern="\d{9}"
              maxLength={9}
              required
            />
          </div>

          <div className="auth-v2-field">
            <label className="auth-v2-label" htmlFor="biz-email">Email для связи</label>
            <input
              id="biz-email"
              className="auth-v2-input"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="director@company.by"
              autoComplete="email"
              required
              maxLength={254}
            />
          </div>

          <div className="auth-v2-field">
            <label className="auth-v2-label" htmlFor="biz-phone">Телефон</label>
            <input
              id="biz-phone"
              className="auth-v2-input"
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="+375 29 123 45 67"
              autoComplete="tel"
              required
              maxLength={20}
            />
          </div>

          <label className="biz-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={e => setConsent(e.target.checked)}
            />
            <span>
              Соглашаюсь на обработку email/телефона/УНП для связи в рамках
              <Link to="/legal/privacy"> Политики 99-З</Link>.
            </span>
          </label>

          {error && <p className="biz-error">{error}</p>}

          <button type="submit" className="biz-cta" disabled={busy}>
            {busy ? "Отправляем…" : "Отправить заявку"}
          </button>

          <p className="biz-fineprint">
            Свяжемся в течение 1 рабочего дня. Без спама — данные нужны только
            для проверки юр.лица в реестре МНС и связи по поводу подключения.
          </p>
        </form>
      </div>
    </div>
  );
}
