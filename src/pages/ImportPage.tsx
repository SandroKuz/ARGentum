/**
 * ImportPage v2 — premium import wizard (Apple Genius Bar + Stripe Atlas vibe).
 *
 * Дизайн: editorial-grade. Hero-eyebrow + display-heading (Outfit Black) +
 * 2 равнозначных «mode tiles» вместо тонкого tab-toggle. Каждый mode —
 * полный сегментированный flow с явным CTA. Generous space, coral accents.
 */
import { useState, useRef, type DragEvent } from "react";
import { Check, FileText } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { apiFetch, isApiError } from "../lib/api";
import { toast } from "../hooks/useToast";
import { ALL_CATEGORIES } from "../lib/categories";

type Mode = "url" | "csv";

interface UrlExtracted {
  suggested: true;
  source_url: string;
  name: string;
  price: number;
  category: string;
  image_url: string;
  description: string;
  width_mm: number | null;
  height_mm: number | null;
}

interface CsvJob { row: number; name: string; status: string; id?: number; error?: string }
interface CsvResult { queued: number; total: number; jobs: CsvJob[] }

export function ImportPage() {
  useAuthGuard(["seller","admin"]);
  const [params] = useSearchParams();
  const backTo = params.get("from") === "admin" ? "/admin" : "/dashboard";
  const [mode, setMode] = useState<Mode>("url");

  // URL flow
  const [urlInput, setUrlInput] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<UrlExtracted | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  // Catalog flow — массовый импорт всего раздела магазина
  const [catBusy, setCatBusy] = useState(false);
  const [catProgress, setCatProgress] = useState("");
  const [catProducts, setCatProducts] = useState<Array<{ source_url: string; name?: string; price?: number; image_url?: string; category?: string; error?: string }>>([]);
  const [catSelected, setCatSelected] = useState<Set<number>>(new Set());
  const [editCategory, setEditCategory] = useState("interior");
  const [creating, setCreating] = useState(false);

  const handleExtract = async () => {
    if (!urlInput.startsWith("http")) return;
    // Защита от частой ошибки: пользователь вставляет URL нашего сайта
    // (включая diag-эндпойнт /api/admin/diag/import) вместо URL товара
    // на сайте магазина. Парсер тогда читает наш HTML/JSON и ничего не
    // находит → fallback в AI → AI fail → непонятная ошибка.
    if (/(^|\/\/)(www\.)?ardesign\.by/i.test(urlInput)) {
      toast.error("Введите URL товара с сайта МАГАЗИНА (например steelline.by/...), а не наш сайт");
      return;
    }
    setExtracting(true); setExtracted(null);
    try {
      const data = await apiFetch<UrlExtracted>("/api/import/url", {
        method: "POST", body: JSON.stringify({ url: urlInput }),
      });
      setExtracted(data); setEditName(data.name); setEditPrice(String(data.price || ""));
      setEditCategory(data.category || "interior");
      toast.success("Данные о товаре получены");
    } catch (e) { toast.error((e as Error).message || "Не удалось извлечь данные"); }
    finally { setExtracting(false); }
  };

  const handleExtractCatalog = async () => {
    if (!urlInput.startsWith("http")) return;
    if (/(^|\/\/)(www\.)?ardesign\.by/i.test(urlInput)) {
      toast.error("Введите URL раздела магазина, не наш сайт");
      return;
    }
    setCatBusy(true); setCatProducts([]); setCatSelected(new Set()); setCatProgress("ищу товары…");
    try {
      const r = await apiFetch<{ extracted: number; total_links: number; failed: number; products: Array<{ source_url: string; name?: string; price?: number; image_url?: string; category?: string; error?: string }> }>(
        "/api/import/catalog", { method: "POST", body: JSON.stringify({ url: urlInput }) }
      );
      const good = r.products.filter(p => p.name && !p.error);
      setCatProducts(good);
      setCatSelected(new Set(good.map((_, i) => i))); // по умолчанию все выбраны
      setCatProgress("");
      if (good.length === 0 && r.total_links > 0) {
        // Найдены ссылки, но ни одного товара — обычно это страница
        // подкатегорий/фильтров (как steelline.by/vhodnye-dveri). Подсказка
        // что ввести: глубже на 1 уровень или прямо ссылку на товар.
        toast.error(`Найдено ${r.total_links} ссылок, но это разделы/фильтры (не товары). Откройте конкретную дверь на сайте магазина и вставьте её URL.`);
      } else if (good.length === 0) {
        toast.error("На странице не нашли ни одного товара. Дайте ссылку на раздел с карточками или одну дверь.");
      } else {
        toast.success(`Найдено ${good.length} товаров${r.total_links > good.length ? ` из ${r.total_links} ссылок` : ""}`);
      }
    } catch (e) {
      toast.error(isApiError(e) ? (e.body?.error as string) || e.message : "Не получилось");
      setCatProgress("");
    } finally { setCatBusy(false); }
  };

  const handleCreateCatalog = async () => {
    if (!catProducts.length) return;
    setCatBusy(true);
    let ok = 0; let fail = 0;
    try {
      for (let i = 0; i < catProducts.length; i++) {
        if (!catSelected.has(i)) continue;
        const p = catProducts[i];
        setCatProgress(`${ok + fail + 1} / ${catSelected.size}`);
        try {
          await apiFetch("/api/seller/products", {
            method: "POST",
            body: JSON.stringify({
              name: p.name, price: p.price || 0,
              category: p.category || "interior",
              model_url: p.image_url || "/models/placeholder.glb",
              thumbnail_url: p.image_url || null,
            }),
          });
          ok++;
        } catch { fail++; }
      }
      toast.success(`Залито ${ok}${fail ? `, ошибок ${fail}` : ""}`);
      setCatProducts([]); setCatSelected(new Set()); setUrlInput("");
    } finally { setCatBusy(false); setCatProgress(""); }
  };

  const handleCreateFromUrl = async () => {
    if (!extracted || !editName || !editPrice) return;
    setCreating(true);
    try {
      const result = await apiFetch<{ id: number }>("/api/seller/products", {
        method: "POST",
        body: JSON.stringify({
          name: editName, price: Number(editPrice), category: editCategory,
          model_url: extracted.image_url || "/models/placeholder.glb",
          thumbnail_url: extracted.image_url || null,
          width_mm: extracted.width_mm, height_mm: extracted.height_mm,
        }),
      });
      toast.success(`Товар #${result.id} создан. 3D-модель готовится.`);
      setExtracted(null); setUrlInput("");
    } catch (e) { toast.error((e as Error).message || "Ошибка создания товара"); }
    finally { setCreating(false); }
  };

  // CSV flow
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvCategory, setCsvCategory] = useState("interior");
  const [uploading, setUploading] = useState(false);
  const [csvResult, setCsvResult] = useState<CsvResult | null>(null);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.name.endsWith(".csv")) setCsvFile(file);
  };

  const handleCsvUpload = async () => {
    if (!csvFile) return;
    setUploading(true); setCsvResult(null);
    try {
      const form = new FormData();
      form.append("file", csvFile); form.append("category", csvCategory);
      const res = await apiFetch<CsvResult>("/api/import/csv", { method: "POST", body: form });
      setCsvResult(res);
      toast.success(`Импорт: ${res.queued} в очереди 3D, ${res.total} строк`);
    } catch (e) { toast.error((e as Error).message || "Ошибка импорта CSV"); }
    finally { setUploading(false); }
  };

  return (
    <div className="page dash-page seller-bright">
      <MetaTags title="Импорт каталога — ARdesign" description="Импортируйте товары из URL или CSV файла" />

      <header className="page-header">
        <Link to={backTo} className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Импорт каталога</h1>
        <div style={{ width: 44 }} />
      </header>

      <div className="page-body imp-body">
        {/* Editorial hero — eyebrow + display heading + lead */}
        <section className="imp-hero">
          <p className="imp-eyebrow">Импорт · Один товар или весь каталог</p>
          <h2 className="imp-display">Перенесите ваш каталог в&nbsp;ARdesign за&nbsp;минуту.</h2>
          <p className="imp-lead">
            Дайте ссылку — наша система извлечёт название, цену и фото автоматически. Или загрузите CSV — обработаем до&nbsp;50&nbsp;товаров разом.
          </p>
        </section>

        {/* Two equal-weight mode tiles (visual hierarchy, not tab-strip) */}
        <div className="imp-modes">
          <button
            className={`imp-mode ${mode === "url" ? "imp-mode--active" : ""}`}
            onClick={() => setMode("url")}
            aria-pressed={mode === "url"}
          >
            <span className="imp-mode-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.72" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.72-1.72" />
              </svg>
            </span>
            <span className="imp-mode-body">
              <span className="imp-mode-title">По ссылке</span>
              <span className="imp-mode-sub">Автоизвлечение из любой страницы товара</span>
            </span>
          </button>

          <button
            className={`imp-mode ${mode === "csv" ? "imp-mode--active" : ""}`}
            onClick={() => setMode("csv")}
            aria-pressed={mode === "csv"}
          >
            <span className="imp-mode-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="9" y1="14" x2="15" y2="14" />
                <line x1="9" y1="18" x2="13" y2="18" />
              </svg>
            </span>
            <span className="imp-mode-body">
              <span className="imp-mode-title">CSV файл</span>
              <span className="imp-mode-sub">До&nbsp;50 товаров массово</span>
            </span>
          </button>
        </div>

        {/* Active mode panel */}
        <section className="imp-panel">
          {mode === "url" && (
            <>
              <label className="imp-field">
                <span className="imp-field-label">Ссылка на товар</span>
                <div className="imp-url-row">
                  <input
                    className="imp-input imp-input--url"
                    type="url"
                    placeholder="https://porta-prima.ru/product/..."
                    value={urlInput}
                    onChange={e => setUrlInput(e.target.value)}
                  />
                  <button
                    className="imp-cta"
                    disabled={!urlInput.startsWith("http") || extracting || catBusy}
                    onClick={handleExtract}
                  >
                    {extracting ? "Анализирую…" : "Извлечь один товар"}
                  </button>
                  <button
                    className="imp-cta imp-cta--secondary"
                    disabled={!urlInput.startsWith("http") || extracting || catBusy}
                    onClick={handleExtractCatalog}
                    title="Дать ссылку на раздел магазина — извлечём все товары пачкой"
                  >
                    {catBusy ? `Раздел… ${catProgress}` : "Загрузить весь раздел"}
                  </button>
                </div>
                <span className="imp-field-hint">
                  Дайте ссылку на <b>страницу одного товара</b> (например <code>steelline.by/vhodnye-dveri/dver-atlantic-h-b-1-</code>), а не на нашу страницу импорта. Любой магазин — разберём за&nbsp;несколько секунд.
                </span>
              </label>

              {extracted && (
                <div className="imp-extracted">
                  <div className="imp-extracted-head">
                    <span className="imp-extracted-mark" aria-hidden><Check size={16} strokeWidth={2.4} aria-hidden="true" /></span>
                    <div>
                      <p className="imp-extracted-title">Данные готовы — проверьте</p>
                      <p className="imp-extracted-sub">Отредактируйте при необходимости и сохраните.</p>
                    </div>
                  </div>
                  {extracted.image_url && (
                    <img src={extracted.image_url} alt="" className="imp-extracted-thumb" />
                  )}
                  <div className="imp-extracted-grid">
                    <label className="imp-field">
                      <span className="imp-field-label">Название</span>
                      <input className="imp-input" value={editName} onChange={e => setEditName(e.target.value)} />
                    </label>
                    <label className="imp-field">
                      <span className="imp-field-label">Цена, BYN</span>
                      <input className="imp-input" type="number" value={editPrice} onChange={e => setEditPrice(e.target.value)} />
                    </label>
                    <label className="imp-field imp-field--full">
                      <span className="imp-field-label">Категория</span>
                      <div className="imp-select-wrap">
                        <select className="imp-input" value={editCategory} onChange={e => setEditCategory(e.target.value)}>
                          {ALL_CATEGORIES.map(c => (
                            <option key={c.slug} value={c.slug}>{c.ru}</option>
                          ))}
                        </select>
                        <svg className="imp-select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </div>
                    </label>
                  </div>
                  <button
                    className="imp-cta imp-cta--full"
                    disabled={!editName || !editPrice || creating}
                    onClick={handleCreateFromUrl}
                  >
                    {creating ? "Создаём товар…" : "Создать товар и запустить 3D"}
                  </button>
                </div>
              )}

              {/* Превью catalog-импорта: чекбоксы + кнопка «Залить выбранные».
                  Закрывает «дай ссылку на раздел → загрузи всё пачкой». */}
              {catProducts.length > 0 && (
                <div className="imp-catalog">
                  <div className="imp-catalog-head">
                    <p className="imp-catalog-title">Найдено {catProducts.length} товаров — выберите что залить</p>
                    <div className="imp-catalog-bulk">
                      <button className="imp-mini-link" onClick={() => setCatSelected(new Set(catProducts.map((_, i) => i)))}>Все</button>
                      <button className="imp-mini-link" onClick={() => setCatSelected(new Set())}>Ничего</button>
                    </div>
                  </div>
                  <div className="imp-catalog-grid">
                    {catProducts.map((p, i) => (
                      <label key={i} className={`imp-catalog-card ${catSelected.has(i) ? "imp-catalog-card--on" : ""}`}>
                        <input type="checkbox" checked={catSelected.has(i)} onChange={() => {
                          const ns = new Set(catSelected);
                          if (ns.has(i)) ns.delete(i); else ns.add(i);
                          setCatSelected(ns);
                        }} />
                        {p.image_url && <img src={p.image_url} alt="" className="imp-catalog-thumb" />}
                        <div className="imp-catalog-info">
                          <p className="imp-catalog-name">{p.name}</p>
                          <p className="imp-catalog-meta">{p.price ? `${p.price} BYN` : "—"} · {p.category}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                  <button className="imp-cta imp-cta--full" disabled={catBusy || catSelected.size === 0} onClick={handleCreateCatalog}>
                    {catBusy ? `Заливаю ${catProgress}` : `Залить ${catSelected.size} товаров`}
                  </button>
                </div>
              )}
            </>
          )}

          {mode === "csv" && (
            <>
              <a
                href="data:text/csv;charset=utf-8,name%2Cprice%2Cimage_url%2Ccategory%0AПорта%20Стальная%201%2C15000%2Chttps%3A%2F%2Fexample.com%2Fdoor.jpg%2Centrance"
                download="ardesign-import-template.csv"
                className="imp-tpl"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Скачать шаблон CSV
              </a>

              <div
                className={`imp-dropzone ${csvFile ? "imp-dropzone--ready" : ""}`}
                onClick={() => fileInputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={e => e.preventDefault()}
                role="button" tabIndex={0}
              >
                {csvFile ? (
                  <>
                    <div className="imp-dropzone-mark" aria-hidden><FileText size={32} strokeWidth={1.6} /></div>
                    <p className="imp-dropzone-title">{csvFile.name}</p>
                    <p className="imp-dropzone-sub">{(csvFile.size / 1024).toFixed(1)} КБ · нажмите для замены</p>
                  </>
                ) : (
                  <>
                    <div className="imp-dropzone-mark" aria-hidden>
                      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                    </div>
                    <p className="imp-dropzone-title">Перетащите CSV или нажмите</p>
                    <p className="imp-dropzone-sub">Колонки: name, price, image_url, category · до&nbsp;50&nbsp;строк</p>
                  </>
                )}
                <input ref={fileInputRef} type="file" accept=".csv,text/csv" style={{ display: "none" }}
                  onChange={e => { const f = e.target.files?.[0]; if (f) setCsvFile(f); }} />
              </div>

              <label className="imp-field">
                <span className="imp-field-label">Категория по умолчанию</span>
                <div className="imp-select-wrap">
                  <select className="imp-input" value={csvCategory} onChange={e => setCsvCategory(e.target.value)}>
                    {ALL_CATEGORIES.map(c => (
                      <option key={c.slug} value={c.slug}>{c.ru}</option>
                    ))}
                  </select>
                  <svg className="imp-select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </div>
              </label>

              <button className="imp-cta imp-cta--full" disabled={!csvFile || uploading} onClick={handleCsvUpload}>
                {uploading ? "Импортируем…" : "Импортировать"}
              </button>

              {csvResult && (
                <div className="imp-result">
                  <p className="imp-result-summary">
                    <span className="imp-result-mark" aria-hidden><Check size={14} strokeWidth={2.4} aria-hidden="true" /></span>
                    Обработано {csvResult.total} строк · <strong>{csvResult.queued}</strong> в очереди генерации 3D
                  </p>
                  <ul className="imp-result-list">
                    {csvResult.jobs.map((j, i) => (
                      <li key={i} className={`imp-result-row imp-result-row--${j.status.startsWith("skip") ? "skip" : j.status.startsWith("queue") ? "queued" : "done"}`}>
                        <span className="imp-result-rank">#{j.row}</span>
                        <span className="imp-result-name">{j.name}</span>
                        <span className="imp-result-status">{j.status}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
