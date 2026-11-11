/**
 * SellerTelegramCard — «Заявки в Telegram» в кабинете продавца.
 *
 * Ответ в течение часа даёт в ~7 раз больше квалифицированных лидов, чем ответ
 * позже (HBR, 2,2 тыс. компаний) — поэтому заявка должна прилетать продавцу
 * в Telegram сразу, а не ждать, пока он откроет почту.
 * Привязка: одноразовая ссылка t.me/<bot>?start=link_TOKEN → бот ставит
 * telegram_id (routes/telegram.ts), routes/inquiries.ts шлёт туда заявки.
 */
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import { toast } from "../hooks/useToast";

type Status = { linked: boolean; username: string | null; bot: boolean };

export function SellerTelegramCard() {
  const [st, setSt] = useState<Status | null>(null);
  const [waiting, setWaiting] = useState(false);
  const poll = useRef(0);

  const load = () => apiFetch<Status>("/api/seller/telegram").then(setSt).catch(() => {});
  useEffect(() => { load(); return () => window.clearInterval(poll.current); }, []);

  const connect = async () => {
    // Окно открываем синхронно в жесте — иначе iOS Safari блокирует попап.
    const w = window.open("", "_blank");
    try {
      const { url } = await apiFetch<{ url: string }>("/api/seller/telegram/link", { method: "POST" });
      if (w) w.location.href = url; else window.location.href = url;
      setWaiting(true);
      let n = 0;
      window.clearInterval(poll.current);
      poll.current = window.setInterval(async () => {
        n++;
        const s = await apiFetch<Status>("/api/seller/telegram").catch(() => null);
        if (s?.linked) { setSt(s); setWaiting(false); window.clearInterval(poll.current); toast.success("Telegram подключён"); }
        if (n > 60) { setWaiting(false); window.clearInterval(poll.current); }
      }, 3000);
    } catch (e) {
      w?.close();
      toast.error((e as Error).message || "Не удалось получить ссылку");
    }
  };

  const unlink = async () => {
    try {
      await apiFetch("/api/seller/telegram/unlink", { method: "POST" });
      load();
    } catch (e) { toast.error((e as Error).message); }
  };

  if (!st || !st.bot) return null;

  return (
    <section className="dash-card" aria-labelledby="tg-card-title">
      <div className="dash-card-pad">
        <h3 id="tg-card-title" className="dash-card-title-sm">Заявки в&nbsp;Telegram</h3>
        {st.linked ? (
          <>
            <p className="dash-card-sub">
              Подключено{st.username ? <> · @{st.username}</> : null}. Новая заявка приходит сразу, как покупатель её отправил.
            </p>
            <button type="button" className="dash-link-btn" onClick={unlink}>Отключить</button>
          </>
        ) : (
          <>
            <p className="dash-card-sub">
              Покупатель ждёт ответа обычно не дольше часа. Подключите Telegram — заявки будут приходить мгновенно, не только на почту.
            </p>
            <button type="button" className="dash-card-btn" onClick={connect} disabled={waiting}>
              {waiting ? "Ждём подтверждения в Telegram…" : "Подключить Telegram"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
