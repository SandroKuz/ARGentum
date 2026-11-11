import React, { useState, useRef, useEffect, type DragEvent } from "react";
import { Camera, Sparkles, Box, Zap, Package, Globe, ScanEye, type LucideIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { generate3d, poll3d, createSellerProduct, uploadOwnGlb, isApiError, getSellerCapabilities, facade3d } from "../lib/api";
import type { ModelViewerElement } from "@google/model-viewer";
import "@google/model-viewer";
import { DimensionOverlay } from "../components/DimensionOverlay";
import { toast } from "../hooks/useToast";
import { ALL_CATEGORIES, type CategorySlug } from "../lib/categories";

type Step = "upload" | "processing" | "done";
type Category = CategorySlug;

const PIPELINE: { key: string; label: string; icon: LucideIcon; desc: string }[] = [
  { key: "upload",   label: "Фото",       icon: Camera, desc: "Загрузка изображения" },
  { key: "ai",       label: "AI-обработка", icon: Sparkles,  desc: "Генерация 3D" },
  { key: "raw",      label: "Raw модель", icon: Box,  desc: "Исходная геометрия" },
  { key: "optimize", label: "Оптимизация",icon: Zap, desc: "Полигоны / UV" },
  { key: "compress", label: "Сжатие",     icon: Package, desc: "DRACO / KTX2" },
  { key: "cdn",      label: "CDN",        icon: Globe, desc: "Глобальная доставка" },
  { key: "ar",       label: "AR View",    icon: ScanEye,  desc: "Готово к примерке" },
];

// Meshy status → pipeline step index
const STATUS_TO_STEP: Record<string, number> = {
  pending: 1, processing: 3, succeeded: 5,
};

// Типовые габариты по категории (мм) — чтобы авто-масштаб GLB не применял
// дверные 900×2050×40 к креслу. Подставляются при выборе категории; продавец
// затем уточняет под свой товар. Fallback — средний предмет мебели.
const CATEGORY_DIMS: Record<string, [number, number, number]> = {
  entrance:  [900, 2050, 70],   interior: [800, 2000, 40],
  furniture: [1400, 850, 700],  lighting: [400, 500, 400],
  bathroom:  [600, 850, 500],   kitchen:  [600, 850, 600],
  bedroom:   [1600, 1000, 2000], office:  [1200, 750, 600],
  decor:     [300, 400, 300],   outdoor:  [1400, 800, 700],
  stairs:    [1000, 2800, 3000], fence:   [2000, 1800, 50],
  windows:   [1300, 1400, 70],  gate:     [3000, 2000, 100],
};
const dimsForCategory = (slug: string): [number, number, number] =>
  CATEGORY_DIMS[slug] ?? [800, 800, 800];

export function AddProductPage() {
  useAuthGuard(["seller","admin"]);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<number | null>(null);
  // mode: "photo" = фото → AI (Meshy), "facade" = фото фасада → 3D у нас на
  // сервере (двери, зеркала, панели), "glb" = у продавца уже есть модель.
  const [mode, setMode] = useState<"photo" | "facade" | "glb">("photo");
  // Без MESHY_API_KEY «Фото → AI» гарантированно упадёт — сразу открываем свой 3D.
  const [photoAi, setPhotoAi] = useState(true);
  useEffect(() => {
    getSellerCapabilities()
      .then(c => { if (!c.photo_to_3d) { setPhotoAi(false); setMode("facade"); } })
      .catch(() => {});
  }, []);
  const [glbFile, setGlbFile] = useState<File | null>(null);
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [step, setStep] = useState<Step>("upload");
  const [preview, setPreview] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [pipelineStep, setPipelineStep] = useState(-1);
  const [productName, setProductName] = useState("");
  const [mfrName, setMfrName] = useState("");
  const [widthMm, setWidthMm]   = useState(900);
  const [heightMm, setHeightMm] = useState(2050);
  const [depthMm, setDepthMm]   = useState(40);
  // Продавец вручную правил габариты? Если нет — смена категории подставляет
  // типовые размеры (чтобы авто-масштаб не применил дверные мм к мебели).
  const dimsEditedRef = useRef(false);
  // Опциональное фото товара — попадает в карточку каталога + используется
  // Nano Banana как input для фотореалистичной перекраски в выбранные цвета.
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  // ObjectURL пересоздаётся ТОЛЬКО при смене файла (не каждый render).
  // Иначе preview-img re-фетчит blob → визуально пропадает первый раз
  // (фидбек: «фото добавляется со второго раза»). useMemo + revoke в
  // useEffect cleanup — нет утечек памяти.
  const thumbPreview = React.useMemo(
    () => thumbFile ? URL.createObjectURL(thumbFile) : null,
    [thumbFile],
  );
  useEffect(() => {
    if (!thumbPreview) return;
    return () => URL.revokeObjectURL(thumbPreview);
  }, [thumbPreview]);
  
  const [category, setCategory] = useState<Category>("interior");
  const [newProductId, setNewProductId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Смена категории: подставляем типовые габариты, пока продавец сам их не
  // правил. Так чаще всего размеры уже близки к реальным до ручной подгонки.
  const selectCategory = (slug: Category) => {
    setCategory(slug);
    if (!dimsEditedRef.current) {
      const [w, h, d] = dimsForCategory(slug);
      setWidthMm(w); setHeightMm(h); setDepthMm(d);
    }
  };
  // ── «Фасад → 3D»: превью пересобирается при смене фото или размеров ──
  const mvRef = useRef<ModelViewerElement | null>(null);
  const facadeInputRef = useRef<HTMLInputElement>(null);
  const [facadeBlob, setFacadeBlob] = useState<Blob | null>(null);
  const [facadeBusy, setFacadeBusy] = useState(false);
  const [facadeErr, setFacadeErr] = useState<string | null>(null);
  const [mvReady, setMvReady] = useState(false);
  const [photoAspect, setPhotoAspect] = useState(0);
  const facadeUrl = React.useMemo(() => facadeBlob ? URL.createObjectURL(facadeBlob) : null, [facadeBlob]);
  useEffect(() => () => { if (facadeUrl) URL.revokeObjectURL(facadeUrl); }, [facadeUrl]);
  const dimsOk = widthMm >= 50 && widthMm <= 5000 && heightMm >= 50 && heightMm <= 5000 && depthMm >= 5 && depthMm <= 500;
  useEffect(() => {
    if (mode !== "facade" || !thumbFile || !dimsOk) return;
    let alive = true;
    const t = window.setTimeout(() => {
      setFacadeBusy(true); setFacadeErr(null);
      facade3d(thumbFile, { width_mm: widthMm, height_mm: heightMm, depth_mm: depthMm })
        .then(r => { if (alive) { setMvReady(false); setFacadeBlob(r.blob); setPhotoAspect(r.aspect); } })
        .catch(e => { if (alive) { setFacadeBlob(null); setFacadeErr(isApiError(e) ? (e.body?.error as string) || e.message : "Не удалось собрать 3D"); } })
        .finally(() => { if (alive) setFacadeBusy(false); });
    }, 450); // пока продавец печатает размеры — не дёргаем сервер на каждую цифру
    return () => { alive = false; clearTimeout(t); };
  }, [mode, thumbFile, widthMm, heightMm, depthMm, dimsOk]);
  useEffect(() => {
    const el = mvRef.current;
    if (!el || !facadeUrl) return;
    const onLoad = () => setMvReady(true);
    el.addEventListener("load", onLoad);
    return () => el.removeEventListener("load", onLoad);
  }, [facadeUrl]);

  const handlePublishFacade = async () => {
    if (!facadeBlob || !thumbFile || !productName.trim()) return;
    setUploadingGlb(true); setError(null);
    try {
      const file = new File([facadeBlob], "facade.glb", { type: "model/gltf-binary" });
      const result = await uploadOwnGlb(file, productName.trim(), category, {
        manufacturer: mfrName.trim() || undefined,
        width_mm: widthMm, height_mm: heightMm, depth_mm: depthMm,
        thumbnail: thumbFile,
      });
      toast.success(`Товар «${productName}» опубликован`);
      setNewProductId(result.id); setStep("done");
    } catch (e) {
      const msg = isApiError(e) ? (e.body?.error as string) || e.message : (e as Error).message;
      setError(msg); toast.error(msg);
    } finally { setUploadingGlb(false); }
  };

  const editWidth  = (v: number) => { dimsEditedRef.current = true; setWidthMm(v); };
  const editHeight = (v: number) => { dimsEditedRef.current = true; setHeightMm(v); };
  const editDepth  = (v: number) => { dimsEditedRef.current = true; setDepthMm(v); };

  // Stop polling on unmount
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const handleFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setPreview(url);
    const reader = new FileReader();
    reader.onload = e => setImageDataUrl(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith("image/")) handleFile(file);
  };

  const handleUploadGlb = async () => {
    if (!glbFile || !productName) return;
    setUploadingGlb(true); setError(null);
    try {
      const result = await uploadOwnGlb(glbFile, productName.trim(), category, {
        manufacturer: mfrName.trim() || undefined,
        width_mm: widthMm, height_mm: heightMm, depth_mm: depthMm,
        thumbnail: thumbFile ?? undefined,
      });
      toast.success(`Товар «${productName}» загружен`);
      setNewProductId(result.id); setStep("done");
    } catch (e) {
      const msg = isApiError(e) ? (e.body?.error as string) || e.message : (e as Error).message;
      setError(msg); toast.error(msg);
    } finally { setUploadingGlb(false); }
  };

  const handleProcess = async () => {
    if (!imageDataUrl || !productName) return;
    setStep("processing");
    setError(null);
    setPipelineStep(0); // upload done

    try {
      const { task_id } = await generate3d(imageDataUrl);
      setPipelineStep(1); // ai started

      // Poll Meshy for completion
      await new Promise<string>((resolve, reject) => {
        let attempts = 0;
        pollRef.current = window.setInterval(async () => {
          attempts++;
          if (attempts > 120) { // 4 min timeout
            clearInterval(pollRef.current!);
            reject(new Error("Timeout: 3D generation took too long"));
            return;
          }
          try {
            const result = await poll3d(task_id);
            const stepIdx = STATUS_TO_STEP[result.status] ?? 1;
            setPipelineStep(stepIdx);

            if (result.status === "succeeded" && result.model_url) {
              clearInterval(pollRef.current!);
              setPipelineStep(5);
              // Create product in DB. Размеры (мм) важны для масштаба в AR —
              // Meshy отдаёт модель в условных единицах, реальные габариты
              // задаёт продавец.
              const { id } = await createSellerProduct({
                name: productName.trim(),
                price: 0,
                category,
                model_url: result.model_url,
                thumbnail_url: imageDataUrl,
                manufacturer: mfrName.trim() || undefined,
                width_mm: widthMm, height_mm: heightMm, depth_mm: depthMm,
              });
              setPipelineStep(6);
              setNewProductId(id);
              resolve(result.model_url);
            } else if (result.status === "failed" || result.status === "expired") {
              clearInterval(pollRef.current!);
              reject(new Error("3D generation failed. Try a clearer photo."));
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
      setError(msg);
      toast.error(msg);
      setStep("upload");
      setPipelineStep(-1);
    }
  };

  const renderFields = (withPhoto: boolean) => (
            <div className="add-fields">
              <label className="add-field">
                <span className="add-field-label">Название товара</span>
                <input className="add-field-input" type="text" placeholder="Напр. «Диван Осло»"
                  value={productName} onChange={e => setProductName(e.target.value)} />
              </label>
              <label className="add-field">
                <span className="add-field-label">Категория товара</span>
                <div className="add-select-wrap">
                  <select className="add-field-select" value={category} onChange={e => selectCategory(e.target.value as Category)}>
                    {ALL_CATEGORIES.map(c => (
                      <option key={c.slug} value={c.slug}>{c.ru}</option>
                    ))}
                  </select>
                  <svg className="add-select-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </div>
              </label>
              <label className="add-field">
                <span className="add-field-label">Производитель</span>
                <input className="add-field-input" type="text" placeholder="Например, IKEA, Hem, своё имя бренда"
                  value={mfrName} onChange={e => setMfrName(e.target.value)} maxLength={80} />
              </label>

              {withPhoto && (<>
              {/* Фото товара (опционально) — попадёт в карточку каталога +
                  используется AI-дизайнером (Nano Banana) как input для
                  фотореалистичной перекраски в выбранные цвета. */}
              <label className="add-field">
                <span className="add-field-label">Фото товара (опционально)</span>
                {thumbPreview ? (
                  <div className="add-thumb-preview">
                    <img src={thumbPreview} alt="" />
                    <button type="button" className="add-thumb-clear" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setThumbFile(null); }} aria-label="Убрать фото">×</button>
                  </div>
                ) : (
                  /* picker внутри <label> — клик по нему уже открывает input
                     НАТИВНО. Ручной .click() убран: он давал ВТОРОЙ диалог,
                     первый выбор отменялся → «фото добавляется со 2-го раза». */
                  <div className="add-thumb-picker">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
                      <path d="m21 15-5-5L5 21" />
                    </svg>
                    <span>Выбрать jpg / png / webp</span>
                  </div>
                )}
                <input id="add-thumb-input" type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) setThumbFile(f);
                    // Сброс value — иначе повторный выбор того же файла НЕ
                    // триггерит onChange (браузер видит «то же значение»).
                    e.target.value = "";
                  }} />
              </label>

              </>)}
              <div className="add-field-row">
                <label className="add-field">
                  <span className="add-field-label">Ширина, мм</span>
                  <input className="add-field-input" type="number" min={50} max={5000}
                    value={widthMm} onChange={e => editWidth(parseInt(e.target.value) || 0)} />
                </label>
                <label className="add-field">
                  <span className="add-field-label">Высота, мм</span>
                  <input className="add-field-input" type="number" min={50} max={5000}
                    value={heightMm} onChange={e => editHeight(parseInt(e.target.value) || 0)} />
                </label>
                <label className="add-field">
                  <span className="add-field-label">Глубина, мм</span>
                  <input className="add-field-input" type="number" min={5} max={5000}
                    value={depthMm} onChange={e => editDepth(parseInt(e.target.value) || 0)} />
                </label>
              </div>
              <p className="add-field-hint">
                Размеры нужны для масштаба в AR — товар появится у клиента в реальную величину.
              </p>
            </div>
  );

  return (
    <div className="page add-page add-page--luxe">
      <MetaTags title="Добавить товар — ARdesign" description="Загрузите фото и получите готовую AR-модель за несколько минут" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Новый товар</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="add-body">
        {step === "upload" && (
          <div className="add-upload-step">
            {/* Mode toggle: фото → AI или сразу готовый GLB.
                Фабрики с собственными 3D-моделями (мебель/двери) — режим GLB. */}
            <div className="add-mode-tabs" role="tablist">
              <button role="tab" aria-selected={mode === "photo"} className={`add-mode-tab ${mode === "photo" ? "add-mode-tab--on" : ""}`} onClick={() => setMode("photo")} disabled={!photoAi} title={photoAi ? undefined : "Скоро: генерация 3D по фото пока не подключена"}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8h2.5l1.2-2h8.6l1.2 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.2" />
                </svg>
                <span>AI по фото</span>
              </button>
              <button role="tab" aria-selected={mode === "facade"} className={`add-mode-tab ${mode === "facade" ? "add-mode-tab--on" : ""}`} onClick={() => setMode("facade")}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="6" y="2.5" width="12" height="19" rx="1" /><path d="M18 2.5l2 1.5v17l-2 .5" /><circle cx="15" cy="12" r=".9" fill="currentColor" />
                </svg>
                <span>Фасад</span>
              </button>
              <button role="tab" aria-selected={mode === "glb"} className={`add-mode-tab ${mode === "glb" ? "add-mode-tab--on" : ""}`} onClick={() => setMode("glb")}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" />
                </svg>
                <span>Свой .glb</span>
              </button>
            </div>
            {!photoAi && (
              <p className="add-mode-note">AI-генерация мебели по фото подключается. Двери, зеркала, панели — «Фасад» прямо сейчас; мебель — свой .glb или напишите на admin@ardesign.by.</p>
            )}
          </div>
        )}
        {step === "upload" && mode === "facade" && (
          <div className="add-upload-step">
            <div className={`add-facade ${facadeUrl ? "has-model" : ""}`}
              onClick={facadeUrl ? undefined : () => facadeInputRef.current?.click()}
              role={facadeUrl ? undefined : "button"} tabIndex={facadeUrl ? undefined : 0}
              onKeyDown={facadeUrl ? undefined : (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); facadeInputRef.current?.click(); } }}>
              {facadeUrl ? (
                <model-viewer
                  ref={mvRef as React.Ref<ModelViewerElement>}
                  src={facadeUrl}
                  aria-label="3D-превью товара"
                  camera-controls
                  auto-rotate
                  auto-rotate-delay="600"
                  rotation-per-second="12deg"
                  environment-image="neutral"
                  shadow-intensity="1"
                  interaction-prompt="none"
                  camera-orbit="-18deg 82deg 110%"
                  min-camera-orbit="auto auto 60%"
                  className="add-facade-mv"
                >
                  <DimensionOverlay mv={mvRef} ready={mvReady} />
                </model-viewer>
              ) : (
                <span className="add-facade-empty">
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <rect x="6" y="2.5" width="12" height="19" rx="1" /><circle cx="15" cy="12" r=".9" fill="currentColor" />
                  </svg>
                  <strong>{facadeBusy ? "Собираем 3D…" : "Сфотографируйте фасад"}</strong>
                  <small>Ровно, по центру, целиком. Однотонный фон уберём сами — получится 3D в натуральную величину за пару секунд.</small>
                </span>
              )}
              {facadeUrl && <span className="add-facade-badge" data-busy={facadeBusy || undefined}>{facadeBusy ? "Обновляем…" : "3D готово · можно вращать"}</span>}
              <input ref={facadeInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) setThumbFile(f); e.target.value = ""; }} />
            </div>
            {facadeUrl && <button type="button" className="add-facade-swap" onClick={() => facadeInputRef.current?.click()}>Заменить фото</button>}
            <p className="add-facade-fit">Подходит для плоских предметов: двери, зеркала, стеновые панели, картины, ворота, заборные секции. Для мебели — «Свой .glb».</p>
            {facadeErr && <p className="add-error" role="alert">{facadeErr}</p>}
            {facadeBlob && photoAspect > 0 && Math.abs(photoAspect / (widthMm / heightMm) - 1) > 0.15 && (
              <p className="add-facade-warn" role="status">
                Пропорции фото не совпадают с размерами — фасад растянется. Проверьте ширину и высоту
                (по фото ≈ {Math.round(heightMm * photoAspect)} мм в ширину при высоте {heightMm} мм).
              </p>
            )}
            {renderFields(false)}
            {error && <p className="add-error">{error}</p>}
            <button className="add-process-btn" onClick={handlePublishFacade} disabled={!facadeBlob || !productName.trim() || uploadingGlb || facadeBusy}>
              {uploadingGlb ? "Публикуем…" : !thumbFile ? "Добавьте фото фасада" : !productName.trim() ? "Укажите название" : "Опубликовать в каталоге"}
            </button>
          </div>
        )}
        {step === "upload" && mode === "glb" && (
          <div className="add-upload-step">
            <div className="add-dropzone" onClick={() => glbInputRef.current?.click()}>
              {glbFile ? (
                <>
                  <div className="add-dropzone-icon">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" />
                    </svg>
                  </div>
                  <p className="add-dropzone-label">{glbFile.name}</p>
                  <p className="add-dropzone-sub">{(glbFile.size / 1024 / 1024).toFixed(2)} МБ · нажмите чтобы заменить</p>
                </>
              ) : (
                <>
                  <div className="add-dropzone-icon">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <p className="add-dropzone-label">Загрузите .glb или .gltf</p>
                  <p className="add-dropzone-sub">До 32 МБ. Готовая 3D-модель от вашего дизайнера.</p>
                </>
              )}
              <input ref={glbInputRef} type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) setGlbFile(f); e.target.value = ""; }} />
            </div>

            {renderFields(true)}
            {error && <p className="add-error">{error}</p>}
            <button className="add-process-btn" onClick={handleUploadGlb} disabled={!glbFile || !productName || uploadingGlb}>
              {uploadingGlb ? "Загружаем…" : "Опубликовать в каталоге"}
            </button>
          </div>
        )}
        {step === "upload" && mode === "photo" && (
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
                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
            </div>

            {preview && (
              <button className="add-change-btn" onClick={() => { setPreview(null); setImageDataUrl(null); }}>
                Выбрать другое фото
              </button>
            )}

            {/* Product info — labeled premium fields */}
            <div className="add-fields">
              <label className="add-field">
                <span className="add-field-label">Название товара</span>
                <input
                  className="add-field-input"
                  type="text"
                  placeholder="Напр. «Дверь Лофт Графит»"
                  value={productName}
                  onChange={e => setProductName(e.target.value)}
                />
              </label>

              <label className="add-field">
                <span className="add-field-label">Категория товара</span>
                <div className="add-select-wrap">
                  <select
                    className="add-field-select"
                    value={category}
                    onChange={e => selectCategory(e.target.value as Category)}
                  >
                    {ALL_CATEGORIES.map(c => (
                      <option key={c.slug} value={c.slug}>
                        {c.ru}
                      </option>
                    ))}
                  </select>
                  <svg className="add-select-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </div>
              </label>
              <label className="add-field">
                <span className="add-field-label">Производитель</span>
                <input className="add-field-input" type="text" placeholder="Например, IKEA, Hem, своё имя бренда"
                  value={mfrName} onChange={e => setMfrName(e.target.value)} maxLength={80} />
              </label>
              <div className="add-field-row">
                <label className="add-field">
                  <span className="add-field-label">Ширина, мм</span>
                  <input className="add-field-input" type="number" min={50} max={5000}
                    value={widthMm} onChange={e => editWidth(parseInt(e.target.value) || 0)} />
                </label>
                <label className="add-field">
                  <span className="add-field-label">Высота, мм</span>
                  <input className="add-field-input" type="number" min={50} max={5000}
                    value={heightMm} onChange={e => editHeight(parseInt(e.target.value) || 0)} />
                </label>
                <label className="add-field">
                  <span className="add-field-label">Глубина, мм</span>
                  <input className="add-field-input" type="number" min={5} max={5000}
                    value={depthMm} onChange={e => editDepth(parseInt(e.target.value) || 0)} />
                </label>
              </div>
              <p className="add-field-hint">
                Размеры нужны для масштаба в AR — товар появится у клиента в реальную величину.
              </p>
            </div>

            {error && <p className="add-error">{error}</p>}

            <button
              className="add-process-btn"
              onClick={handleProcess}
              disabled={!preview || !productName}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
              Создать AR-модель
            </button>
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
                        <s.icon size={16} strokeWidth={1.8} aria-hidden="true" />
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
                <span className="add-done-badge">3D готов</span>
              </div>
            </div>

            <div className="add-done-actions">
              {newProductId ? (
                <button className="add-done-btn-primary" onClick={() => navigate(`/model/${newProductId}`)}>
                  Открыть в AR
                </button>
              ) : (
                <Link to={`/${category}`} className="add-done-btn-primary">
                  Смотреть в каталоге
                </Link>
              )}
              <button className="add-done-btn-secondary" onClick={() => {
                // Полный сброс ВСЕХ полей — иначе при добавлении следующего
                // товара оставались glb/фото/имя/размеры от предыдущего
                // (фидбек). Чистим всё на «Добавить ещё».
                setStep("upload");
                setPreview(null);
                setImageDataUrl(null);
                setProductName("");
                setMfrName("");
                setGlbFile(null);
                setThumbFile(null);
                setWidthMm(900);
                setHeightMm(2050);
                setDepthMm(40);
                setCategory("interior");
                setPipelineStep(-1);
                setNewProductId(null);
                setError(null);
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
