import { Link } from "react-router-dom";
import { MetaTags } from "../../components/MetaTags";

/**
 * Политика использования cookie — отдельная страница.
 *
 * Закон РБ № 99-З требует прозрачности обработки идентификаторов сессии и
 * cookie. Также по практике Национального центра защиты ПД РБ оператор
 * обязан вести отдельный перечень используемых cookie с указанием срока
 * хранения, цели и поставщика.
 *
 * Управление согласием — через cookie-баннер (CookieBanner.tsx), который
 * пишет согласия в localStorage и блокирует Яндекс.Метрику до явного opt-in.
 */
export function CookiesPage() {
  return (
    <div className="page legal-page">
      <MetaTags
        title="Политика использования cookie — ARdesign"
        description="Какие файлы cookie использует ARdesign, для каких целей и как ими управлять"
      />
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Политика использования cookie</h1>
        <div style={{ width: 40 }} />
      </header>

      <main className="legal-body">
        <p className="legal-date">Редакция от 01.06.2026 · ООО «АйСоур», УНП 291943813, г. Брест</p>
        <p className="legal-note">
          Настоящая Политика разъясняет, какие файлы cookie и аналогичные
          технологии (localStorage, sessionStorage, идентификаторы устройства)
          использует сервис ardesign.by и каким образом пользователь может
          ими управлять. Дополняет{" "}
          <Link to="/legal/privacy">Политику обработки персональных данных</Link>.
        </p>

        <section>
          <h2>1. Что такое cookie</h2>
          <p>
            Cookie — небольшие текстовые файлы, которые сайт сохраняет в браузере
            пользователя. Они позволяют сайту «помнить» сессию пользователя,
            настройки и согласия, а также собирать обезличенную аналитику посещений.
          </p>
        </section>

        <section>
          <h2>2. Категории используемых cookie</h2>

          <h3>2.1. Строго необходимые (обязательные)</h3>
          <p>
            Обеспечивают базовую работу сайта. Без них вход в аккаунт, сохранение
            корзины/комнат и оплата невозможны. Не требуют согласия пользователя
            (правовое основание — исполнение договора и законный интерес,
            ст. 6 п. 2, 7 Закона № 99-З).
          </p>
          <table className="legal-table">
            <thead><tr><th>Название</th><th>Назначение</th><th>Срок</th><th>Сторона</th></tr></thead>
            <tbody>
              <tr><td><code>sid</code></td><td>HttpOnly cookie сессии</td><td>30 дней</td><td>ardesign.by</td></tr>
              <tr><td><code>ardesign_cookie_consent</code></td><td>Хранение согласий cookie</td><td>365 дней</td><td>ardesign.by (localStorage)</td></tr>
              <tr><td><code>dsar_demo_used</code></td><td>Счётчик бесплатных AR-примерок</td><td>До очистки браузера</td><td>ardesign.by (localStorage)</td></tr>
              <tr><td><code>ard_tried_cats_v1</code></td><td>Прогресс «примерено категорий»</td><td>До очистки браузера</td><td>ardesign.by (localStorage)</td></tr>
              <tr><td><code>ard_saved_rooms_v1</code></td><td>Сохранённые комнаты пользователя</td><td>До удаления пользователем</td><td>ardesign.by (localStorage)</td></tr>
            </tbody>
          </table>

          <h3>2.2. Аналитические (требуют согласия)</h3>
          <p>
            Помогают понять, какие страницы наиболее популярны, и улучшить сервис.
            Активируются <strong>только после явного согласия</strong> в
            cookie-баннере (правовое основание — согласие субъекта,
            ст. 6 п. 1 Закона № 99-З).
          </p>
          <table className="legal-table">
            <thead><tr><th>Название</th><th>Назначение</th><th>Срок</th><th>Сторона</th></tr></thead>
            <tbody>
              <tr><td><code>_ym_*</code></td><td>Яндекс.Метрика — обезличенная аналитика посещений</td><td>До 1 года</td><td>Yandex (ЕС/РФ)</td></tr>
            </tbody>
          </table>

          <h3>2.3. Маркетинговые</h3>
          <p>
            <strong>Не используются.</strong> Платформа не подключает рекламные
            пиксели и трекеры третьих сторон.
          </p>
        </section>

        <section>
          <h2>3. Управление согласием</h2>
          <p>
            При первом посещении сайта показывается cookie-баннер с тремя
            опциями: «Только необходимые», «Принять всё», «Настроить». До
            принятия пользователем решения аналитические cookie не загружаются.
          </p>
          <p>
            Изменить или отозвать согласие можно в любой момент:
          </p>
          <ul>
            <li>через меню <Link to="/settings">«Настройки → Конфиденциальность»</Link>;</li>
            <li>очисткой локального хранилища браузера на ardesign.by;</li>
            <li>письмом на <a href="mailto:privacy@ardesign.by">privacy@ardesign.by</a>.</li>
          </ul>
          <p>
            Большинство современных браузеров позволяют пользователю
            полностью отключить cookie в настройках. Это может ограничить
            работу сайта.
          </p>
        </section>

        <section>
          <h2>4. Трансграничные передачи</h2>
          <p>
            Аналитика Яндекс.Метрики обрабатывается на инфраструктуре Yandex
            (ЕС/РФ). При активации этой категории cookie данные передаются
            за пределы Республики Беларусь — согласие на эту передачу
            считается данным в момент выбора опции «Принять всё» или активации
            аналитики в настройках.
          </p>
        </section>

        <section>
          <h2>5. Изменения Политики</h2>
          <p>
            О существенных изменениях настоящей Политики мы уведомим пользователей
            в личном кабинете и/или по email/Telegram не позднее, чем за 14
            календарных дней до их вступления в силу.
          </p>
        </section>

        <section>
          <h2>6. Связаться с нами</h2>
          <p>
            По всем вопросам обработки cookie и персональных данных:{" "}
            <a href="mailto:privacy@ardesign.by">privacy@ardesign.by</a>.<br />
            Полные реквизиты — <Link to="/legal/contacts">страница «Контакты»</Link>.
          </p>
        </section>
      </main>
    </div>
  );
}
