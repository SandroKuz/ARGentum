/**
 * ArOnboarding — first-time AR tutorial overlay.
 * Shows once per device (localStorage flag), appears when AR launches.
 * 3 animated steps: scan → find surface → place.
 */
import { useState, useEffect } from "react";
import { getStorageString, setStorageString } from "../lib/storage";

const KEY = "dsar_ar_onboarded";

const STEPS = [
  {
    icon: (
      <svg width="52" height="52" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="26" cy="26" r="25" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <rect x="19" y="8" width="14" height="24" rx="3.5" stroke="white" strokeWidth="2.2" fill="none" />
        <circle cx="26" cy="29" r="1.8" fill="white" fillOpacity=".7" />
        <path d="M22 36l4 4 4-4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".6" />
        <path d="M26 40v4" stroke="white" strokeWidth="2" strokeLinecap="round" opacity=".4" />
      </svg>
    ),
    title: "Направьте телефон",
    desc: "Медленно наводите камеру на стену или пол — система найдёт поверхность автоматически",
  },
  {
    icon: (
      <svg width="52" height="52" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="26" cy="26" r="25" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <circle cx="26" cy="26" r="13" stroke="white" strokeWidth="2" strokeDasharray="4 4" />
        <circle cx="26" cy="26" r="6" stroke="white" strokeWidth="2" />
        <circle cx="26" cy="26" r="2.5" fill="white" />
      </svg>
    ),
    title: "Появится метка",
    desc: "Когда поверхность найдена — появится метка позиционирования. Перемещайте телефон для точной установки",
  },
  {
    icon: (
      <svg width="52" height="52" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="26" cy="26" r="25" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
        <rect x="16" y="10" width="20" height="30" rx="2" stroke="white" strokeWidth="2.2" fill="none" />
        <path d="M16 16h20" stroke="white" strokeWidth="1.5" opacity=".5" />
        <path d="M16 38h20" stroke="white" strokeWidth="1.5" opacity=".5" />
        <circle cx="26" cy="42" r="3" fill="white" fillOpacity=".8" />
        <path d="M22 42h8" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity=".3" />
      </svg>
    ),
    title: "Нажмите — готово!",
    desc: "Коснитесь метки, чтобы установить дверь. Можно вращать и перемещать пальцами",
  },
];

interface Props {
  visible: boolean;           // true when arStatus === "scanning"
  onDismiss: () => void;
}

export function ArOnboarding({ visible, onDismiss }: Props) {
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState(false);

  // Already onboarded?
  const alreadyDone = getStorageString(KEY) === "1";

  useEffect(() => {
    if (visible && !alreadyDone && !shown) {
      setShown(true);
      setStep(0);
    }
  }, [visible, alreadyDone, shown]);

  if (!shown || alreadyDone || !visible) return null;

  const isLast = step === STEPS.length - 1;

  const advance = () => {
    if (isLast) {
      setStorageString(KEY, "1");
      setShown(false);
      onDismiss();
    } else {
      setStep(s => s + 1);
    }
  };

  const skip = () => {
    setStorageString(KEY, "1");
    setShown(false);
    onDismiss();
  };

  const s = STEPS[step];

  return (
    <div className="ar-onboard-backdrop" onClick={advance}>
      <div className="ar-onboard-card" onClick={e => e.stopPropagation()}>
        {/* Skip */}
        <button className="ar-onboard-skip" onClick={skip} aria-label="Пропустить">
          Пропустить
        </button>

        {/* Icon */}
        <div className="ar-onboard-icon">{s.icon}</div>

        {/* Step dots */}
        <div className="ar-onboard-dots">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`ar-onboard-dot ${i === step ? "active" : ""}`}
            />
          ))}
        </div>

        {/* Text */}
        <h3 className="ar-onboard-title">{s.title}</h3>
        <p className="ar-onboard-desc">{s.desc}</p>

        {/* CTA */}
        <button className="ar-onboard-btn" onClick={advance}>
          {isLast ? "Понятно, начнём!" : "Далее →"}
        </button>

        {/* Step count */}
        <p className="ar-onboard-count">{step + 1} / {STEPS.length}</p>
      </div>
    </div>
  );
}
