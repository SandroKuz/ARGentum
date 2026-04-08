import { Link } from "react-router-dom";
import { MetaTags } from "../../components/MetaTags";

export function PrivacyPage() {
  return (
    <div className="page legal-page">
      <MetaTags title="Политика конфиденциальности — ARdesign.by" description="Как ARdesign.by собирает, использует и защищает ваши персональные данные" />
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Политика конфиденциальности</h1>
        <div style={{ width: 40 }} />
      </header>

      <main className="legal-body">
        <p className="legal-date">Действует с 01.01.2026</p>
        <p className="legal-note">
          Настоящая политика разработана в соответствии с Законом Республики Беларусь
          от 7 мая 2021 г. №99-З «О защите персональных данных».
        </p>

        <section>
          <h2>1. Оператор персональных данных</h2>
          <p>
            ИП «ARdesign», г. Минск, Республика Беларусь.<br />
            Ответственное лицо: <strong>privacy@ardesign.by</strong>
          </p>
        </section>

        <section>
          <h2>2. Какие данные мы собираем</h2>
          <ul>
            <li><strong>При регистрации:</strong> email, пароль (в зашифрованном виде bcrypt-12).</li>
            <li><strong>Автоматически:</strong> IP-адрес, User-Agent, идентификатор сессии (cookie).</li>
            <li><strong>При использовании:</strong> история AR-просмотров (для учёта квоты).</li>
            <li><strong>Платёжные данные:</strong> не хранятся на наших серверах — обрабатываются
              BePaid / WebPay в соответствии с PCI DSS.</li>
          </ul>
        </section>

        <section>
          <h2>3. Цели и основания обработки</h2>
          <table className="legal-table">
            <thead>
              <tr><th>Данные</th><th>Цель</th><th>Основание</th></tr>
            </thead>
            <tbody>
              <tr><td>Email</td><td>Авторизация, уведомления</td><td>Договор (оферта)</td></tr>
              <tr><td>IP / сессии</td><td>Учёт квоты просмотров</td><td>Законный интерес</td></tr>
              <tr><td>История AR</td><td>Статистика, улучшение сервиса</td><td>Согласие</td></tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2>4. Место хранения данных</h2>
          <p>
            Персональные данные хранятся на серверах, расположенных на территории
            Республики Беларусь, в соответствии с требованиями ст. 7 Закона №99-З.
          </p>
          <p>Трансграничная передача персональных данных не осуществляется.</p>
        </section>

        <section>
          <h2>5. Сроки хранения</h2>
          <ul>
            <li>Данные аккаунта: до удаления аккаунта + 1 год.</li>
            <li>Логи сессий: 90 дней.</li>
            <li>Данные об оплате: 5 лет (требования налогового законодательства РБ).</li>
          </ul>
        </section>

        <section>
          <h2>6. Права субъекта персональных данных</h2>
          <p>В соответствии со ст. 10 Закона №99-З, вы имеете право:</p>
          <ul>
            <li>получить информацию о том, какие данные о вас обрабатываются;</li>
            <li>требовать исправления неточных данных;</li>
            <li>
              <strong>требовать удаления персональных данных</strong> — воспользуйтесь функцией
              «Удалить аккаунт» в <Link to="/settings">Настройках</Link>;
            </li>
            <li>отозвать согласие на обработку данных.</li>
          </ul>
          <p>
            Для реализации этих прав направьте запрос на&nbsp;
            <strong>privacy@ardesign.by</strong>. Ответ будет предоставлен
            в течение 5 рабочих дней (ст. 17 Закона №99-З).
          </p>
        </section>

        <section>
          <h2>7. Файлы cookie</h2>
          <ul>
            <li><strong>Технические</strong> (идентификатор сессии): обязательные, 90 дней.</li>
            <li><strong>Аналитические:</strong> только с вашего согласия (управляйте через баннер).</li>
          </ul>
        </section>

        <section>
          <h2>8. Изменения политики</h2>
          <p>
            О существенных изменениях настоящей политики мы уведомим вас
            по email за 14 дней до вступления изменений в силу.
          </p>
        </section>
      </main>
    </div>
  );
}
