import { useState, useRef, useEffect, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";
import { tryObject, pollTryObject, isApiError, captureLead } from "../lib/api";
import { toast } from "../hooks/useToast";
import { metrica } from "../lib/metrica";
import type { ModelViewerElement } from "@google/model-viewer";

type Step = "upload" | "processing" | "done" | "error";

const PIPELINE = [
  { label: "Фото",         icon: "📸", desc: "Изображение загружено" },
  { label: "AI анализ",    icon: "✦",  desc: "Нейросеть изучает форму" },
  { label: "3D геометрия", icon: "◻",  desc: "Строится 3D модель" },
  { label: "Текстуры",     icon: "⚡", desc: "Наносятся материалы" },
  { label: "Оптимизация",  icon: "📦", desc: "Сжатие для мобильных" },
  { label: "AR готова",    icon: "◎",  desc: "Можно примерить!" },
];

const STATUS_TO_STEP: Record<string, number> = {
  pending: 1, processing: 3, succeeded: 5,
};

export function TryARPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<number | null>(null);
  const modelRef = useRef<ModelViewerElement | null>(null);

  const [step, setStep] = useState<Step>("upload");
  const [preview, setPreview] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [pipelineStep, setPipelineStep] = useState(-1);
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Lead-magnet: email captured after AR success — soft, optional, post-value.
  const [leadEmail, setLeadEmail] = useState("");
  const [leadSent, setLeadSent] = useState(false);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Загрузите изображение (JPG, PNG, WEBP)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Файл слишком большой. Максимум 5 МБ.");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    const reader = new FileReader();
    reader.onload = e => setImageDataUrl(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleGenerate = async () => {
    if (!imageDataUrl) return;
    setStep("processing");
    setErrorMsg(null);
    setPipelineStep(0);

    try {
      metrica.tryOwn();
      const { task_id } = await tryObject(imageDataUrl);
      setPipelineStep(1);

      await new Promise<void>((resolve, reject) => {
        let attempts = 0;
        pollRef.current = window.setInterval(async () => {
          attempts++;
          if (attempts > 120) {
            clearInterval(pollRef.current!);
            reject(new Error("Время вышло. Попробуйте ещё раз."));
            return;
          }
          try {
            const result = await pollTryObject(task_id);
            const si = STATUS_TO_STEP[result.status] ?? 1;
            setPipelineStep(si);
            if (result.status === "succeeded" && result.model_url) {
              clearInterval(pollRef.current!);
              setPipelineStep(5);
              setModelUrl(result.model_url);
              resolve();
            } else if (result.status === "failed" || result.status === "expired") {
              clearInterval(pollRef.current!);
              reject(new Error("Не удалось создать 3D. Попробуйте фото на светлом фоне."));
            }
          } catch (e) {
            if (isApiError(e) && e.status >= 500) {
              clearInterval(pollRef.current!);
              reject(e);
            }
          }
        }, 2000);
      });

      setStep("done");
    } catch (e) {
      const msg = isApiError(e) ? (e.body?.error as string) || e.message : (e as Error).message;
      setErrorMsg(msg);
      toast.error(msg, "⚠");
      setStep("error");
    }
  };

  const handleShare = async () => {
    const shareData: ShareData = {
      title: "Смотри — я сделал 3D модель в AR!",
      text: "Загрузил фото и получил 3D-модель прямо на телефоне. Попробуй сам!",
      url: window.location.href,
    };
    if (navigator.canShare?.(shareData)) {
      try {
        await navigator.share(shareData);
      } catch {
        // user cancelled
      }
    } else {
      await navigator.clipboard.writeText(window.location.href);
      toast.info("Ссылка скопирована!", "🔗");
    }
  };

  const reset = () => {
    setStep("upload");
    setPreview(null);
    setImageDataUrl(null);
    setPipelineStep(-1);
    setModelUrl(null);
    setErrorMsg(null);
    if (pollRef.current) clearInterval(pollRef.current);
  };

  return (
    <div className="page try-ar-page">
      <MetaTags
        title="Примерь свой предмет в AR — ARdesign"
        description="Загрузи фото любого предмета — мебели, забора, двери — и сразу примерь в своём интерьере через AR. Без приложения."
      />

      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="На главную">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Примерь свой предмет</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="try-ar-body">

        {step === "upload" && (
          <>
            <div className="try-ar-hero">
              <p className="try-ar-tagline">Фото → 3D → AR</p>
              <p className="try-ar-sub">Сфотографируй любой предмет и посмотри как он впишется в интерьер</p>
            </div>

            <div
              className={`try-ar-dropzone ${dragOver ? "try-ar-dropzone--over" : ""} ${preview ? "try-ar-dropzone--has-preview" : ""}`}
              onClick={() => !preview && inputRef.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              {preview ? (
                <div className="try-ar-preview-wrap">
                  <img src={preview} alt="Ваш предмет" className="try-ar-preview-img" />
                  <button className="try-ar-preview-remove" onClick={e => { e.stopPropagation(); reset(); }} aria-label="Удалить фото">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              ) : (
                <div className="try-ar-dropzone-inner">
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.4 }}>
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                  <p className="try-ar-dropzone-text">Нажмите или перетащите фото</p>
                  <p className="try-ar-dropzone-hint">JPG, PNG, WEBP · до 5 МБ</p>
                </div>
              )}
            </div>

            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: "none" }}
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
            />

            <div className="try-ar-tips">
              <p className="try-ar-tips-title">Для лучшего результата:</p>
              <ul className="try-ar-tips-list">
                <li>Однородный светлый фон (стена, пол)</li>
                <li>Весь предмет виден целиком</li>
                <li>Хорошее освещение, без теней</li>
                <li>Нет посторонних предметов рядом</li>
              </ul>
            </div>

            <button
              className="submit-btn"
              onClick={handleGenerate}
              disabled={!imageDataUrl}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              Создать 3D модель
            </button>
          </>
        )}

        {step === "processing" && (
          <div className="try-ar-processing">
            <div className="try-ar-processing-img">
              {preview && <img src={preview} alt="Ваш предмет" />}
              <div className="try-ar-processing-pulse" />
            </div>
            <p className="try-ar-processing-title">Создаём 3D модель...</p>
            <p className="try-ar-processing-sub">Обычно занимает 1–2 минуты</p>
            <div className="try-ar-pipeline">
              {PIPELINE.map((p, i) => (
                <div key={i} className={`try-ar-pipeline-step ${i <= pipelineStep ? "try-ar-pipeline-step--done" : ""} ${i === pipelineStep + 1 ? "try-ar-pipeline-step--active" : ""}`}>
                  <span className="try-ar-pipeline-icon">{p.icon}</span>
                  <span className="try-ar-pipeline-label">{p.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === "done" && modelUrl && (
          <div className="try-ar-done">
            <p className="try-ar-done-title">3D готова! Примеряй в AR 🎉</p>
            <div className="try-ar-viewer-wrap">
              <model-viewer
                ref={modelRef}
                src={modelUrl}
                ios-src={modelUrl?.replace(/\.glb(\?.*)?$/i, ".usdz$1")}
                ar=""
                ar-modes="webxr scene-viewer quick-look"
                camera-controls=""
                auto-rotate=""
                shadow-intensity="1"
                style={{ width: "100%", height: "340px", background: "var(--bg-2)", borderRadius: "var(--r-lg)" }}
              />
            </div>
            <div className="try-ar-done-actions">
              <button className="ar-cta-btn" onClick={() => modelRef.current?.activateAR()}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
                  <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                Примерить в комнате
              </button>
              <button className="try-ar-share-btn" onClick={handleShare}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                </svg>
                Поделиться
              </button>
              <button className="try-ar-reset-btn" onClick={reset}>Загрузить другое фото</button>
            </div>
            <div className="try-ar-catalog-cta">
              <p>Понравилось? Смотрите каталог с готовыми AR-моделями</p>
              <Link to="/doors/entrance" className="try-ar-catalog-link">Открыть каталог →</Link>
            </div>
            {/* Lead-magnet — soft email capture AFTER user got value (3D model). */}
            {!leadSent ? (
              <form
                className="try-ar-leadmagnet"
                onSubmit={async e => {
                  e.preventDefault();
                  if (!/^.+@.+\..+$/.test(leadEmail)) return toast.error("Введите корректный email");
                  try {
                    await captureLead(leadEmail.trim().toLowerCase(), "ar-evaluator");
                    setLeadSent(true);
                    toast.success("Подписка оформлена — пришлём ранний доступ", "✓");
                  } catch {
                    toast.error("Не удалось подписать — попробуйте позже");
                  }
                }}
              >
                <p className="try-ar-leadmagnet-title">Получите ранний доступ к полному каталогу</p>
                <p className="try-ar-leadmagnet-sub">+ гайд «Как выбрать дверь в Минске 2026» (PDF)</p>
                <div className="try-ar-leadmagnet-row">
                  <input
                    type="email"
                    placeholder="ваш@email.by"
                    value={leadEmail}
                    onChange={e => setLeadEmail(e.target.value)}
                    className="try-ar-leadmagnet-input"
                    required
                  />
                  <button type="submit" className="try-ar-leadmagnet-btn">Подписаться</button>
                </div>
                <p className="try-ar-leadmagnet-legal">
                  Соглашаюсь на обработку email согласно <Link to="/legal/privacy">Политике 99-З</Link>
                </p>
              </form>
            ) : (
              <p className="try-ar-leadmagnet-thanks">✓ Готово! Письмо придёт когда запустимся</p>
            )}
          </div>
        )}

        {step === "error" && (
          <div className="try-ar-error">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ff4444" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <p className="try-ar-error-title">{errorMsg || "Что-то пошло не так"}</p>
            <button className="submit-btn" onClick={reset}>Попробовать снова</button>
          </div>
        )}
      </main>
    </div>
  );
}
