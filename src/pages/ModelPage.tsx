import { useEffect, useRef, useState } from "react";
import { trackFunnelStep } from "../lib/funnel";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import { getProduct, getSimilarProducts, getProductColors, recolorProduct, isApiError, type ProductColorRow } from "../lib/api";
import { toast } from "../hooks/useToast";
import { metrica } from "../lib/metrica";
import { useLocale } from "../hooks/useLocale";
import { useArSession } from "../hooks/useArSession";
import { useAiDesigner } from "../hooks/useAiDesigner";
import type { AiRecommendation } from "../hooks/useAiDesigner";
import { useModelTint, useModelDoubleSide } from "../hooks/useModelTint";
import { ArCustomize, DEFAULT_CUSTOMIZE, type CustomizeState } from "../components/ArCustomize";
import { CATEGORY_LABELS } from "../lib/categories";
import { MetaTags } from "../components/MetaTags";
import { ArConfetti } from "../components/ArConfetti";
import { PaywallModal } from "../components/PaywallModal";
import { MeasurementGuide } from "../components/MeasurementGuide";
import { ArOverlay } from "../components/ArOverlay";
import { BeforeAfter } from "../components/BeforeAfter";
import { ShareBonus } from "../components/ShareBonus";
import { SocialShareMenu } from "../components/SocialShareMenu";
import { AhaMoment } from "../components/AhaMoment";
import { ProductReviews } from "../components/ProductReviews";
import { InquiryModal } from "../components/InquiryModal";
import { ArReturnSheet } from "../components/ArReturnSheet";
import { ArOnboarding } from "../components/ArOnboarding";
import { MaterialFactsSheet } from "../components/MaterialFactsSheet";
import { ArPushNudge } from "../components/ArPushNudge";
import { ModelHeader } from "../components/ModelViewer/ModelHeader";
import { ArPlacedBar } from "../components/ModelViewer/ArPlacedBar";
import { CategoryNextNudge } from "../components/CategoryNextNudge";
import { SuitsYourInterior } from "../components/SuitsYourInterior";
import { SaveToRoomBtn } from "../components/SaveToRoomBtn";
import { AchievementToast } from "../components/AchievementToast";
import { AchievementRibbon } from "../components/AchievementRibbon";
import { popNewlyEarned, type Badge } from "../lib/achievements";
import { artForCategory, markCategoryTried } from "../lib/category-art";
import { formatPrice } from "../lib/utils";
import type { ModelViewerElement } from "@google/model-viewer";
import type { Product, Discount } from "../types";
import "@google/model-viewer";

// Visible build stamp so we can confirm from the phone WHICH build is running
// on the product page (the /ar-test BUILD_TAG only covers that page). Shown in
// the AR-fallback diagnostic line. Must match ArTestPage BUILD_TAG per deploy.
const PAGE_BUILD = "ar-mv-51";

// nginx serves /models/*.glb with `Cache-Control: public, immutable` for 30d,
// so when a model file's CONTENT changes at the same URL, devices that cached
// the old bytes keep serving them. Bump this to force a fresh fetch after a
// model is re-exported/fixed. (Plain version query — Scene Viewer handles it.)
const MODEL_REV = "16";
function rev(url: string) {
  if (!url || url.startsWith("pending:")) return url;
  return url + (url.includes("?") ? "&" : "?") + "rev=" + MODEL_REV;
}

function sellerName(slug: string) {
  return slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

/* Photo-first hero — PREMIUM product hero.
   Founder ruling (revised): show beautiful product photo + ONE coral button.
   No inline 3D-doll on the product page — the buyer sees a polished image and
   immediately taps "Примерить у себя", which fires the AR intent. The
   <model-viewer> stays in DOM (hidden) so the 43-build AR saga (mounted-since-
   load + bypass intent) is preserved. */
// Палитра для смены цвета на странице товара (до входа в AR). Цвет
// переносится в AR через selectedHex → useModelTint, и подкрашивает превью.
const PREVIEW_COLORS: { id: string; label: string; hex: string }[] = [
  { id: "natural", label: "Натуральный", hex: "#c9a97a" },
  { id: "walnut",  label: "Орех",        hex: "#7b4f2e" },
  { id: "wenge",   label: "Венге",       hex: "#3b2314" },
  { id: "oak",     label: "Дуб",         hex: "#d4a96a" },
  { id: "white",   label: "Белый",       hex: "#f0efea" },
  { id: "grey",    label: "Графит",      hex: "#4a4a4a" },
];

/** Short-tap = backUrl (категория/предыдущая страница), long-press (>500мс) = на /. */
function LongPressBack({ backUrl }: { backUrl: string }) {
  const nav = useNavigate();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longFired = useRef(false);

  const start = () => {
    longFired.current = false;
    timerRef.current = setTimeout(() => {
      longFired.current = true;
      // лёгкий haptic-фидбек, где доступно
      try { (navigator as { vibrate?: (n: number) => void }).vibrate?.(15); } catch { /* noop */ }
      nav("/");
    }, 500);
  };
  const cancel = () => { if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; } };
  const onClick = (e: React.MouseEvent) => {
    if (longFired.current) { e.preventDefault(); return; }
    e.preventDefault();
    nav(backUrl);
  };

  return (
    <a
      href={backUrl}
      className="ph-back"
      aria-label="Назад (удержать — на главную)"
      onClick={onClick}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </a>
  );
}

function PhotoHero({
  product, backUrl, onTryAR, onInquiry, similar,
  aiState, aiRec, onAiDesigner, onAiReset,
  colorHex, onColor, sellerColors,
}: {
  product: Product; backUrl: string; onTryAR: () => void; onInquiry: () => void; similar: Product[];
  aiState: "idle" | "thinking" | "done";
  aiRec: AiRecommendation | null;
  onAiDesigner: () => void;
  onAiReset: () => void;
  colorHex: string | null;
  onColor: (hex: string | null) => void;
  sellerColors: ProductColorRow[];
}) {
  const photo = product.thumbnail_url || artForCategory(product.category).hero;
  const [shared, setShared] = useState(false);
  // Nano Banana — фотореалистичная перекраска. recolorImg показывается вместо
  // оригинального фото; recoloring = идёт «проявка».
  const [recolorImg, setRecolorImg] = useState<string | null>(null);
  const [recoloring, setRecoloring] = useState(false);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const recolorSeq = useRef(0);

  const chooseColor = async (hex: string, label: string) => {
    onColor(hex);                 // 3D-tint для AR
    setActiveLabel(label);
    const seq = ++recolorSeq.current;
    setRecoloring(true);
    try {
      const r = await recolorProduct(product.id, label);
      if (seq === recolorSeq.current) setRecolorImg(r.image_url);
    } catch (e) {
      if (seq === recolorSeq.current) {
        setRecolorImg(null);
        toast.info(isApiError(e) ? e.message : "Не удалось перекрасить — попробуйте другой цвет");
      }
    } finally {
      if (seq === recolorSeq.current) setRecoloring(false);
    }
  };
  const resetColor = () => {
    onColor(null); setActiveLabel(null); setRecolorImg(null);
    recolorSeq.current++; setRecoloring(false);
  };
  const onShare = async () => {
    const url = window.location.origin + `/model/${product.id}`;
    const payload = {
      title: product.name,
      text: `Смотри: «${product.name}». Можно примерить у себя дома прямо в браузере — ARdesign.by`,
      url,
    };
    try {
      if (navigator.share && navigator.canShare?.(payload)) {
        await navigator.share(payload);
      } else {
        await navigator.clipboard.writeText(url);
      }
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    } catch { /* user cancelled */ }
  };
  // Build the color list once — reused in both desktop wrap and mobile rail.
  const colorList = (sellerColors.length > 0
    ? sellerColors.map(c => ({ id: String(c.id), label: c.name + (c.ral_code ? ` · RAL ${c.ral_code}` : ""), hex: c.hex }))
    : PREVIEW_COLORS
  );

  return (
    <div className="ph-hero">
      {/* ── Top bar: back | название (centered) | share ── */}
      <div className="ph-topbar">
        {/* Short-tap → назад в категорию. Long-press (>500мс) → на главную.
            Полезно когда юзер далеко ушёл по каталогу и не хочет жать back много раз. */}
        <LongPressBack backUrl={backUrl} />

        {/* По фидбеку: «В комнату» и «AI Дизайн» из верхней панели убраны.
            В центре — название товара (h1 для SEO/a11y). */}
        <h1 className="ph-topbar-title" title={product.name}>{product.name}</h1>

        <button className="ph-share" onClick={onShare} aria-label="Поделиться">
          {shared ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
          )}
        </button>
      </div>

      {/* ── Product card area ── */}
      <div className="ph-card-area">
        {/* Mobile-only vertical color rail on the left edge of the card */}
        <div className="ph-mobile-color-rail" role="group" aria-label="Цвет модели">
          <span className="ph-mobile-color-label" aria-hidden>ЦВЕТ</span>
          <button
            type="button"
            className={`ph-color-chip ph-color-chip--reset ${colorHex === null ? "ph-color-chip--on" : ""}`}
            onClick={resetColor}
            title="Оригинал"
            aria-label="Оригинальный цвет"
            aria-pressed={colorHex === null}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
          </button>
          {colorList.map(c => (
            <button
              key={c.id}
              type="button"
              className={`ph-color-chip ${colorHex === c.hex ? "ph-color-chip--on" : ""}`}
              style={{ background: c.hex }}
              onClick={() => chooseColor(c.hex, c.label)}
              title={c.label}
              aria-label={c.label}
              aria-pressed={colorHex === c.hex}
              disabled={recoloring}
            />
          ))}
        </div>

        <div className="ph-photo-wrap">
          {/* Десктоп: размытая копия фото заполняет широкую сцену, а само фото
              стоит целиком по центру — портрет двери не режется в «ленту». */}
          <img src={recolorImg || photo} alt="" aria-hidden className="ph-photo-backdrop" />
          <img
            key={recolorImg || photo}
            src={recolorImg || photo}
            alt={product.name}
            // LCP-элемент страницы товара → грузить раньше остальных картинок.
            fetchPriority="high"
            className={`ph-photo ${recolorImg ? "ph-photo--developed" : ""}`}
            onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
          />
          {/* «Проявка» — медленное появление вместо спиннера (quiet-luxury). */}
          {recoloring && (
            <div className="ph-develop" aria-live="polite">
              <span className="ph-develop-ring" aria-hidden />
              <span className="ph-develop-text">Подбираю «{activeLabel}»…</span>
            </div>
          )}
          {recolorImg && !recoloring && <span className="ph-develop-badge">AI-фото</span>}
        </div>

        {/* Similar products row — at the bottom edge of the card on mobile */}
        {similar.length > 0 && (
          <div className="ph-card-similar" role="region" aria-label="Похожие модели">
            <div className="ph-rail-track">
              {similar.slice(0, 8).map(s => {
                const sphoto = s.thumbnail_url || artForCategory(s.category).hero;
                return (
                  <Link
                    key={s.id}
                    to={`/model/${s.id}`}
                    className="ph-rail-chip"
                    aria-label={`Примерить «${s.name}»`}
                    title={s.name}
                  >
                    <img src={sphoto} alt="" className="ph-rail-thumb" />
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="ph-info">
        {/* Имя товара теперь в верхней панели (h1) — дубль ниже убран. */}

        {/* Цвет — swatch-ряд (desktop / tablets). Hidden on mobile where the
            vertical rail handles color selection inside the card area. */}
        <div className="ph-colors-wrap ph-colors-wrap--desktop">
          <div className="ph-colors" role="group" aria-label="Цвет модели">
            <button
              type="button"
              className={`ph-color-chip ph-color-chip--reset ${colorHex === null ? "ph-color-chip--on" : ""}`}
              onClick={resetColor}
              title="Оригинал"
              aria-label="Оригинальный цвет"
              aria-pressed={colorHex === null}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
            </button>
            {/* Если продавец указал свои цвета (RAL и т.п.) — используем их,
                иначе fallback к универсальной палитре PREVIEW_COLORS. */}
            {colorList.map(c => (
              <button
                key={c.id}
                type="button"
                className={`ph-color-chip ${colorHex === c.hex ? "ph-color-chip--on" : ""}`}
                style={{ background: c.hex }}
                onClick={() => chooseColor(c.hex, c.label)}
                title={c.label}
                aria-label={c.label}
                aria-pressed={colorHex === c.hex}
                disabled={recoloring}
              />
            ))}
          </div>
          <p className="ph-color-current">
            {!activeLabel
              ? <>Выберите цвет — покажу ваш товар в нём</>
              : recoloring
                ? <>Подбираю «{activeLabel}»…</>
                : recolorImg
                  ? <>Цвет: <strong>{activeLabel}</strong> — фото + примерка в AR</>
                  : <>Цвет: <strong>{activeLabel}</strong> · применится при примерке</>}
          </p>
        </div>

        {/* Similar products rail — desktop / non-mobile view below the info */}
        {similar.length > 0 && (
          <div className="ph-rail ph-rail--desktop" role="region" aria-label="Похожие модели — выберите чтобы примерить">
            <span className="ph-rail-hint" aria-hidden>Похожие — выберите следующую</span>
            <div className="ph-rail-track">
              {similar.slice(0, 8).map(s => {
                const sphoto = s.thumbnail_url || artForCategory(s.category).hero;
                return (
                  <Link
                    key={s.id}
                    to={`/model/${s.id}`}
                    className="ph-rail-chip"
                    aria-label={`Примерить «${s.name}»`}
                    title={s.name}
                  >
                    <img src={sphoto} alt="" className="ph-rail-thumb" />
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Габариты + путь к продавцу. Раньше InquiryModal рендерился, но его
            НИКТО не открывал (setSheet("inquiry") не вызывался) — у покупателя
            не было способа связаться с продавцом со страницы товара. Цена — по
            решению основателя только через заявку продавцу, не цифрой. */}
        <div className="ph-spec">
          {product.width_mm > 0 && product.height_mm > 0 && (
            <span className="ph-spec-dims" title="Габариты: ширина × высота × глубина">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 8.5 8.5 3 21 15.5 15.5 21Z" /><path d="M7 9.5 8.5 11M10 6.5 12 8.5M13 9.5 14.5 11M9.5 13 11 14.5" />
              </svg>
              {product.width_mm} × {product.height_mm}{product.depth_mm > 0 ? ` × ${product.depth_mm}` : ""} мм
            </span>
          )}
          <button type="button" className="ph-inquiry" onClick={onInquiry}>
            Узнать цену и наличие
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
          </button>
        </div>

        <div className="ph-cta-row">
          <button className="ph-cta-primary" onClick={onTryAR}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Примерить
          </button>
          {/* AI-дизайнер вернули (фидбек) — но компактной кнопкой рядом с CTA,
              а не громоздкой пилюлей в шапке. */}
          <button
            type="button"
            className={`ph-ai-mini ${aiState === "thinking" ? "ph-ai-mini--loading" : ""}`}
            onClick={onAiDesigner}
            disabled={aiState === "thinking"}
            aria-label="AI-дизайнер"
          >
            {aiState === "thinking"
              ? <span className="ph-ai-spinner" aria-hidden />
              : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v3M12 18v3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M3 12h3M18 12h3M5.2 18.8l2.1-2.1M16.7 7.3l2.1-2.1" />
                  <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />
                </svg>}
            <span>AI-дизайнер</span>
          </button>
        </div>

        {/* AI-дизайнер: результат — текст-совет + Nano Banana фото (когда придёт). */}
        {aiState === "done" && aiRec && (
          <div className="ph-ai-card" role="status">
            <button className="ph-ai-close" onClick={onAiReset} aria-label="Закрыть">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
            <p className="ph-ai-style">Стиль: <strong>{aiRec.style}</strong></p>
            {aiRec.tip && <p className="ph-ai-tip">{aiRec.tip}</p>}
            <p className="ph-ai-label">Подходящие цвета:</p>
            <div className="ph-ai-colors">
              {aiRec.colors.map(c => <span key={c} className="ph-ai-chip">{c}</span>)}
            </div>
            {/* Nano Banana: undefined = ещё ждём, "" = окончательный отказ,
                строка = готовая картинка. */}
            {aiRec.recolor_image_url === undefined && (
              <p className="ph-ai-pic-pending">
                <span className="ph-ai-spinner" aria-hidden /> Подбираю фото товара в этом стиле…
              </p>
            )}
            {aiRec.recolor_image_url && (
              <div className="ph-ai-pic">
                <img src={aiRec.recolor_image_url} alt={`Товар в стиле «${aiRec.style}»`} />
                <span className="ph-ai-pic-badge">AI-фото · {aiRec.colors[0]}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ModelPage() {
  const { id, sellerSlug } = useParams<{ id: string; sellerSlug?: string }>();
  const [searchParams] = useSearchParams();
  const ref = sellerSlug ?? searchParams.get("ref") ?? undefined;
  const autoAr = searchParams.get("ar") === "1";
  const isReferral = Boolean(sellerSlug);
  const navigate = useNavigate();
  const viewerRef = useRef<ModelViewerElement | null>(null);
  const arProxyRef = useRef<HTMLButtonElement | null>(null);
  // Photo-first landing flow: show the still photo + CTAs before mounting the
  const [product, setProduct] = useState<Product | null>(null);
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [loading, setLoading] = useState(true);
  const [similarProducts, setSimilarProducts] = useState<Product[]>([]);
  // Three bottom-sheet modals are mutually exclusive in UX — collapse into one enum.
  type Sheet = "measure" | "inquiry" | "material-facts" | null;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  // Окна вешаются на стену; остальное (двери, мебель, ворота) ставится на пол.
  const arPlacement: "floor" | "wall" = product?.category === "windows" ? "wall" : "floor";
  // Buyer-selected tint (null = original GLB colour). Persists for the AR
  // session — propagated into the model-viewer scene graph by useModelTint.
  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [productColors, setProductColors] = useState<ProductColorRow[]>([]);
  const [customize, setCustomize] = useState<CustomizeState>(DEFAULT_CUSTOMIZE);
  // Re-enabled — the real cause was auto-firing AR globally blocking Scene
  // Viewer, not these hooks. Colour picker needs the tint.
  useModelTint(viewerRef, selectedHex);
  useModelDoubleSide(viewerRef);

  const {
    arStatus, arWasPlaced, arSupported, arStarted, arLoading,
    showPaywall, setShowPaywall,
    showConfetti, setShowConfetti,
    showScanHint,
    arFailed, dismissArFailed, arFailReason,
    handleArStart, arReturnTick,
  } = useArSession(product, viewerRef, isReferral, arProxyRef);

  // Возврат из нативной AR → шит «Узнать цену» (каждый раз: каждая примерка —
  // осознанное действие покупателя, это не навязчивый поп-ап).
  const [arReturnOpen, setArReturnOpen] = useState(false);
  useEffect(() => {
    if (arReturnTick > 0) {
      setArReturnOpen(true);
      // Scene Viewer (Android) не шлёт object-placed — возврат из AR после
      // ≥1.5 с считаем примеркой. Дубль с object-placed сервер схлопнет.
      if (product) { metrica.arReturnShown(product.id); trackFunnelStep(product.id, "placed"); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arReturnTick]);

  const { aiState, setAiState, aiRec, handleAiDesigner } = useAiDesigner();
  const { t } = useLocale();
  // Desktop = нет тач-экрана и не мобильный UA. На десктопе примерка физически
  // невозможна (нужна камера телефона) → показываем QR вместо «другой телефон».
  const isDesktop = typeof navigator !== "undefined"
    && !/android|iphone|ipad|ipod/i.test(navigator.userAgent)
    && !("ontouchend" in document);
  const [qrUrl, setQrUrl] = useState<string>("");
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [modelErrInfo, setModelErrInfo] = useState("");

  // Track 3D load so the viewer never sits as a blank box.
  // Use POLLING on `el.loaded` rather than the "load" event: model-viewer can
  // fire the event before our listener attaches (race), and useArSession
  // re-creates listeners when `product` changes, widening the gap. On /ar-test
  // there's no surrounding effect churn so events arrive in time; on the
  // product page they were getting dropped → modelReady stayed false →
  // canActivateAR=false → AR fallback. Polling is bullet-proof against this.
  // Desktop QR — генерируем картинку для текущего URL, когда показываем оверлей.
  // qrcode импортируем динамически, чтобы не тащить либу в основной бандл.
  useEffect(() => {
    if (!arFailed || !isDesktop || qrUrl) return;
    let alive = true;
    import("qrcode").then(QR => {
      QR.toDataURL(window.location.href, { width: 220, margin: 1, color: { dark: "#0b0e18", light: "#ffffff" } })
        .then(url => { if (alive) setQrUrl(url); })
        .catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, [arFailed, isDesktop, qrUrl]);

  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    setModelReady(false); setModelError(false); setModelErrInfo("");
    let cancelled = false;
    let retried = false;
    let pollDeadline = Date.now() + 30_000; // 30s budget — generous on slow networks
    const tick = () => {
      if (cancelled) return;
      if ((el as unknown as { loaded?: boolean }).loaded) { setModelReady(true); return; }
      if (Date.now() > pollDeadline) {
        if (!retried && product?.model_url && !product.model_url.startsWith("pending:")) {
          retried = true;
          const sep = product.model_url.includes("?") ? "&" : "?";
          el.setAttribute("src", `${product.model_url}${sep}r=${Date.now()}`);
          pollDeadline = Date.now() + 30_000;
        } else {
          setModelError(true);
          setModelErrInfo("loadtimeout");
          return;
        }
      }
      window.setTimeout(tick, 200);
    };
    tick();
    // Still listen to "error" — fast-fail rather than waiting for the timeout.
    const onErr = (e: Event) => {
      const d = (e as CustomEvent<{ type?: string; sourceError?: { message?: string } }>).detail;
      if (d?.type === "webglcontextlost") return;
      if (!retried && product?.model_url && !product.model_url.startsWith("pending:")) {
        retried = true;
        const sep = product.model_url.includes("?") ? "&" : "?";
        el.setAttribute("src", `${product.model_url}${sep}r=${Date.now()}`);
        return;
      }
      setModelError(true);
      setModelErrInfo(d?.type || d?.sourceError?.message || "loadfailure");
    };
    el.addEventListener("error", onErr);
    return () => { cancelled = true; el.removeEventListener("error", onErr); };
  }, [product?.model_url]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProduct(id, ref)
      .then(data => { setProduct(data.product); setDiscount(data.discount); setLoading(false); })
      .catch(() => navigate("/", { replace: true }));
  }, [id, ref, navigate]);

  useEffect(() => {
    if (!product) return;
    metrica.productView(product.id, product.category);
    trackFunnelStep(product.id, "view");
    let alive = true;
    getSimilarProducts(product.id).then(r => { if (alive) setSimilarProducts(r); }).catch(() => {});
    // Load seller-defined colour palette; fall back to RAL-only inside ColorPicker.
    getProductColors(product.id).then(r => { if (alive) setProductColors(r); }).catch(() => {});
    return () => { alive = false; };
  }, [product?.id]);

  // Stamp the category into the "tried" streak the moment AR actually places.
  // Drives the gamified next-category nudge — buyer-visible reward for trying.
  // Then check if the new tried-count crossed an achievement threshold; if so,
  // pop the badge toast exactly once per badge (popNewlyEarned manages the seen
  // set in localStorage so reloads don't re-fire).
  const [newBadge, setNewBadge] = useState<Badge | null>(null);
  useEffect(() => {
    if (!arWasPlaced || !product?.category) return;
    trackFunnelStep(product.id, "placed");
    markCategoryTried(product.category);
    // Defer one tick so popNewlyEarned reads the freshly-written streak.
    const id = window.setTimeout(() => {
      const fresh = popNewlyEarned();
      if (fresh) setNewBadge(fresh);
    }, 50);
    return () => window.clearTimeout(id);
  }, [arWasPlaced, product?.category]);

  // Auto-start AR if ?ar=1 — only once the model is actually loaded and AR is
  // available (mobile). On desktop the sheet's QR panel guides to the phone.
  const autoArFired = useRef(false);
  useEffect(() => {
    if (autoAr && product && !loading && arSupported !== false && modelReady && !autoArFired.current) {
      autoArFired.current = true;
      handleArStart();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAr, product, loading, arSupported, modelReady]);

  if (loading || !product) {
    return (
      <div className="page model-page model-skeleton">
        <div className="model-skeleton-viewer" />
        <div className="model-skeleton-sheet">
          <div className="skeleton model-skeleton-title" />
          <div className="skeleton model-skeleton-price" />
          <div className="skeleton model-skeleton-dims" />
          <div className="skeleton model-skeleton-btn" />
          <div className="skeleton model-skeleton-btn2" />
        </div>
      </div>
    );
  }

  const backUrl = `/${product.category}`;
  const inAr = arStatus === "scanning" || arStatus === "placed";

  return (
    <main className="page model-page">
      <MetaTags
        title={product.name}
        description={`${product.name} — примерьте в AR у себя дома, без приложений. ARdesign — WebAR примерка в браузере.`}
        // Dynamic OG card with name + dims + price; falls back gracefully on
        // platforms that strip SVG (VK/TG) until we ship Sharp+R2 PNG cache.
        image={`https://ardesign.by/og/product/${product.id}.svg`}
        url={`https://ardesign.by/model/${product.id}`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: product.description,
          image: product.thumbnail_url ?? "https://ardesign.by/og-image.jpg",
          sku: `ARD-${product.id}`,
          // Реальная категория (раньше всё, кроме входных, размечалось как
          // «Межкомнатные двери» — включая мебель и свет). Offer — только при
          // цене > 0, без «InStock» и без «продавец ARdesign»: площадка не
          // продавец и не знает наличия.
          category: CATEGORY_LABELS[product.category] ?? product.category,
          brand: product.manufacturer_name ? { "@type": "Brand", name: product.manufacturer_name } : undefined,
          offers: product.price > 0 ? {
            "@type": "Offer",
            url: `https://ardesign.by/model/${product.id}`,
            priceCurrency: "BYN",
            price: product.price,
          } : undefined,
          additionalProperty: [
            { "@type": "PropertyValue", name: "Ширина", value: `${product.width_mm} мм` },
            { "@type": "PropertyValue", name: "Высота", value: `${product.height_mm} мм` },
            { "@type": "PropertyValue", name: "Глубина", value: `${product.depth_mm} мм` },
          ],
        }}
      />

      {/* PhotoHero overlay REMOVED (founder, ar-mv-48). Viewer is mounted from
          page load (kept from the 43-build AR saga — that's what stops Scene
          Viewer's isSceneViewerBlocked from latching) and the buyer lands
          directly on the viewer + single "Примерить в моей комнате" CTA. */}

      {/* PhotoHero is the visible product page. The <model-viewer> below stays
          MOUNTED OFFSCREEN — that's what kept the AR saga alive for 45 builds
          (mounted-since-load means model-viewer's isSceneViewerBlocked never
          latches, and bypass intent reads el.src directly). */}
      {!inAr && (
        <PhotoHero
          product={product}
          backUrl={backUrl}
          onTryAR={handleArStart}
          onInquiry={() => setSheet("inquiry")}
          similar={similarProducts}
          aiState={aiState}
          aiRec={aiRec}
          onAiDesigner={() => handleAiDesigner(product.name, product.category, undefined, product.id)}
          onAiReset={() => setAiState("idle")}
          colorHex={selectedHex}
          onColor={setSelectedHex}
          sellerColors={productColors}
        />
      )}

      {/* Offscreen viewer host — invisible but in DOM. */}
      <div className="model-viewer-fill" style={{ position: "absolute", left: "-99999px", width: "1px", height: "1px", overflow: "hidden", pointerEvents: "none" }} aria-hidden>
        {product.model_url?.startsWith("pending:") && (
          <div className="model-pending-overlay">
            <div className="model-pending-spinner" />
            <p className="model-pending-title">Товар готовится к примерке</p>
            <p className="model-pending-sub">Обычно занимает 1–2 минуты. Обновите страницу чуть позже.</p>
          </div>
        )}
        {/* Production attributes restored — the root cause was never the
            attributes (it was auto-firing AR globally blocking Scene Viewer).
            scene-viewer first so the synchronous UA check resolves arMode
            without waiting on the async WebXR probe that hangs on Xiaomi. */}
        <model-viewer
          ref={viewerRef}
          id="ar-viewer"
          src={product.model_url?.startsWith("pending:") ? undefined : rev(product.model_url)}
          // ios-src НЕ задаём: model-viewer сам собирает USDZ в Safari из GLB
          // (с текстурами). Серверный конвертер (three.js в Node) терял ВСЕ
          // текстуры — на iPhone модели были серыми; плюс новые товары не
          // имели USDZ до следующего деплоя.
          ar=""
          ar-modes="scene-viewer quick-look webxr"
          // ar-scale="fixed" — модель в AR появляется в реальную величину
          // (по размерам, зашитым в GLB), пользователь не может растянуть
          // жестом. Решает фидбек «размер в AR не совпадает с реальным».
          ar-scale="fixed"
          ar-placement={arPlacement}
          camera-controls=""
          touch-action="pan-y"
          loading="eager"
          reveal="auto"
          auto-rotate=""
          auto-rotate-delay="0"
          rotation-per-second="22deg"
          interaction-prompt="none"
          environment-image="neutral"
          skybox-image=""
          exposure="1.0"
          shadow-intensity="1.5"
          shadow-softness="0.8"
          tone-mapping="aces"
          style={{ width: "100%", height: "60vh", minHeight: 360, backgroundColor: "#0b0e18" }}
        />

        {!modelReady && !modelError && !product.model_url?.startsWith("pending:") && (
          <div className="model-loading-overlay" aria-hidden>
            <div className="model-loading-spinner" />
            <p className="model-loading-text">Готовим к примерке…</p>
          </div>
        )}
        {modelError && (
          <div className="model-loading-overlay">
            {product.thumbnail_url
              ? <img src={product.thumbnail_url} alt={product.name} className="model-err-thumb" />
              : <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5M21 7l-9 4.5M12 11.5V21.5" /></svg>}
            <p className="model-loading-text">Превью пока недоступно — можно заказать по кнопке ниже</p>
            <button
              className="model-retry-btn"
              onClick={() => {
                const el = viewerRef.current;
                if (!el || !product.model_url) return;
                setModelError(false); setModelErrInfo("");
                el.setAttribute("src", `${product.model_url}${product.model_url.includes("?") ? "&" : "?"}r=${Date.now()}`);
              }}
            >Повторить</button>
            {modelErrInfo && <p className="model-err-code">{modelErrInfo}</p>}
          </div>
        )}

        {/* Honest fallback: Scene Viewer не отрисовал AR (краш Google app на
            Xiaomi/MIUI, нет ARCore, etc). Не извиняемся — переводим внимание
            на 3D-модель прямо на странице, она уже есть. */}
        {arFailed && (
          <div className="ar-failed-overlay" role="dialog" aria-modal="true">
            <div className="ar-failed-card">
              {isDesktop ? (
                <>
                  {/* Desktop: примерка нужна на телефоне → даём QR-код. */}
                  <h3 className="ar-failed-title">Откройте на телефоне</h3>
                  <p className="ar-failed-sub">
                    Наведите камеру телефона на QR-код — примерка откроется
                    у вас дома за пару секунд.
                  </p>
                  <div className="ar-qr-box">
                    {qrUrl
                      ? <img src={qrUrl} alt="QR-код для открытия на телефоне" className="ar-qr-img" width={200} height={200} />
                      : <div className="ar-qr-skeleton" aria-hidden="true" />}
                  </div>
                  <div className="ar-failed-actions">
                    <button className="ar-failed-btn ar-failed-btn--primary" onClick={dismissArFailed}>
                      Понятно
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="ar-failed-icon">
                    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.27 6.96 8.73 5.05 8.73-5.05"/><path d="M12 22.08V12"/>
                    </svg>
                  </div>
                  {/* Buyer-facing copy ONLY — zero tech jargon (master-prompt rule).
                      The buyer never learns about AR/3D/ARCore/MIUI/GLB. */}
                  <h3 className="ar-failed-title">На этом телефоне примерка не открывается</h3>
                  <p className="ar-failed-sub">
                    Откройте сайт на другом смартфоне — большинство современных
                    Android и iPhone поддерживают примерку у себя дома.
                  </p>
                  <div className="ar-failed-actions">
                    <button className="ar-failed-btn ar-failed-btn--primary" onClick={dismissArFailed}>
                      Понятно
                    </button>
                  </div>
                </>
              )}
              {/* Build stamp kept ONLY when ?debug=1 — invisible to real buyers. */}
              {searchParams.get("debug") === "1" && (
                <p style={{ marginTop: 14, fontSize: 11, lineHeight: 1.4, color: "rgba(245,247,252,.4)", fontFamily: "monospace", wordBreak: "break-word" }}>
                  build={PAGE_BUILD}{arFailReason ? ` · ${arFailReason}` : ""}
                </p>
              )}
            </div>
          </div>
        )}

        {arStatus === "scanning" && (
          <ArOnboarding visible={true} onDismiss={() => {}} />
        )}

        {arStatus === "scanning" && (
          <div className="ar-scan-overlay">
            <div className="ar-scan-ring" />
            {/* Phone tilt icon */}
            <svg className="ar-scan-phone" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="10" y="2" width="16" height="28" rx="4" stroke="white" strokeWidth="2.2" fill="none" />
              <circle cx="18" cy="26" r="2" fill="white" fillOpacity=".7" />
            </svg>
            <div className={`ar-scan-badge ${showScanHint ? "ar-scan-badge--hint" : ""}`}>
              <span className="ar-scan-hint">
                {showScanHint
                  ? "Поверхность не найдена"
                  : arPlacement === "wall" ? t("product.ar_scan_wall") : t("product.ar_scan_floor")}
              </span>
              <span className="ar-scan-sub">
                {showScanHint
                  ? "Отойдите от объектов, медленно наведите камеру на пол при хорошем освещении"
                  : t("product.ar_scan_sub")}
              </span>
            </div>
          </div>
        )}

        {/* Reset placement button — fixes pain point #10: no undo/reset */}
        {arStatus === "placed" && (
          <button
            className="ar-reset-btn"
            onClick={() => viewerRef.current?.activateAR()}
            aria-label={t("product.ar_reset")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            {t("product.ar_reset")}
          </button>
        )}

        {/* Share button — viral loop: user shares AR screenshot with friends */}
        {arStatus === "placed" && (
          <button
            className="ar-share-fab"
            aria-label="Поделиться"
            onClick={async () => {
              const shareData: ShareData = {
                title: `${product?.name} — примерь у себя дома`,
                text: `Смотри как выглядит "${product?.name}" у меня в комнате! Примерь сам — без приложения.`,
                url: window.location.href,
              };
              if (navigator.canShare?.(shareData)) {
                try { await navigator.share(shareData); } catch { /* cancelled */ }
              } else {
                await navigator.clipboard.writeText(window.location.href).catch(() => {});
                import("../hooks/useToast").then(({ toast }) => toast.info("Ссылка скопирована!"));
              }
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            <span>Поделиться</span>
          </button>
        )}

        {/* Бейдж «реальный размер» поверх AR — даже если пользователь
            растянул жестом, истинные габариты видны (фидбек: «изменяют размер
            жестами больше/меньше»). ar-scale="fixed" уже стоит, бейдж —
            страховочное напоминание. */}
        {/* AR-бейдж «реальный размер». Если у товара не заданы габариты
            (старые загрузки до добавления полей Ш/В/Г) — fallback на
            разумные дефолты по категории. Лучше показать ориентир, чем
            ничего. */}
        {arStatus === "placed" && (() => {
          const FALLBACK: Record<string, [number, number, number]> = {
            entrance:  [900, 2050, 80],
            interior:  [800, 2000, 40],
            furniture: [2000, 850, 900],
            bedroom:   [1600, 700, 2000],
            office:    [1400, 750, 700],
            outdoor:   [1800, 800, 800],
            decor:     [400,  600, 300],
          };
          const fb = FALLBACK[product.category] ?? [800, 1000, 400];
          const w = product.width_mm  || fb[0];
          const h = product.height_mm || fb[1];
          const d = product.depth_mm  || fb[2];
          return (
            <div className="ar-size-badge" aria-live="polite">
              <span className="ar-size-badge-dot" />
              Реальный размер · {Math.round(w/10)}×{Math.round(h/10)}{d ? `×${Math.round(d/10)}` : ""} см
            </div>
          );
        })()}

        <ArOverlay viewerRef={viewerRef} visible={arStatus === "placed"} />
      </div>

      {isReferral && !inAr && (
        <div className="seller-ref-banner">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          <span>{t("product.recommended")} <strong>{sellerName(sellerSlug!)}</strong></span>
          <span className="seller-ref-free">{t("product.ar_free")}</span>
        </div>
      )}

      {/* Colour palette removed from the first view — founder decision:
          tap product → straight to try-on, zero intermediate controls.
          (Tint feature still lives in useModelTint; can resurface inside the
          AR-placed bar later as an "earned" control.) */}

      {/* ModelSheet REMOVED — PhotoHero is the product page now and carries
          the only CTA. Sheet was a duplicate "name + button" panel under the
          (now offscreen) viewer. */}

      <ArPlacedBar
        product={product}
        sellerSlug={sellerSlug}
        similarProducts={similarProducts}
        arStatus={arStatus}
        aiState={aiState}
        setAiState={setAiState}
        aiRec={aiRec}
        onAiDesigner={() => handleAiDesigner(product.name, product.category, undefined, product.id)}
        viewerRef={viewerRef}
      />

      {arWasPlaced && !inAr && (
        <div style={{ padding: "12px 20px 0", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <ShareBonus productName={product.name} productId={product.id} />
          {/* Channel-specific deep links — pre-filled copy per platform, fires
              metrica.share(channel) so we know which channels actually drive
              virality (vs generic navigator.share which is opaque). */}
          <SocialShareMenu productName={product.name} productId={product.id} />
          {/* Save to a named room — Pinterest pattern, drives return visits
              and turns the catalog into a moodboard composer. */}
          <SaveToRoomBtn productId={product.id} productName={product.name} />
        </div>
      )}

      {/* "Подходит к твоему интерьеру" — Master-Prompt 2 priority #3.
          Shown on the product page whenever NOT in AR — not gated on
          arWasPlaced, because Scene Viewer (the founder's Xiaomi path) never
          flips that flag, so recommendations would otherwise never appear. */}
      {!inAr && (
        <SuitsYourInterior products={similarProducts} categoryHint={product.category} />
      )}

      {/* Achievements ribbon — Master-Prompt 2 priority #4. Three pills
          (earned + locked) so the buyer always knows the next milestone. */}
      {arWasPlaced && !inAr && <AchievementRibbon />}

      {/* Game-style "what's next?" — visible only after a real AR placement.
          Streak dots + next-category card make the catalog feel like a small
          quest the buyer wants to finish (and come back to). */}
      <CategoryNextNudge currentCategory={product.category} visible={arWasPlaced && !inAr} />

      {/* One-shot unlock toast — fires the moment a new badge crosses its
          streak threshold. popNewlyEarned() ensures each badge fires once
          for the buyer's lifetime on this device. */}
      <AchievementToast badge={newBadge} onDismiss={() => setNewBadge(null)} />

      {!inAr && showBeforeAfter && (
        <div className="model-ba-wrap">
          <BeforeAfter
            modelUrl={product.model_url}
            thumbnail={product.thumbnail_url}
            productName={product.name}
          />
        </div>
      )}

      <ArPushNudge arPlaced={arWasPlaced} productName={product.name} />
      <AhaMoment visible={arWasPlaced} />

      {showConfetti && <ArConfetti onDone={() => setShowConfetti(false)} />}
      {showPaywall && <PaywallModal onClose={() => setShowPaywall(false)} />}
      {sheet === "measure" && (
        <MeasurementGuide
          spec={{ width_mm: product.width_mm, height_mm: product.height_mm, depth_mm: product.depth_mm, name: product.name }}
          onClose={() => setSheet(null)}
        />
      )}
      {arReturnOpen && sheet !== "inquiry" && (
        <ArReturnSheet
          product={product}
          onInquiry={() => { metrica.arReturnInquiry(product.id); setArReturnOpen(false); setSheet("inquiry"); }}
          onRetry={() => { setArReturnOpen(false); handleArStart(); }}
          onClose={() => setArReturnOpen(false)}
        />
      )}
      {sheet === "inquiry" && (
        <InquiryModal
          productId={product.id}
          productName={product.name}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "material-facts" && (
        <MaterialFactsSheet
          product={product}
          onClose={() => setSheet(null)}
        />
      )}
    </main>
  );
}
