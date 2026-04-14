/**
 * GlobalSearch — Cmd/Ctrl+K overlay with debounced backend search.
 * Features: keyboard nav (↑↓/Enter), recent searches, blur-up thumbnails.
 */
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { searchProducts } from "../lib/api";
import { formatPrice } from "../lib/utils";
import { getStorageJSON, setStorageJSON } from "../lib/storage";
import type { SearchResult } from "../lib/api";

const RECENT_KEY = "dsar_recent_searches";
const MAX_RECENT = 5;

interface Props {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearch({ open, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const [recent, setRecent] = useState<string[]>(() => getStorageJSON(RECENT_KEY, []));
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigate = useNavigate();

  // Focus & reset on open
  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 60);
    setQuery(""); setResults([]); setCursor(-1);
  }, [open]);

  // Debounced search (280ms)
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!query || query.length < 2) { setResults([]); setLoading(false); return; }
    setLoading(true);
    timerRef.current = setTimeout(async () => {
      try { setResults(await searchProducts(query, 8)); setCursor(-1); }
      catch { setResults([]); }
      setLoading(false);
    }, 280);
  }, [query]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const items = query.length >= 2 ? results : [];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); setCursor(c => Math.min(c + 1, items.length - 1)); }
      if (e.key === "ArrowUp")   { e.preventDefault(); setCursor(c => Math.max(c - 1, -1)); }
      if (e.key === "Enter" && cursor >= 0 && items[cursor]) goTo(items[cursor]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, results, cursor, query, onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveRecent = (q: string) => {
    const next = [q, ...recent.filter(r => r !== q)].slice(0, MAX_RECENT);
    setRecent(next);
    setStorageJSON(RECENT_KEY, next);
  };

  const goTo = (r: SearchResult) => {
    saveRecent(query);
    onClose();
    navigate(`/model/${r.id}`, { viewTransition: true });
  };

  if (!open) return null;

  const items = query.length >= 2 ? results : [];
  const showRecent = query.length < 2 && recent.length > 0;

  return (
    <div className="gsearch-backdrop" onClick={onClose} role="presentation">
      <div
        className="gsearch-modal"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Поиск"
      >
        {/* Input */}
        <div className="gsearch-input-row">
          <svg className="gsearch-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            ref={inputRef}
            className="gsearch-input"
            type="search"
            placeholder="Поиск дверей, мебели, производителя..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="gsearch-esc" onClick={onClose}>Esc</kbd>
        </div>

        {/* Body */}
        <div className="gsearch-body">
          {loading && (
            <div className="gsearch-loading">
              {[1, 2, 3].map(i => (
                <div key={i} className="gsearch-skeleton-row">
                  <div className="skeleton" style={{ width: 40, height: 40, borderRadius: 8, flexShrink: 0 }} />
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className="skeleton" style={{ height: 14, width: "70%" }} />
                    <div className="skeleton" style={{ height: 12, width: "40%" }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && items.length > 0 && (
            <ul className="gsearch-results" role="listbox">
              {items.map((r, i) => (
                <li
                  key={r.id}
                  className={`gsearch-item ${cursor === i ? "gsearch-item-active" : ""}`}
                  role="option"
                  aria-selected={cursor === i}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => goTo(r)}
                >
                  <div className="gsearch-thumb">
                    {r.thumbnail_url
                      ? <img src={r.thumbnail_url} alt={r.name} />
                      : <div className="gsearch-thumb-placeholder" />}
                  </div>
                  <div className="gsearch-item-body">
                    <span className="gsearch-item-name">{r.name}</span>
                    <span className="gsearch-item-meta">
                      {r.manufacturer_name && <>{r.manufacturer_name} · </>}
                      {formatPrice(r.price)}
                    </span>
                  </div>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="gsearch-arrow">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </li>
              ))}
            </ul>
          )}

          {!loading && query.length >= 2 && items.length === 0 && (
            <p className="gsearch-empty">Ничего не найдено по «{query}»</p>
          )}

          {showRecent && (
            <div className="gsearch-recent">
              <p className="gsearch-recent-label">Недавние</p>
              {recent.map(r => (
                <button key={r} className="gsearch-recent-item" onClick={() => setQuery(r)}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                  </svg>
                  {r}
                </button>
              ))}
            </div>
          )}

          {!showRecent && !loading && query.length < 2 && (
            <div className="gsearch-hint">
              <kbd>⌘K</kbd> для поиска по всему каталогу
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
