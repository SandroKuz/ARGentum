/**
 * MetaTags — dynamic per-page Open Graph + title + JSON-LD structured data.
 * Uses document.title + meta tag manipulation (no react-helmet needed).
 * JSON-LD supports Google Shopping / Rich Results (Product, ItemList, Organization).
 */
import { useEffect } from "react";

interface Props {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  /** schema.org JSON-LD — Product, ItemList, Organization, etc. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

function setMeta(property: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`)
        ?? document.querySelector<HTMLMetaElement>(`meta[name="${property}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(property.startsWith("og:") || property.startsWith("twitter:") ? "property" : "name", property);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

const LD_ID = "ardesign-jsonld";

export function MetaTags({ title, description, image, url, jsonLd }: Props) {
  useEffect(() => {
    const base = "ARdesign.by";
    const fullTitle = title ? `${title} — ${base}` : `${base} — Примерь дверь в AR`;
    const desc = description ?? "Примерь любую дверь в своей комнате до покупки — WebAR прямо в браузере, без приложений.";
    const img  = image ?? "https://ardesign.by/og-image.jpg";
    const href = url ?? window.location.href;

    document.title = fullTitle;
    setMeta("description", desc);
    setMeta("og:title", fullTitle);
    setMeta("og:description", desc);
    setMeta("og:image", img);
    setMeta("og:url", href);
    setMeta("twitter:title", fullTitle);
    setMeta("twitter:description", desc);
    setMeta("twitter:image", img);

    // JSON-LD: inject or remove a single <script id="ardesign-jsonld">.
    // Google recognizes updated content between SPA route changes this way.
    const existing = document.getElementById(LD_ID);
    if (jsonLd) {
      const el = existing ?? Object.assign(document.createElement("script"), {
        type: "application/ld+json",
        id: LD_ID,
      });
      el.textContent = JSON.stringify(jsonLd);
      if (!existing) document.head.appendChild(el);
    } else if (existing) {
      existing.remove();
    }
  }, [title, description, image, url, jsonLd]);

  return null;
}
