import { useState, useRef, useEffect, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";
import { tryObject, pollTryObject, isApiError, captureLead } from "../lib/api";
import { toast } from "../hooks/useToast";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { metrica } from "../lib/metrica";
import type { ModelViewerElement } from "@google/model-viewer";

type Step = "upload" | "processing" | "done" | "error";

// Crafted icons — kept consistent with the rest of the redesigned UI (no emoji)
const Sx = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const IPhoto  = () => <svg {...Sx}><path d="M4 8h2.5l1.2-2h8.6l1.2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.2"/></svg>;
const ISpark  = () => <svg {...Sx}><path d="M12 3c.4 3.6 1.4 4.6 5 5-3.6.4-4.6 1.4-5 5-.4-3.6-1.4-4.6-5-5 3.6-.4 4.6-1.4 5-5Z"/></svg>;
const ICube   = () => <svg {...Sx}><path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z"/><path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5"/></svg>;
const ILayers = () => <svg {...Sx}><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>;
const IPack   = () => <svg {...Sx}><path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></svg>;
const IScan   = () => <svg {...Sx}><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/></svg>;

const PIPELINE = [
  { label: "Фото",         Icon: IPhoto,  desc: "Изображение загружено" },
  { label: "AI анализ",    Icon: ISpark,  desc: "Нейросеть изучает форму" },
  { label: "3D геометрия", Icon: ICube,   desc: "Строится 3D модель" },
  { label: "Текстуры",     Icon: ILayers, desc: "Наносятся материалы" },
  { label: "Оптимизация",  Icon: IPack,   desc: "Сжатие для мобильных" },
  { label: "AR готова",    Icon: IScan,   desc: "Можно примерить!" },
];

const STATUS_TO_STEP: Record<string, number> = {
  pending: 1, processing: 3, succeeded: 5,
};

export function TryARPage() {
  // Photo→3D генерация стоит нам Meshy-кредитов на каждую попытку, поэтому
  // доступна только зарегистрированным (founder: «покупатель когда
  // зарегистрируется»). Гость → /login?from=/try, после входа возвращается.
  const { user, loading: authLoading } = useAuthGuard();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<number | null>(null);
  const modelRef = useRef<ModelViewerElement | null>(null);

  const [step, setStep] = useState<Step>("upload");
  const [preview, setPreview] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [pipelineStep, setPipelineStep] = useState(-1);
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Live-activity таймер (Apple-pattern: пользователь видит сколько прошло
  // и сколько осталось). Тикает 1 раз в секунду пока step === "processing".
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    if (step !== "processing" || !startedAt) return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step, startedAt]);
  // Lead-magnet: email captured after AR success — soft, optional, post-value.
  const [leadEmail, setLeadEmail] = useState("");
  const [leadSent, setLeadSent] = useState(false);

  // Подсказка о камере при первом входе (мастер-промт: «Разрешите доступ к
  // камере, чтобы магия сработала! Мы не записываем видео»). Показывается
  // только при первом визите на /try — флаг в localStorage.
  const [cameraHint, setCameraHint] = useState(false);
  useEffect(() => {
    if (!localStorage.getItem("ardesign_try_camera_hint_seen")) {
      const t = window.setTimeout(() => setCameraHint(true), 350);
      return () => window.clearTimeout(t);
    }
  }, []);
  const dismissCameraHint = () => {
    setCameraHint(false);
    localStorage.setItem("ardesign_try_camera_hint_seen", "1");
  };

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
    setStartedAt(Date.now());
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
      toast.error(msg);
      setStep("error");
    }
  };

  const handleShare = async () => {
    const shareData: ShareData = {
      title: "Примерил вещь у себя дома — прямо с телефона",
      text: "Сфоткал и сразу примерил у себя в комнате. Попробуй сам!",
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
      toast.info("Ссылка скопирована");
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

  // While auth resolves (or redirect to /login is in flight) show a spinner —
  // never flash the upload UI to a guest.
  if (authLoading || !user) {
    return (
      <div className="page try-ar-page" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "60vh" }}>
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div className="page try-ar-page">
      <MetaTags
        title="Примерь свой предмет в AR — ARdesign"
        description="Загрузи фото мебели, двери или декора — AI создаёт 3D-модель за минуту, и ты примеряешь её в своём интерьере. Без приложений."
        url="https://ardesign.by/try"
        image="https://ardesign.by/og/try.jpg"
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
                  <p className="try-ar-dropzone-text">Загрузите фото предмета</p>
                  <p className="try-ar-dropzone-hint">JPG, PNG, WEBP · до 5 МБ</p>
                </div>
              )}
            </div>

            {/* Два явных действия: снять камерой (capture=environment открывает
                камеру на телефоне) ИЛИ выбрать готовое фото из галереи. Раньше
                «Навести камеру» вело в галерею — capture отсутствовал. */}
            {!preview && (
              <div className="try-ar-actions">
                <button className="try-ar-action try-ar-action--camera" onClick={() => cameraRef.current?.click()}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8h2.5l1.2-2h8.6l1.2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.2" />
                  </svg>
                  Снять на камеру
                </button>
                <button className="try-ar-action try-ar-action--gallery" onClick={() => inputRef.current?.click()}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
                  </svg>
                  Выбрать из галереи
                </button>
              </div>
            )}

            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: "none" }}
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
            />
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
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
              Получить 3D-модель бесплатно
            </button>
          </>
        )}

        {step === "processing" && (
          <div className="try-ar-processing">
            <div className="try-ar-processing-img">
              {preview && <img src={preview} alt="Ваш предмет" />}
              <div className="try-ar-processing-pulse" />
            </div>
            <p className="try-ar-processing-title">Создаём 3D модель…</p>
            <p className="try-ar-processing-sub">
              {PIPELINE[Math.min(pipelineStep + 1, PIPELINE.length - 1)]?.desc ?? "Готово"}
            </p>
            {/* Live-activity timer (Apple-pattern). 1:23 / ~2:00 — пользователь
                видит реальный прогресс, не «ждите неизвестно сколько». */}
            <div className="try-ar-timer">
              <span className="try-ar-timer-elapsed">{Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, "0")}</span>
              <span className="try-ar-timer-sep">/</span>
              <span className="try-ar-timer-eta">~2:00</span>
            </div>
            <div className="try-ar-pipeline">
              {PIPELINE.map((p, i) => (
                <div key={i} className={`try-ar-pipeline-step ${i <= pipelineStep ? "try-ar-pipeline-step--done" : ""} ${i === pipelineStep + 1 ? "try-ar-pipeline-step--active" : ""}`}>
                  <span className="try-ar-pipeline-icon"><p.Icon /></span>
                  <span className="try-ar-pipeline-label">{p.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === "done" && modelUrl && (
          <div className="try-ar-done">
            <p className="try-ar-done-title">3D готова — примеряй в AR</p>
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
            <p className="try-ar-error-title">Упс! Проверьте интернет и попробуйте снова.</p>
            <p className="try-ar-error-sub">Мы уже почти всё показали — ещё одна попытка, и всё получится.</p>
            <button className="submit-btn" onClick={reset}>Попробовать снова</button>
          </div>
        )}
      </main>

      {/* Камера-подсказка — показывается ОДИН раз при первом визите на /try.
          Без блокировки UI: пользователь может закрыть и работать как обычно. */}
      {cameraHint && (
        <div className="cam-hint-backdrop" role="dialog" aria-modal="false" aria-labelledby="cam-hint-title">
          <div className="cam-hint">
            <div className="cam-hint-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8h2.5l1.2-2h8.6l1.2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/>
                <circle cx="12" cy="13" r="3.6"/>
              </svg>
            </div>
            <h3 id="cam-hint-title" className="cam-hint-title">Разрешите доступ к камере, чтобы магия сработала!</h3>
            <p className="cam-hint-sub">
              Мы наводим камеру только на ваш предмет — <strong>не записываем видео и не сохраняем кадры</strong>.
              Доступ нужен один раз, чтобы построить 3D-модель.
            </p>
            <button className="cam-hint-cta" onClick={dismissCameraHint}>Понятно, поехали</button>
          </div>
        </div>
      )}
    </div>
  );
}
