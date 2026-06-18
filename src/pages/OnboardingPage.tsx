import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";

type Role = "buyer" | "seller";

/* Line/duotone icons — заменяют emoji-слоп. Inherit currentColor. */
const stroke = (s = 24) => ({
  width: s, height: s, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.6,
  strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
});
const IHome = () => (<svg {...stroke(28)}><path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></svg>);
const IStore = () => (<svg {...stroke(28)}><path d="M4 9h16l-1-5H5L4 9Z" /><path d="M4 9v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9" /><path d="M9 21v-6h6v6" /></svg>);
const ICamera = () => (<svg {...stroke(26)}><path d="M4 8h2.5l1.2-2h8.6l1.2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.4" /></svg>);
const ISpark = () => (<svg {...stroke(26)}><path d="M12 3c.4 3.6 1.4 4.6 5 5-3.6.4-4.6 1.4-5 5-.4-3.6-1.4-4.6-5-5 3.6-.4 4.6-1.4 5-5Z" /></svg>);
const ICube = () => (<svg {...stroke(26)}><path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" /></svg>);
const IScan = () => (<svg {...stroke(26)}><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" /></svg>);
const IDoor = () => (<svg {...stroke(28)}><rect x="5" y="2" width="14" height="20" rx="1.5" /><path d="M10 22V2" /><circle cx="14.5" cy="12" r="1" fill="currentColor" stroke="none" /></svg>);
const ISofa = () => (<svg {...stroke(28)}><path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3" /><path d="M2 13a2 2 0 0 1 2-2 2 2 0 0 1 2 2v3h12v-3a2 2 0 0 1 4 0v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z" /></svg>);

const STEPS = [
  { key: "role",   title: "Сначала примерь.\nПотом купи." },
  { key: "action", title: "Как вы хотите\nначать?" },
  { key: "ready",  title: "Всё готово!" },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<Role | null>(null);

  const next = () => {
    if (step < STEPS.length - 1) setStep(s => s + 1);
    else navigate(role === "seller" ? "/dashboard" : "/doors/entrance");
  };

  return (
    <div className="page onboard-page onboard-page--v2">
      <MetaTags title="Добро пожаловать — ARdesign" description="Примеряйте любой предмет интерьера в AR — без приложений" />

      <div className="onboard-dots">
        {STEPS.map((_, i) => (
          <div key={i} className={`onboard-dot ${i === step ? "active" : i < step ? "done" : ""}`} />
        ))}
      </div>

      <main className="onboard-body">
        {/* Step 0 — role */}
        {step === 0 && (
          <div className="onboard-step">
            <p className="onboard-eyebrow">ARdesign · WebAR</p>
            <h1 className="onboard-title">{STEPS[0].title}</h1>
            <p className="onboard-sub">
              Примеряйте двери, мебель, свет и любой предмет интерьера прямо в своей комнате — без приложений.
            </p>
            <div className="onboard-role-cards">
              <button className={`onboard-role-card ${role === "buyer" ? "selected" : ""}`} onClick={() => setRole("buyer")}>
                <span className="onboard-role-icon"><IHome /></span>
                <div className="onboard-role-body">
                  <p className="onboard-role-title">Я покупатель</p>
                  <p className="onboard-role-desc">Примеряю вещи для своей квартиры или дома</p>
                </div>
                {role === "buyer" && <span className="onboard-role-check" aria-hidden>✓</span>}
              </button>
              <button className={`onboard-role-card ${role === "seller" ? "selected" : ""}`} onClick={() => setRole("seller")}>
                <span className="onboard-role-icon"><IStore /></span>
                <div className="onboard-role-body">
                  <p className="onboard-role-title">Я магазин / мастер</p>
                  <p className="onboard-role-desc">Хочу показывать товары покупателям в AR</p>
                </div>
                {role === "seller" && <span className="onboard-role-check" aria-hidden>✓</span>}
              </button>
            </div>
          </div>
        )}

        {/* Step 1 — first action */}
        {step === 1 && (
          <div className="onboard-step">
            <h1 className="onboard-title">{STEPS[1].title}</h1>
            {role === "buyer" ? (
              <>
                <p className="onboard-sub">Выберите категорию и сразу примерьте в своей комнате.</p>
                <div className="onboard-action-cards">
                  {/* Раньше были inert div'ы — клики не работали (фидбек: «не нажимаются»). */}
                  <button type="button" className="onboard-action-card" onClick={() => navigate("/doors/entrance")}>
                    <span className="onboard-action-icon"><IDoor /></span>
                    <p className="onboard-action-title">Двери</p>
                    <p className="onboard-action-desc">Входные и межкомнатные</p>
                  </button>
                  <button type="button" className="onboard-action-card" onClick={() => navigate("/doors/furniture")}>
                    <span className="onboard-action-icon"><ISofa /></span>
                    <p className="onboard-action-title">Мебель и декор</p>
                    <p className="onboard-action-desc">Диваны, свет, кухни</p>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="onboard-sub">Загрузите фото товара — AI соберёт 3D-модель за пару минут, а покупатели примерят её в своей комнате.</p>
                <div className="onboard-pipeline">
                  {[
                    { Icon: ICamera, label: "Фото товара" },
                    { Icon: ISpark,  label: "AI собирает 3D" },
                    { Icon: ICube,   label: "3D-модель готова" },
                    { Icon: IScan,   label: "Покупатель примеряет" },
                  ].map(({ Icon, label }, i, arr) => (
                    <div key={i} className="onboard-pipe-step">
                      <span className="onboard-pipe-icon"><Icon /></span>
                      <span className="onboard-pipe-label">{label}</span>
                      {i < arr.length - 1 && <span className="onboard-pipe-line" aria-hidden />}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Step 2 — ready */}
        {step === 2 && (
          <div className="onboard-step onboard-step-center">
            <div className="onboard-done-icon">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h1 className="onboard-title">{STEPS[2].title}</h1>
            <p className="onboard-sub">
              {role === "seller"
                ? "Откройте кабинет — добавьте первый товар и следите за просмотрами и заявками."
                : "Откройте каталог и нажмите «Примерить» на любом товаре — он появится в вашей комнате."}
            </p>
            <div className="onboard-checklist">
              {(role === "seller"
                ? ["Загрузите фото товара", "AI соберёт 3D за пару минут", "Покупатели примеряют и оставляют заявки"]
                : ["Откройте каталог", "Нажмите «Примерить»", "Наведите камеру на пол или стену"]
              ).map((item, i) => (
                <div key={i} className="onboard-check-row">
                  <div className="onboard-check-num">{i + 1}</div>
                  <p className="onboard-check-text">{item}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <footer className="onboard-footer">
        <button className="onboard-next-btn" onClick={next} disabled={step === 0 && role === null}>
          {step === STEPS.length - 1
            ? (role === "seller" ? "Открыть кабинет" : "Открыть каталог")
            : "Продолжить"}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </button>
        {step < STEPS.length - 1 && (
          <button className="onboard-skip-btn" onClick={() => navigate("/")}>Пропустить</button>
        )}
      </footer>
    </div>
  );
}
