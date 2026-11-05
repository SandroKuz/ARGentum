/**
 * Единый шаблон для 4 отраслевых микро-лендингов.
 * Маршруты подключает App.tsx (здесь не регистрируем).
 *
 * Ожидаемые значения prop `industry`:
 *   "mebel"        → /dlya-mebeli
 *   "dveri"        → /dlya-dverej
 *   "kuhni"        → /dlya-kuhni
 *   "osveshchenie" → /dlya-osveshcheniya
 */
import { Link } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";

export type IndustrySlug = "mebel" | "dveri" | "kuhni" | "osveshchenie";

interface IndustryData {
  title: string;
  metaTitle: string;
  metaDesc: string;
  eyebrow: string;
  h1: string;
  pain: string;
  bullets: Array<{ pain: string; solution: string }>;
  visualLine: string;
}

const INDUSTRIES: Record<IndustrySlug, IndustryData> = {
  mebel: {
    title: "Мебель",
    metaTitle: "AR для мебельных магазинов — ARdesign",
    metaDesc:
      "Покупатель видит диван в своей комнате до покупки. Меньше возвратов, выше уверенность. Платформа ARdesign для мебельных производителей и ритейлеров.",
    eyebrow: "Для мебельных магазинов",
    h1: "Покупатель видит диван в своей комнате — и покупает без сомнений",
    pain:
      "Главная боль: покупатель не понимает, как диван встанет и подойдёт ли ткань. Он откладывает решение, возвращает товар или уходит к конкуренту.",
    bullets: [
      {
        pain: "Покупатель не понимает масштаб",
        solution:
          "AR-примерка ставит мебель в реальную комнату с точными габаритами — вопрос «влезет ли» снимается до оплаты.",
      },
      {
        pain: "Сомнение по ткани и цвету",
        solution:
          "3D-модель передаёт текстуру и оттенок — покупатель видит ткань при своём освещении, а не на студийном фото.",
      },
      {
        pain: "Высокий процент возвратов",
        solution:
          "Покупатель, примеривший товар AR, возвращает его в среднем на 30% реже — он уже знает, как это выглядит у него дома.",
      },
    ],
    visualLine:
      "Так это выглядит у клиента: открыл ссылку — направил камеру на угол комнаты — диван встал на место.",
  },
  dveri: {
    title: "Двери",
    metaTitle: "AR для дверных магазинов — ARdesign",
    metaDesc:
      "Клиент примеряет дверь к своему проёму прямо в браузере. Правильный размер и цвет — с первого раза. Платформа ARdesign для производителей и ритейлеров дверей.",
    eyebrow: "Для дверных магазинов",
    h1: "Клиент выбирает дверь с уверенностью — ещё до визита в салон",
    pain:
      "Главная боль: клиент не уверен в размере и цвете двери. Он боится ошибиться и тянет с решением — или возвращает после монтажа.",
    bullets: [
      {
        pain: "Клиент не уверен в размере",
        solution:
          "AR накладывает полотно на реальный проём в масштабе 1:1 — клиент сразу видит, подходит ли ширина и высота.",
      },
      {
        pain: "Цвет на сайте не совпадает с реальным",
        solution:
          "3D-модель отображает шпон или ламинат при текущем освещении комнаты — не студийный свет, а реальный.",
      },
      {
        pain: "Долгое согласование с монтажниками",
        solution:
          "Клиент присылает AR-скрин менеджеру — решение принимается за один звонок вместо двух выездов.",
      },
    ],
    visualLine:
      "Так это выглядит у клиента: открыл ссылку — навёл камеру на проём — дверь встала как настоящая.",
  },
  kuhni: {
    title: "Кухни",
    metaTitle: "AR для кухонных студий — ARdesign",
    metaDesc:
      "Покупатель видит кухню в своей планировке до подписания договора. Меньше отказов на финальной стадии. Платформа ARdesign для кухонных студий.",
    eyebrow: "Для кухонных студий",
    h1: "Клиент утверждает кухню уверенно — видя её у себя на кухне",
    pain:
      "Главная боль: кухню на заказ страшно утверждать вслепую. Клиент сомневается до последнего, затягивает подписание договора или отказывается после замера.",
    bullets: [
      {
        pain: "Клиент не может представить итог",
        solution:
          "AR показывает гарнитур в реальной планировке клиента — он видит фасады, столешницу и технику на месте ещё до старта производства.",
      },
      {
        pain: "Долгий цикл согласования",
        solution:
          "Клиент делает AR-скрин и сразу присылает в семейный чат — решение принимается быстрее, меньше итераций.",
      },
      {
        pain: "Отказ после замера = потеря денег",
        solution:
          "Покупатель, примеривший кухню AR, реже отказывается после замера: его главные сомнения сняты визуально.",
      },
    ],
    visualLine:
      "Так это выглядит у клиента: открыл ссылку — навёл камеру на угол кухни — гарнитур встал в пространство.",
  },
  osveshchenie: {
    title: "Освещение",
    metaTitle: "AR для магазинов освещения — ARdesign",
    metaDesc:
      "Покупатель видит светильник в своём интерьере до покупки. Меньше возвратов по несоответствию стилю. Платформа ARdesign для магазинов освещения.",
    eyebrow: "Для магазинов освещения",
    h1: "Покупатель видит светильник в своём интерьере — и перестаёт сомневаться",
    pain:
      "Главная боль: не понятно, как светильник смотрится в интерьере. Масштаб, стиль и материал оцениваются по фото — и часто не совпадают с ожиданием.",
    bullets: [
      {
        pain: "Непонятный масштаб в каталоге",
        solution:
          "AR-примерка ставит люстру или бра под реальный потолок клиента — он видит, будет ли светильник смотреться громоздко или в пропорции.",
      },
      {
        pain: "Стиль не сочетается с интерьером",
        solution:
          "Покупатель сравнивает несколько моделей AR в своей комнате — без поездки в шоурум.",
      },
      {
        pain: "Возвраты из-за несоответствия ожиданиям",
        solution:
          "Клиент, выбравший светильник через AR, получает именно то, что ожидал — возвраты «не то, что я представлял» уходят.",
      },
    ],
    visualLine:
      "Так это выглядит у клиента: открыл ссылку — навёл камеру на потолок — светильник повис на месте.",
  },
};

interface Props {
  industry: IndustrySlug;
}

export function IndustryLandingPage({ industry }: Props) {
  const data = INDUSTRIES[industry];

  if (!data) return null;

  return (
    <div className="biz-page ind-page">
      <MetaTags
        title={data.metaTitle}
        description={data.metaDesc}
        url={`https://ardesign.by/dlya-${industry}`}
      />

      <Link to="/" className="biz-back" aria-label="На главную">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        ARdesign
      </Link>

      <main className="biz-shell ind-shell">
        <div className="ind-hero">
          <span className="biz-eyebrow">{data.eyebrow}</span>
          <h1 className="biz-h1 ind-h1">
            {data.h1}
          </h1>
          <p className="biz-lede ind-lede">{data.pain}</p>
        </div>

        <div className="ind-bullets-grid">
          {data.bullets.map((b, i) => (
            <div className="ind-bullet-card" key={i}>
              <div className="ind-bullet-pain">
                <span className="ind-bullet-icon" aria-hidden="true">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12h14" />
                  </svg>
                </span>
                <span>{b.pain}</span>
              </div>
              <div className="ind-bullet-arrow" aria-hidden="true">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
              </div>
              <div className="ind-bullet-solution">
                <span className="ind-bullet-check" aria-hidden="true">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <span>{b.solution}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="ind-visual-line">
          <span className="ind-visual-icon" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </span>
          <p>{data.visualLine}</p>
        </div>

        <div className="ind-cta-row">
          <Link to="/business" className="ind-cta-btn biz-btn biz-btn-primary">
            Запросить демо
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </Link>
          <p className="ind-cta-sub">
            Расскажем об условиях и покажем живое демо на вашем товаре
          </p>
        </div>
      </main>
    </div>
  );
}
