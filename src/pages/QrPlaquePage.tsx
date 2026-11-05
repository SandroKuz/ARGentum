import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { LogoIcon } from "../components/Logo";
import { getProduct } from "../lib/api";
import { CATEGORY_LABELS } from "../lib/categories";
import type { Product } from "../types";
import "../styles/qr-plaque.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ok"; product: Product };

export function QrPlaquePage() {
  const { user } = useAuthGuard(["seller", "admin"]);
  const { id: rawId } = useParams();
  const id = parseInt(rawId ?? "", 10);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [qrSrc, setQrSrc] = useState<string | null>(null);

  const url = Number.isFinite(id) && id > 0 ? `${window.location.origin}/model/${id}?src=qr` : "";

  useEffect(() => {
    if (!user) return;
    if (!url) { setState({ kind: "error" }); return; }
    let alive = true;
    setState({ kind: "loading" });
    getProduct(id)
      .then(r => { if (alive) setState(r?.product ? { kind: "ok", product: r.product } : { kind: "error" }); })
      .catch(() => { if (alive) setState({ kind: "error" }); });
    return () => { alive = false; };
  }, [id, url, user]);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    import("qrcode")
      .then(QR => QR.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0 }))
      .then(svg => { if (alive) setQrSrc("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)); })
      .catch(() => {});
    return () => { alive = false; };
  }, [url]);

  if (!user) return null;

  if (state.kind !== "ok") {
    return (
      <main className="qrp-page">
        <MetaTags title="QR-табличка — ARdesign" />
        <div className="qrp-state">
          {state.kind === "loading" ? (
            <p>Загружаем товар…</p>
          ) : (
            <>
              <h1>Товар не найден</h1>
              <p>Возможно, он удалён или ссылка неверна.</p>
              <Link className="qrp-btn" to="/my-products">К моим товарам</Link>
            </>
          )}
        </div>
      </main>
    );
  }

  const p = state.product;
  const isDoor = p.category === "entrance" || p.category === "interior";
  const noun = isDoor ? "дверь" : "предмет";
  const hasDims = p.width_mm > 0 && p.height_mm > 0 && p.depth_mm > 0;
  const categoryLabel = CATEGORY_LABELS[p.category] ?? p.category;

  return (
    <main className="qrp-page">
      <MetaTags title={`QR-табличка — ${p.name} — ARdesign`} />
      <div className="qrp-toolbar">
        <Link className="qrp-back" to="/my-products">← Назад</Link>
        <button type="button" className="qrp-btn" onClick={() => window.print()}>Печать</button>
        <p className="qrp-hint">Печатайте на плотной бумаге, масштаб 100%</p>
      </div>

      <div className="qrp-stage">
        {/* Без фото не печатаем пустую плашку: табличка стоит рядом с живым
            образцом — тогда главным становится крупный QR. */}
        <section className={`qrp-sign${p.thumbnail_url ? "" : " qrp-sign--nophoto"}`} aria-label="Табличка для шоурума"><div className="qrp-inner">
          {p.thumbnail_url && (
            <div className="qrp-photo">
              <img src={p.thumbnail_url} alt={p.name} />
            </div>
          )}
          <div className="qrp-info">
            <p className="qrp-cat">{p.manufacturer_name ? `${categoryLabel} · ${p.manufacturer_name}` : categoryLabel}</p>
            <h1 className="qrp-name">{p.name}</h1>
            {hasDims && (
              <p className="qrp-dims">{p.width_mm} × {p.height_mm} × {p.depth_mm} мм</p>
            )}
          </div>
          <div className="qrp-row">
            <div className="qrp-copy">
              <p className="qrp-headline">Наведите камеру — и&nbsp;{noun} встанет у&nbsp;вас дома в&nbsp;натуральную величину</p>
              <p className="qrp-sub">Без приложений · iPhone&nbsp;и&nbsp;Android</p>
            </div>
            <div className="qrp-qr">
              {qrSrc && <img src={qrSrc} alt="QR-код: открыть товар в AR" />}
            </div>
          </div>
          <div className="qrp-brand">
            <LogoIcon size={14} />
            <span>ARdesign</span>
          </div>
        </div></section>
      </div>
    </main>
  );
}
