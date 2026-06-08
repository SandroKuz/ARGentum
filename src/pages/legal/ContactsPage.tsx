import { Link } from "react-router-dom";
import { MetaTags } from "../../components/MetaTags";

/**
 * Страница «Контакты» — обязательная для интернет-магазина в РБ.
 *
 * Указ Президента РБ от 19.01.2023 № 31 «О ведении электронной торговли»
 * и п. 14 Правил продажи отдельных видов товаров (Постановление Совмина
 * № 1820) требуют публичного размещения:
 *   · полного наименования продавца;
 *   · УНП;
 *   · юридического и фактического адресов;
 *   · режима работы;
 *   · контактных телефонов и email.
 *
 * Телефон/режим работы заполняются администратором при наличии физического
 * офиса. До оформления — указано «по email/Telegram».
 */
export function ContactsPage() {
  return (
    <div className="page legal-page">
      <MetaTags
        title="Контакты — ARdesign"
        description="Контактная информация ООО «АйСоур» (бренд ARdesign): юридический адрес, УНП, email, поддержка"
      />
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Контакты</h1>
        <div style={{ width: 40 }} />
      </header>

      <main className="legal-body">
        <p className="legal-date">Информация для пользователей и государственных органов</p>

        <section>
          <h2>1. Реквизиты владельца сервиса</h2>
          <table className="legal-table">
            <tbody>
              <tr><th>Полное наименование</th><td>Общество с ограниченной ответственностью «АйСоур»</td></tr>
              <tr><th>Краткое наименование</th><td>ООО «АйСоур»</td></tr>
              <tr><th>Бренд</th><td>ARdesign</td></tr>
              <tr><th>УНП</th><td>291943813</td></tr>
              <tr><th>Дата регистрации</th><td>7 мая 2026 г.</td></tr>
              <tr><th>Регистрирующий орган</th><td>Администрация Ленинского района г. Бреста</td></tr>
              <tr><th>Юридический адрес</th><td>Республика Беларусь, г. Брест</td></tr>
              <tr><th>Сайт</th><td><a href="https://ardesign.by">ardesign.by</a></td></tr>
            </tbody>
          </table>
          <p className="legal-note">
            Полные банковские реквизиты для безналичных расчётов (расчётный счёт,
            наименование банка, BIC) предоставляются по запросу на{" "}
            <a href="mailto:pay@ardesign.by">pay@ardesign.by</a> либо отображаются
            в личном кабинете продавца после верификации.
          </p>
        </section>

        <section>
          <h2>2. Связь с командой</h2>
          <table className="legal-table">
            <tbody>
              <tr><th>Поддержка пользователей</th><td><a href="mailto:support@ardesign.by">support@ardesign.by</a></td></tr>
              <tr><th>Оплата и возвраты</th><td><a href="mailto:pay@ardesign.by">pay@ardesign.by</a></td></tr>
              <tr><th>Защита персональных данных</th><td><a href="mailto:privacy@ardesign.by">privacy@ardesign.by</a></td></tr>
              <tr><th>Подключение продавцов / администрация</th><td><a href="mailto:admin@ardesign.by">admin@ardesign.by</a></td></tr>
            </tbody>
          </table>
          <p>
            Срок ответа на обращения — до <strong>5 рабочих дней</strong>{" "}
            (для запросов по персональным данным — в сроки, установленные
            Законом РБ № 99-З; подробности — в{" "}
            <Link to="/legal/privacy">Политике обработки персональных данных</Link>).
          </p>
        </section>

        <section>
          <h2>3. Режим работы службы поддержки</h2>
          <p>
            Электронная поддержка работает в режиме <strong>пн–пт 09:00–18:00</strong>{" "}
            (часовой пояс Минск, UTC+3), кроме государственных праздников
            Республики Беларусь.
          </p>
          <p>
            Все сообщения, поступившие в нерабочее время, обрабатываются в
            следующий рабочий день.
          </p>
        </section>

        <section>
          <h2>4. Юридические документы</h2>
          <ul>
            <li><Link to="/legal/oferta">Публичная оферта</Link></li>
            <li><Link to="/legal/privacy">Политика обработки персональных данных</Link></li>
            <li><Link to="/legal/cookies">Политика использования cookie</Link></li>
            <li><Link to="/legal/refund">Политика возврата средств</Link></li>
            <li><Link to="/legal/seller-agreement">Соглашение с продавцом</Link></li>
          </ul>
        </section>

        <section>
          <h2>5. Куда обратиться при спорах</h2>
          <p>
            При невозможности решить вопрос в досудебном порядке потребитель
            вправе обратиться:
          </p>
          <ul>
            <li>в <strong>Министерство антимонопольного регулирования и торговли Республики Беларусь</strong> (МАРТ) — <a href="https://www.mart.gov.by" target="_blank" rel="noopener noreferrer">mart.gov.by</a>;</li>
            <li>в общественные организации защиты прав потребителей;</li>
            <li>в <strong>Национальный центр защиты персональных данных Республики Беларусь</strong> — <a href="https://cppd.gov.by" target="_blank" rel="noopener noreferrer">cppd.gov.by</a> (по вопросам обработки персональных данных);</li>
            <li>в суд по месту нахождения Исполнителя (г. Брест) либо по месту жительства потребителя (по выбору потребителя согласно ч. 7 ст. 47 Закона РБ № 90-З).</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
