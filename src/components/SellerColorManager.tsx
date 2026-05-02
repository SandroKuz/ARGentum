/**
 * SellerColorManager — list / add / delete custom colours for one product.
 *
 * Shown inline in MyProductsPage under each product row (collapsible).
 * Wraps the typed clients in src/lib/api.ts:
 *   - getProductColors(productId)
 *   - addProductColor(productId, { hex, name, ral_code? })
 *   - deleteProductColor(productId, colorId)
 *
 * Add-form supports two flows:
 *   1. Pick a RAL preset → fills hex + name + ral_code
 *   2. Type a custom hex + name → no ral_code
 *
 * Validation mirrors the server (see routes/seller.ts:#colors POST):
 *   - hex must match #rgb or #rrggbb
 *   - name 1..60 chars
 *   - ral_code optional, max 16 chars
 */
import { useEffect, useState } from "react";
import {
  getProductColors,
  addProductColor,
  deleteProductColor,
  type ProductColorRow,
} from "../lib/api";
import { RAL_CLASSIC, isValidHex, normaliseHex, type RalColor } from "../lib/ral-palette";
import { toast } from "../hooks/useToast";

interface Props {
  productId: number;
}

export function SellerColorManager({ productId }: Props) {
  const [colors, setColors] = useState<ProductColorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [hex, setHex] = useState("#0a84ff");
  const [name, setName] = useState("");
  const [ralCode, setRalCode] = useState<string>("");

  useEffect(() => {
    let alive = true;
    getProductColors(productId)
      .then(rows => { if (alive) { setColors(rows); setLoading(false); } })
      .catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [productId]);

  function pickRal(ral: RalColor) {
    setHex(ral.hex);
    setName(ral.ru);
    setRalCode(ral.code);
  }

  async function add() {
    const norm = normaliseHex(hex);
    if (!norm) return toast.error("Hex должен быть в формате #rgb или #rrggbb");
    const trimmedName = name.trim();
    if (!trimmedName) return toast.error("Введите название цвета");
    setAdding(true);
    try {
      const row = await addProductColor(productId, {
        hex: norm,
        name: trimmedName.slice(0, 60),
        ral_code: ralCode || undefined,
      });
      setColors(c => [...c, row]);
      // reset form for the next addition (keep hex preview to ease batch entry)
      setName("");
      setRalCode("");
      toast.success("Цвет добавлен");
    } catch {
      toast.error("Не удалось добавить цвет");
    } finally {
      setAdding(false);
    }
  }

  async function remove(id: number) {
    const prev = colors;
    setColors(c => c.filter(x => x.id !== id)); // optimistic
    try {
      await deleteProductColor(productId, id);
    } catch {
      setColors(prev); // rollback
      toast.error("Не удалось удалить цвет");
    }
  }

  if (loading) return <p className="seller-colors-loading">Загрузка цветов…</p>;

  return (
    <div className="seller-colors">
      {colors.length > 0 && (
        <ul className="seller-colors-list">
          {colors.map(c => (
            <li key={c.id} className="seller-colors-item">
              <span className="seller-colors-swatch" style={{ background: c.hex }} aria-hidden />
              <div className="seller-colors-meta">
                <span className="seller-colors-name">{c.name}</span>
                <span className="seller-colors-sub">
                  {c.ral_code ? `${c.ral_code} · ` : ""}{c.hex}
                </span>
              </div>
              <button
                type="button"
                className="seller-colors-remove"
                onClick={() => remove(c.id)}
                aria-label={`Удалить ${c.name}`}
              >×</button>
            </li>
          ))}
        </ul>
      )}

      <div className="seller-colors-form">
        <div className="seller-colors-row">
          <input
            type="color"
            value={isValidHex(hex) ? hex : "#000000"}
            onChange={e => { setHex(e.target.value); setRalCode(""); }}
            className="seller-colors-color"
            aria-label="Цвет"
          />
          <input
            type="text"
            placeholder="Название (например, Дуб шале)"
            value={name}
            onChange={e => setName(e.target.value.slice(0, 60))}
            className="seller-colors-name-input"
            maxLength={60}
          />
          <button
            type="button"
            className="seller-colors-add"
            onClick={add}
            disabled={adding || !name.trim() || !isValidHex(hex)}
          >+ Добавить</button>
        </div>

        <details className="seller-colors-ral">
          <summary>Выбрать из палитры RAL</summary>
          <div className="seller-colors-ral-grid">
            {RAL_CLASSIC.map(c => (
              <button
                key={c.code}
                type="button"
                className={`seller-colors-ral-swatch ${ralCode === c.code ? "is-picked" : ""}`}
                style={{ background: c.hex }}
                title={`${c.code} · ${c.ru}`}
                onClick={() => pickRal(c)}
                aria-label={`${c.code} ${c.ru}`}
              />
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}
