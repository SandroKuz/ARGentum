import { useState, useRef, type DragEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";

type Step = "upload" | "processing" | "done";

const PIPELINE = [
  { key: "upload",   label: "Фото",       icon: "📸", desc: "Загрузка изображения" },
  { key: "ai",       label: "AI (Meshy)", icon: "✦",  desc: "Генерация 3D" },
  { key: "raw",      label: "Raw модель", icon: "◻",  desc: "Исходная геометрия" },
  { key: "optimize", label: "Оптимизация",icon: "⚡", desc: "Полигоны / UV" },
  { key: "compress", label: "Сжатие",     icon: "📦", desc: "DRACO / KTX2" },
  { key: "cdn",      label: "CDN",        icon: "🌐", desc: "Глобальная доставка" },
  { key: "ar",       label: "AR View",    icon: "◎",  desc: "Готово к примерке" },
];

export function AddProductPage() {
  useAuthGuard();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("upload");
  const [preview, setPreview] = useState<string | null>(null);
  const [pipelineStep, setPipelineStep] = useState(-1);
  const [productName, setProductName] = useState("");
  const [price, setPrice] = useState("");

  const handleFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setPreview(url);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith("image/")) handleFile(file);
  };

  const handleProcess = async () => {
    if (!preview || !productName) return;
    setStep("processing");
    // Simulate AI pipeline steps
    for (let i = 0; i < PIPELINE.length; i++) {
      await new Promise(r => setTimeout(r, 700 + Math.random() * 400));
      setPipelineStep(i);
    }
    setStep("done");
  };

  return (
    <div className="page add-page">
      <MetaTags title="Добавить товар — ARdesign.by" description="Загрузите фото двери и получите готовую AR-модель за несколько минут" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Новый продукт</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="add-body">
        {step === "upload" && (
          <div className="add-upload-step">
            {/* Drop zone */}
            <div
              className={`add-dropzone ${preview ? "has-preview" : ""}`}
              onClick={() => inputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={e => e.preventDefault()}
            >
              {preview ? (
                <img src={preview} alt="preview" className="add-preview-img" />
              ) : (
                <>
                  <div className="add-dropzone-icon">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <p className="add-dropzone-label">Нажмите или перетащите фото</p>
                  <p className="add-dropzone-sub">JPG, PNG, WEBP — до 20 МБ</p>
                </>
              )}
              <input ref={inputRef} type="file" accept="image/*" style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
            </div>

            {preview && (
              <button className="add-change-btn" onClick={() => { setPreview(null); }}>
                Выбрать другое фото
              </button>
            )}

            {/* Product info */}
            <div className="add-fields">
              <input
                className="input"
                type="text"
                placeholder="Название продукта"
                value={productName}
                onChange={e => setProductName(e.target.value)}
              />
              <input
                className="input"
                type="number"
                placeholder="Цена, BYN"
                value={price}
                onChange={e => setPrice(e.target.value)}
                inputMode="decimal"
              />
            </div>

            <button
              className="add-process-btn"
              onClick={handleProcess}
              disabled={!preview || !productName}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
              Создать 3D модель с AI
            </button>

            {/* Architecture hint */}
            <div className="add-arch-hint">
              <p className="add-arch-label">Как это работает</p>
              <div className="add-arch-flow">
                {PIPELINE.map((s, i) => (
                  <span key={s.key} className="add-arch-step">
                    {s.label}{i < PIPELINE.length - 1 && <span className="add-arch-arrow">→</span>}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === "processing" && (
          <div className="add-processing-step">
            <div className="add-processing-header">
              {preview && <img src={preview} alt="preview" className="add-processing-thumb" />}
              <div>
                <p className="add-processing-title">Создаём 3D модель</p>
                <p className="add-processing-sub">AI обрабатывает «{productName}»</p>
              </div>
            </div>

            <div className="add-pipeline">
              {PIPELINE.map((s, i) => {
                const done = i <= pipelineStep;
                const active = i === pipelineStep + 1;
                return (
                  <div key={s.key} className={`add-pipeline-step ${done ? "done" : ""} ${active ? "active" : ""}`}>
                    <div className="add-pipeline-icon">
                      {done ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : active ? (
                        <div className="add-pipeline-spinner" />
                      ) : (
                        <span>{s.icon}</span>
                      )}
                    </div>
                    <div className="add-pipeline-info">
                      <p className="add-pipeline-label">{s.label}</p>
                      <p className="add-pipeline-desc">{s.desc}</p>
                    </div>
                    {i < PIPELINE.length - 1 && (
                      <div className={`add-pipeline-line ${i < pipelineStep ? "done" : ""}`} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="add-done-step">
            <div className="add-done-check">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h2 className="add-done-title">3D модель готова!</h2>
            <p className="add-done-sub">«{productName}» добавлен в каталог и готов к AR просмотру</p>

            <div className="add-done-card">
              {preview && <img src={preview} className="add-done-thumb" alt={productName} />}
              <div className="add-done-info">
                <p className="add-done-name">{productName}</p>
                {price && <p className="add-done-price">{Number(price).toLocaleString("ru-RU")} BYN</p>}
                <span className="add-done-badge">✦ 3D готов</span>
              </div>
            </div>

            <div className="add-done-actions">
              <Link to="/doors/entrance" className="add-done-btn-primary">
                Смотреть в каталоге
              </Link>
              <button className="add-done-btn-secondary" onClick={() => {
                setStep("upload");
                setPreview(null);
                setProductName("");
                setPrice("");
                setPipelineStep(-1);
              }}>
                Добавить ещё
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
