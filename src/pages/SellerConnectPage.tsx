/**
 * /podkljuchenie — инструкция для продавца «как встроить AR-кнопку на свой сайт».
 *
 * Показывает:
 *  - готовый сниппет в ОДНУ строку (copy-to-clipboard),
 *  - живую рабочую кнопку-демо (тот же public/embed.js, что получит продавец),
 *  - пошаговую инструкцию + варианты (привязка к продавцу, свой стиль),
 *  - переход к заявке (/business) и к договорам.
 *
 * Стиль переиспользует biz-* shell из BusinessPage + локальные sc-* классы.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";
import { getProducts } from "../lib/api";
import { ALL_CATEGORIES } from "../lib/categories";
import { toast } from "../hooks/useToast";

const ORIGIN = "https://ardesign.by";

export function SellerConnectPage() {
  // Берём реальный товар из каталога — чтобы и сниппет, и демо-кнопка вели на
  // настоящую страницу примерки (демо всегда живое).
  const [demoId, setDemoId] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      for (const c of ALL_CATEGORIES) {
        try {
          const list = await getProducts(c.slug);
          if (alive && list.length > 0) { setDemoId(list[0].id); return; }
        } catch { /* следующая категория */ }
      }
    })();
    return () => { alive = false; };
  }, []);

  // Подгружаем настоящий embed.js и даём ему оживить демо-контейнер.
  useEffect(() => {
    if (demoId == null) return;
    const w = window as unknown as { ARdesign?: { refresh: () => void } };
    if (w.ARdesign) { w.ARdesign.refresh(); return; }
    const s = document.createElement("script");
    s.src = `${ORIGIN}/embed.js`;
    s.async = true;
    document.body.appendChild(s);
    return () => { s.remove(); };
  }, [demoId]);

  const idForSnippet = demoId ?? 123;

  const snippetBasic = useMemo(
    () => `<script src="${ORIGIN}/embed.js" data-ardesign-product="${idForSnippet}"></script>`,
    [idForSnippet],
  );
  const snippetSeller = useMemo(
    () => `<script src="${ORIGIN}/embed.js"\n        data-ardesign-product="${idForSnippet}"\n        data-ardesign-seller="ВАШ-КОД"></script>`,
    [idForSnippet],
  );

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} скопирован`, "✓");
    } catch {
      toast.info("Не удалось скопировать — выделите вручную");
    }
  };

  return (
    <div className="biz-page sc-page">
      <MetaTags
        title="Как подключить AR-кнопку на свой сайт — ARdesign"
        description="Встройте кнопку «Примерить в AR» на сайт магазина одной строкой кода. Покупатель примеряет товар у себя дома прямо из вашей карточки товара."
        url="https://ardesign.by/podkljuchenie"
      />

      <Link to="/" className="biz-back" aria-label="На главную">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        ARdesign
      </Link>

      <main className="biz-shell sc-shell">
        <header className="sc-head">
          <span className="biz-eyebrow">Для продавцов</span>
          <h1 className="biz-h1">
            AR-кнопка на вашем сайте <span className="biz-h1-accent">за 1 строку</span>
          </h1>
          <p className="biz-lede">
            Вставьте одну строку в карточку товара — рядом появится кнопка
            «Примерить в AR». Покупатель жмёт и видит ваш товар у себя дома
            (на телефоне — в реальном размере, на компьютере — QR-код для перехода
            на смартфон). Без приложений, без вашей разработки.
          </p>
        </header>

        {/* ── Шаг 1: сниппет ─────────────────────────────────────── */}
        <section className="sc-card">
          <div className="sc-step-row">
            <span className="sc-step-num">1</span>
            <h2 className="sc-card-title">Скопируйте код</h2>
          </div>
          <p className="sc-card-sub">
            Вставьте в HTML карточки товара — там, где должна быть кнопка.
            Замените <code>data-ardesign-product</code> на номер вашего товара
            (его выдаём при подключении; в примере — реальный товар каталога).
          </p>

          <div className="sc-code">
            <pre className="sc-code-pre"><code>{snippetBasic}</code></pre>
            <button className="sc-copy" onClick={() => copy(snippetBasic, "Код")}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              Копировать
            </button>
          </div>
        </section>

        {/* ── Шаг 2: живое демо ──────────────────────────────────── */}
        <section className="sc-card">
          <div className="sc-step-row">
            <span className="sc-step-num">2</span>
            <h2 className="sc-card-title">Так это выглядит у клиента</h2>
          </div>
          <p className="sc-card-sub">
            Это настоящая кнопка из кода выше — нажмите, откроется реальная
            страница примерки.
          </p>
          <div className="sc-demo">
            {demoId != null
              ? <div data-ardesign-product={demoId} data-ardesign-label="Примерить в AR" />
              : <div className="sc-demo-skel" aria-hidden />}
          </div>
        </section>

        {/* ── Шаг 3: варианты ────────────────────────────────────── */}
        <section className="sc-card">
          <div className="sc-step-row">
            <span className="sc-step-num">3</span>
            <h2 className="sc-card-title">Тонкая настройка (по желанию)</h2>
          </div>

          <div className="sc-opt">
            <h3 className="sc-opt-title">Привязать продажи к вам</h3>
            <p className="sc-card-sub">
              Добавьте <code>data-ardesign-seller</code> со своим кодом — все
              переходы и заявки засчитываются на ваш аккаунт в аналитике.
            </p>
            <div className="sc-code sc-code--sm">
              <pre className="sc-code-pre"><code>{snippetSeller}</code></pre>
              <button className="sc-copy" onClick={() => copy(snippetSeller, "Код")}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                Копировать
              </button>
            </div>
          </div>

          <div className="sc-opt">
            <h3 className="sc-opt-title">Свой текст и цвет</h3>
            <p className="sc-card-sub">
              <code>data-ardesign-label="Примерить дверь у себя"</code> —
              надпись на кнопке.<br />
              <code>data-ardesign-theme="coral | light | dark"</code> —
              цвет под дизайн вашего сайта.
            </p>
          </div>

          <div className="sc-opt">
            <h3 className="sc-opt-title">Своя кнопка (своя вёрстка)</h3>
            <p className="sc-card-sub">
              Уже есть красивая кнопка? Повесьте на любой элемент атрибут
              <code> data-ardesign-product="ID"</code> и подключите скрипт один
              раз внизу страницы — мы добавим только клик, не трогая вид.
            </p>
          </div>
        </section>

        {/* ── Как это работает / FAQ ─────────────────────────────── */}
        <section className="sc-card sc-faq">
          <h2 className="sc-card-title">Частые вопросы</h2>
          <dl className="sc-faq-list">
            <div className="sc-faq-item">
              <dt>Куда попадает клиент после клика?</dt>
              <dd>На страницу примерки ardesign.by с вашим товаром. На телефоне
                запускается AR «у себя дома», на компьютере — QR для перехода
                на смартфон. Покупку клиент совершает у вас — мы витрина-примерочная.</dd>
            </div>
            <div className="sc-faq-item">
              <dt>Это безопасно для моего сайта?</dt>
              <dd>Да. Скрипт только рисует кнопку и открывает ссылку в новой
                вкладке. Он не читает данные посетителей и ничего не загружает
                с вашего сайта.</dd>
            </div>
            <div className="sc-faq-item">
              <dt>Откуда взять номер товара и код продавца?</dt>
              <dd>Мы публикуем ваши товары в каталоге и присылаем их номера
                и ваш персональный код продавца при подключении.</dd>
            </div>
            <div className="sc-faq-item">
              <dt>А если у меня нет 3D-моделей?</dt>
              <dd>Пришлите 6–12 фото товара — соберём WebAR-модель за сутки
                и опубликуем в каталоге.</dd>
            </div>
          </dl>
        </section>

        {/* ── CTA ────────────────────────────────────────────────── */}
        <section className="sc-cta">
          <h2 className="sc-cta-title">Готовы подключиться?</h2>
          <p className="sc-cta-sub">Оставьте заявку — пришлём договор, номера товаров и ваш код продавца.</p>
          <div className="sc-cta-row">
            <Link to="/business" className="biz-btn biz-btn-primary">
              Оставить заявку
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </Link>
            <a href="https://t.me/Design_AR_bot" target="_blank" rel="noopener noreferrer" className="biz-btn biz-btn-ghost">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M9.78 18.65 10 14.83l7.04-6.39c.31-.28-.07-.42-.48-.17L7.74 13.9 3.64 12.6c-.88-.27-.89-.88.2-1.32l16.06-6.18c.73-.34 1.43.17 1.15 1.29l-2.74 12.92c-.19.91-.74 1.13-1.5.7L12.6 17.05l-1.99 1.93c-.23.23-.42.42-.83.42z" />
              </svg>
              Спросить бота
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
