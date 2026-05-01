/**
 * ColorPicker — choose a tint for the model on the product page.
 *
 * Sources:
 *   1. seller-defined colours from /api/products/:id/colors (loaded by parent)
 *   2. RAL_CLASSIC fallback when seller hasn't configured any
 *
 * UX:
 *   - Compact horizontal swatch row (8 most-popular RAL by default)
 *   - "+ Все цвета" expands to grouped grid (yellow → black/white)
 *   - Selected swatch shows a ring; clears with the leftmost "Без тона" chip
 *
 * The visual tint is applied by the parent (ARViewer / model-viewer) — this
 * component is purely a controlled selector.
 */
import { useMemo, useState } from "react";
import { RAL_CLASSIC, RAL_GROUPS, type RalColor } from "../lib/ral-palette";

export interface ProductColor {
  id?:        number;       // present when from DB (seller-defined)
  hex:        string;
  name:       string;
  ral_code?:  string | null;
}

interface Props {
  /** Server-defined colours for this product (from /api/products/:id/colors). */
  productColors?: ProductColor[];
  /** Currently selected hex (or null = no tint). */
  value: string | null;
  onChange: (hex: string | null) => void;
}

/** RAL codes that cover ~95% of door/furniture configurations in the BY market. */
const QUICK_PICKS_RAL = ["RAL 9010", "RAL 9005", "RAL 7016", "RAL 7035", "RAL 8017", "RAL 8011", "RAL 5010", "RAL 6005"];

export function ColorPicker({ productColors, value, onChange }: Props) {
  const [expanded, setExpanded] = useState(false);

  // Quick picks: seller customs first (up to 4), then top RAL fillers up to 8.
  const quickPicks: ProductColor[] = useMemo(() => {
    const sellerSlice = (productColors ?? []).slice(0, 4);
    const ralFillers: ProductColor[] = QUICK_PICKS_RAL
      .map(code => RAL_CLASSIC.find(c => c.code === code))
      .filter((c): c is RalColor => !!c)
      .map(c => ({ hex: c.hex, name: c.ru, ral_code: c.code }));
    const combined = [...sellerSlice, ...ralFillers];
    // Deduplicate by hex
    const seen = new Set<string>();
    return combined.filter(c => {
      const key = c.hex.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 8);
  }, [productColors]);

  const allByGroup = useMemo(() => {
    return RAL_GROUPS.map(g => ({
      ...g,
      colours: RAL_CLASSIC.filter(c => c.group === g.id),
    }));
  }, []);

  return (
    <div className="color-picker">
      <div className="color-picker-row">
        <button
          type="button"
          className={`swatch swatch--none ${value === null ? "is-selected" : ""}`}
          onClick={() => onChange(null)}
          title="Без тона"
          aria-label="Убрать цвет"
        >
          <span className="swatch-cross" aria-hidden>∅</span>
        </button>
        {quickPicks.map(c => (
          <Swatch
            key={`${c.hex}-${c.id ?? c.ral_code ?? "x"}`}
            hex={c.hex}
            name={c.name}
            selected={value?.toLowerCase() === c.hex.toLowerCase()}
            onClick={() => onChange(c.hex)}
          />
        ))}
        <button
          type="button"
          className="color-picker-more"
          onClick={() => setExpanded(v => !v)}
          aria-expanded={expanded}
        >
          {expanded ? "Свернуть" : "Все цвета"}
        </button>
      </div>

      {expanded && (
        <div className="color-picker-full" role="dialog" aria-label="Палитра RAL">
          {(productColors?.length ?? 0) > 0 && (
            <section className="color-picker-group">
              <h4 className="color-picker-group-title">От продавца</h4>
              <div className="color-picker-grid">
                {productColors!.map(c => (
                  <Swatch
                    key={c.id ?? c.hex}
                    hex={c.hex}
                    name={c.name}
                    selected={value?.toLowerCase() === c.hex.toLowerCase()}
                    onClick={() => onChange(c.hex)}
                  />
                ))}
              </div>
            </section>
          )}
          {allByGroup.map(g => (
            <section key={g.id} className="color-picker-group">
              <h4 className="color-picker-group-title">{g.ru}</h4>
              <div className="color-picker-grid">
                {g.colours.map(c => (
                  <Swatch
                    key={c.code}
                    hex={c.hex}
                    name={`${c.code} · ${c.ru}`}
                    selected={value?.toLowerCase() === c.hex.toLowerCase()}
                    onClick={() => onChange(c.hex)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function Swatch({ hex, name, selected, onClick }: { hex: string; name: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`swatch ${selected ? "is-selected" : ""}`}
      onClick={onClick}
      title={name}
      aria-label={name}
      style={{ background: hex }}
    />
  );
}
