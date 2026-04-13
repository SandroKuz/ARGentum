/**
 * ImportPage — two-in-one:
 *  1. URL Import: paste any product page URL → Gemini Vision extracts data → pre-fill form → create product
 *  2. Bulk CSV: upload CSV file → batch create up to 50 products with auto-Meshy queue
 */
import { useState, useRef, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { apiFetch } from "../lib/api";
import { toast } from "../hooks/useToast";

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

const CATEGORY_LABELS: Record<string, string> = {
  entrance: "Входные двери", interior: "Межкомнатные",
  furniture: "Мебель", lighting: "Освещение",
};

export function ImportPage() {
  useAuthGuard();
  const [mode, setMode] = useState<Mode>("url");

  // ── URL Import state ──────────────────────────────────────────────────
  const [urlInput, setUrlInput] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<UrlExtracted | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editCategory, setEditCategory] = useState("interior");
  const [creating, setCreating] = useState(false);

  const handleExtract = async () => {
    if (!urlInput.startsWith("http")) return;
    setExtracting(true);
    setExtracted(null);
    try {
      const data = await apiFetch<UrlExtracted>("/api/import/url", {
        method: "POST",
        body: JSON.stringify({ url: urlInput }),
      });
      setExtracted(data);
      setEditName(data.name);
      setEditPrice(String(data.price || ""));
      setEditCategory(data.category || "interior");
      toast.success("Данные о товаре получены");
    } catch (e) {
      toast.error((e as Error).message || "Не удалось извлечь данные");
    } finally {
      setExtracting(false);
    }
  };

  const handleCreateFromUrl = async () => {
    if (!extracted || !editName || !editPrice) return;
    setCreating(true);
    try {
      const result = await apiFetch<{ id: number }>("/api/seller/products", {
        method: "POST",
        body: JSON.stringify({
          name: editName,
          price: Number(editPrice),
          category: editCategory,
          model_url: extracted.image_url || "/models/placeholder.glb",
          thumbnail_url: extracted.image_url || null,
          width_mm: extracted.width_mm,
          height_mm: extracted.height_mm,
        }),
      });
      toast.success(`Товар #${result.id} создан. 3D-модель будет сгенерирована.`);
      setExtracted(null);
      setUrlInput("");
    } catch (e) {
      toast.error((e as Error).message || "Ошибка создания товара");
    } finally {
      setCreating(false);
    }
  };

  // ── CSV Import state ──────────────────────────────────────────────────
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
    setUploading(true);
    setCsvResult(null);
    try {
      const form = new FormData();
      form.append("file", csvFile);
      form.append("category", csvCategory);
      const res = await apiFetch<CsvResult>("/api/import/csv", { method: "POST", body: form });
      setCsvResult(res);
      toast.success(`Импорт: ${res.queued} в очереди 3D, ${res.total} строк обработано`);
    } catch (e) {
      toast.error((e as Error).message || "Ошибка импорта CSV");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="page dash-page">
      <MetaTags title="Импорт товаров" description="Импортируйте товары из URL или CSV файла" />

      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Импорт</h1>
      </header>

      {/* Mode toggle */}
      <div className="import-tabs">
        <button className={`import-tab ${mode === "url" ? "active" : ""}`} onClick={() => setMode("url")}>
          🔗 По ссылке
        </button>
        <button className={`import-tab ${mode === "csv" ? "active" : ""}`} onClick={() => setMode("csv")}>
          📋 CSV файл
        </button>
      </div>

      <div className="page-body" style={{ padding: "16px" }}>

        {/* ── URL Import ─────────────────────────────────────────────── */}
        {mode === "url" && (
          <div>
            <p className="import-hint">
              Вставьте ссылку на любую страницу товара — Gemini AI извлечёт название, цену и фото автоматически.
            </p>
            <div className="import-url-row">
              <input
                className="input"
                type="url"
                placeholder="https://porta-prima.ru/product/..."
                value={urlInput}
                onChange={e => setUrlInput(e.target.value)}
                style={{ flex: 1 }}
              />
              <button
                className="btn-primary"
                disabled={!urlInput.startsWith("http") || extracting}
                onClick={handleExtract}
                style={{ flexShrink: 0 }}
              >
                {extracting ? "Анализ..." : "Извлечь"}
              </button>
            </div>

            {extracted && (
              <div className="import-extracted-card">
                <p className="import-extracted-title">Данные извлечены — проверьте и сохраните</p>
                {extracted.image_url && (
                  <img src={extracted.image_url} alt="preview" className="import-extracted-thumb" />
                )}
                <div className="add-fields" style={{ marginTop: 12 }}>
                  <input className="input" value={editName} onChange={e => setEditName(e.target.value)} placeholder="Название" />
                  <input className="input" type="number" value={editPrice} onChange={e => setEditPrice(e.target.value)} placeholder="Цена, BYN" />
                  <div className="add-category-row">
                    {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                      <button key={key}
                        className={`add-category-btn ${editCategory === key ? "active" : ""}`}
                        onClick={() => setEditCategory(key)}
                      >{label}</button>
                    ))}
                  </div>
                </div>
                <button
                  className="btn-primary"
                  style={{ width: "100%", marginTop: 12 }}
                  disabled={!editName || !editPrice || creating}
                  onClick={handleCreateFromUrl}
                >
                  {creating ? "Создаём..." : "Создать товар и запустить 3D"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── CSV Import ──────────────────────────────────────────────── */}
        {mode === "csv" && (
          <div>
            <p className="import-hint">
              Загрузите CSV с колонками: <code>name, price, image_url, category</code>. До 50 строк.
              Для каждой строки с image_url автоматически запустится генерация 3D модели.
            </p>

            <a
              href="data:text/csv;charset=utf-8,name%2Cprice%2Cimage_url%2Ccategory%0AПорта%20Стальная%201%2C15000%2Chttps%3A%2F%2Fexample.com%2Fdoor.jpg%2Centrance"
              download="import-template.csv"
              className="import-template-link"
            >
              ↓ Скачать шаблон CSV
            </a>

            <div
              className="add-dropzone"
              style={{ cursor: "pointer", marginTop: 12 }}
              onClick={() => fileInputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={e => e.preventDefault()}
            >
              {csvFile ? (
                <p style={{ fontSize: 15, fontWeight: 600, color: "#1a1a2e" }}>{csvFile.name}</p>
              ) : (
                <p className="add-dropzone-label">Перетащите CSV или нажмите</p>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) setCsvFile(f); }}
              />
            </div>

            <div className="add-category-row" style={{ marginTop: 10 }}>
              <span style={{ fontSize: 13, color: "#8e8e93", marginRight: 4 }}>Категория по умолчанию:</span>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <button key={key}
                  className={`add-category-btn ${csvCategory === key ? "active" : ""}`}
                  onClick={() => setCsvCategory(key)}
                >{label}</button>
              ))}
            </div>

            <button
              className="btn-primary"
              style={{ width: "100%", marginTop: 14 }}
              disabled={!csvFile || uploading}
              onClick={handleCsvUpload}
            >
              {uploading ? "Импорт..." : "Импортировать"}
            </button>

            {csvResult && (
              <div className="import-csv-result">
                <p className="import-result-summary">
                  ✓ {csvResult.total} строк — <strong>{csvResult.queued}</strong> в очереди 3D-генерации
                </p>
                <div className="import-csv-jobs">
                  {csvResult.jobs.map((j, i) => (
                    <div key={i} className={`import-csv-job import-csv-job-${j.status.startsWith("skip") ? "skip" : j.status.startsWith("queue") ? "queued" : "done"}`}>
                      <span className="import-csv-row">#{j.row}</span>
                      <span className="import-csv-name">{j.name}</span>
                      <span className="import-csv-status">{j.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
