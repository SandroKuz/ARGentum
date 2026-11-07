/**
 * InquiryModal — buyer sends a contact request to the seller.
 * Accessible modal with form validation, loading state, success feedback.
 */
import { funnelSource } from "../lib/funnel";
import { useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { toast } from "../hooks/useToast";
import { metrica } from "../lib/metrica";

type Channel = "call" | "telegram" | "viber";
type Service = "measure" | "delivery" | "install";
const CHANNELS: { id: Channel; label: string; done: string }[] = [
  { id: "call",     label: "Звонок",   done: "по телефону" },
  { id: "telegram", label: "Telegram", done: "в Telegram" },
  { id: "viber",    label: "Viber",    done: "в Viber" },
];
const SERVICES: { id: Service; label: string }[] = [
  { id: "measure",  label: "Замер" },
  { id: "delivery", label: "Доставка" },
  { id: "install",  label: "Монтаж" },
];

interface Props {
  productId: number;
  productName: string;
  onClose: () => void;
}

export function InquiryModal({ productId, productName, onClose }: Props) {
  const [name, setName]       = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  // Канал и услуги — как у лидеров РБ (Юркас, Alutech): покупатель сам
  // выбирает, как с ним связаться, и сразу отмечает, что нужно кроме товара.
  const [channel, setChannel] = useState<Channel>("call");
  const [services, setServices] = useState<Service[]>([]);
  const toggleService = (s: Service) =>
    setServices(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
  const [loading, setLoading] = useState(false);
  const [sent, setSent]       = useState(false);
  // 99-З: имя и контакт — персональные данные, передаются третьему лицу
  // (продавцу). Нужно явное согласие — галочка НЕ отмечена по умолчанию;
  // сервер тоже требует consent:true.
  const [consent, setConsent] = useState(false);

  const submit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact.trim() || !consent) return;
    setLoading(true);
    try {
      await apiFetch("/api/inquiries", {
        method: "POST",
        body: JSON.stringify({ product_id: productId, name, contact, message, channel, services, consent: true, src: funnelSource() }),
      });
      setSent(true);
      metrica.inquirySent(productId);
      toast.success("Запрос отправлен продавцу!");
      setTimeout(onClose, 2000);
    } catch {
      toast.error("Не удалось отправить — попробуйте ещё раз");
    } finally {
      setLoading(false);
    }
  }, [productId, name, contact, message, channel, services, consent, onClose]);

  return (
    <div className="inquiry-backdrop" onClick={onClose} role="presentation">
      <div
        className="inquiry-modal"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Связаться с продавцом"
      >
        {/* Header */}
        <div className="inquiry-header">
          <div>
            <p className="inquiry-title">Связаться с продавцом</p>
            <p className="inquiry-subtitle">{productName}</p>
          </div>
          <button className="inquiry-close" onClick={onClose} aria-label="Закрыть">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {sent ? (
          <div className="inquiry-success">
            <div className="inquiry-success-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#34c759" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <p className="inquiry-success-title">Запрос отправлен!</p>
            <p className="inquiry-success-sub">Продавец свяжется с вами {CHANNELS.find(c => c.id === channel)?.done}</p>
          </div>
        ) : (
          <form className="inquiry-form" onSubmit={submit}>
            <div className="inquiry-field">
              <label className="inquiry-label" htmlFor="inq-name">Как к вам обращаться <span className="inquiry-opt">необязательно</span></label>
              <input
                id="inq-name"
                className="inquiry-input"
                type="text"
                placeholder="Александр"
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={100}
                autoComplete="name"
              />
            </div>

            <div className="inquiry-field">
              <label className="inquiry-label" htmlFor="inq-contact">Телефон или email</label>
              <input
                id="inq-contact"
                className="inquiry-input"
                type="text"
                placeholder="+375 29 123-45-67 или mail@gmail.com"
                value={contact}
                onChange={e => setContact(e.target.value)}
                required
                maxLength={200}
                autoComplete="tel"
                aria-describedby="inq-contact-why"
              />
              <p id="inq-contact-why" className="inquiry-hint">Только чтобы продавец этого товара ответил вам. Больше никому не передаём.</p>
            </div>

            <fieldset className="inquiry-field inquiry-fieldset">
              <legend className="inquiry-label">Как удобнее связаться</legend>
              <div className="inquiry-seg" role="radiogroup">
                {CHANNELS.map(c => (
                  <label key={c.id} className={`inquiry-seg-opt${channel === c.id ? " is-on" : ""}`}>
                    <input type="radio" name="inq-channel" value={c.id} checked={channel === c.id} onChange={() => setChannel(c.id)} />
                    {c.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="inquiry-field inquiry-fieldset">
              <legend className="inquiry-label">Что ещё нужно <span className="inquiry-opt">необязательно</span></legend>
              <div className="inquiry-chips">
                {SERVICES.map(sv => (
                  <label key={sv.id} className={`inquiry-chip${services.includes(sv.id) ? " is-on" : ""}`}>
                    <input type="checkbox" checked={services.includes(sv.id)} onChange={() => toggleService(sv.id)} />
                    {sv.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="inquiry-field">
              <label className="inquiry-label" htmlFor="inq-msg">Сообщение</label>
              <textarea
                id="inq-msg"
                className="inquiry-textarea"
                placeholder="Вопрос о размерах, цвете, сроках доставки..."
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={3}
                maxLength={1000}
              />
            </div>

            <label className="inquiry-consent">
              <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required />
              <span>
                Согласен на обработку моих имени (если указал) и контакта и их передачу продавцу этого
                товара для ответа на запрос. <Link to="/legal/privacy" target="_blank">Политика конфиденциальности</Link>
              </span>
            </label>

            <button
              type="submit"
              className="inquiry-submit"
              disabled={loading || !contact.trim() || !consent}
            >
              {loading ? <span className="inquiry-spinner" /> : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                  Отправить запрос
                </>
              )}
            </button>

          </form>
        )}
      </div>
    </div>
  );
}
