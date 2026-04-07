import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";

type Role = "buyer" | "seller";

const STEPS = [
  { key: "role",    title: "Добро пожаловать\nв ARdesign.by" },
  { key: "action",  title: "Как вы хотите\nначать?" },
  { key: "ready",   title: "Всё готово!" },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<Role | null>(null);

  const next = () => {
    if (step < STEPS.length - 1) setStep(s => s + 1);
    else {
      // Done → go to catalog or dashboard
      if (role === "seller") navigate("/dashboard");
      else navigate("/doors/entrance");
    }
  };

  return (
    <div className="page onboard-page">
      <MetaTags title="Добро пожаловать — ARdesign.by" description="Начните использовать AR-визуализацию дверей уже сегодня" />
      {/* Progress dots */}
      <div className="onboard-dots">
        {STEPS.map((_, i) => (
          <div key={i} className={`onboard-dot ${i === step ? "active" : i < step ? "done" : ""}`} />
        ))}
      </div>

      <main className="onboard-body">
        {/* Step 0: Role */}
        {step === 0 && (
          <div className="onboard-step">
            <div className="onboard-hero-icon">◎</div>
            <h1 className="onboard-title">{STEPS[0].title}</h1>
            <p className="onboard-sub">Примеряйте двери в своём интерьере прямо из браузера — без приложений</p>
            <div className="onboard-role-cards">
              <button
                className={`onboard-role-card ${role === "buyer" ? "selected" : ""}`}
                onClick={() => setRole("buyer")}
              >
                <span className="onboard-role-icon">🏠</span>
                <p className="onboard-role-title">Покупатель</p>
                <p className="onboard-role-desc">Примеряю двери для своей квартиры или дома</p>
              </button>
              <button
                className={`onboard-role-card ${role === "seller" ? "selected" : ""}`}
                onClick={() => setRole("seller")}
              >
                <span className="onboard-role-icon">🏪</span>
                <p className="onboard-role-title">Продавец</p>
                <p className="onboard-role-desc">Хочу показать свои двери покупателям в AR</p>
              </button>
            </div>
          </div>
        )}

        {/* Step 1: First action */}
        {step === 1 && (
          <div className="onboard-step">
            <h1 className="onboard-title">{STEPS[1].title}</h1>
            {role === "buyer" ? (
              <>
                <p className="onboard-sub">Выберите категорию дверей и сразу примерьте в своей комнате</p>
                <div className="onboard-action-cards">
                  <div className="onboard-action-card">
                    <span className="onboard-action-icon">🚪</span>
                    <p className="onboard-action-title">Входные двери</p>
                    <p className="onboard-action-desc">Стальные, с отделкой, утеплённые</p>
                  </div>
                  <div className="onboard-action-card">
                    <span className="onboard-action-icon">🪟</span>
                    <p className="onboard-action-title">Межкомнатные</p>
                    <p className="onboard-action-desc">Массив, шпон, эмаль, экошпон</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className="onboard-sub">Загрузите фото двери — AI создаст 3D модель за 2 минуты</p>
                <div className="onboard-pipeline">
                  {["📸 Фото", "✦ AI (Meshy)", "◻ 3D модель", "◎ AR View"].map((s, i, arr) => (
                    <div key={i} className="onboard-pipeline-row">
                      <div className="onboard-pipeline-chip">{s}</div>
                      {i < arr.length - 1 && <div className="onboard-pipeline-arrow">↓</div>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Step 2: Ready */}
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
                ? "Перейдите в дашборд чтобы добавить первый продукт и отслеживать аналитику"
                : "Открывайте каталог и нажмите AR на любой двери — она появится в вашей комнате"}
            </p>
            <div className="onboard-checklist">
              {(role === "seller"
                ? ["Загрузите фото двери", "AI создаёт 3D за 2 мин", "Клиенты примеряют в AR"]
                : ["Откройте каталог", "Нажмите AR на двери", "Наведите камеру на пол"]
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
        <button
          className="onboard-next-btn"
          onClick={next}
          disabled={step === 0 && role === null}
        >
          {step === STEPS.length - 1
            ? (role === "seller" ? "Открыть дашборд" : "Открыть каталог")
            : "Продолжить"}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </button>
        {step < STEPS.length - 1 && (
          <button className="onboard-skip-btn" onClick={() => navigate("/")}>
            Пропустить
          </button>
        )}
      </footer>
    </div>
  );
}
