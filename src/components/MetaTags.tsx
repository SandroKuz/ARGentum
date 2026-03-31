/**
 * MetaTags — dynamic per-page Open Graph + title.
 * Uses document.title + meta tag manipulation (no react-helmet needed).
 */
import { useEffect } from "react";

interface Props {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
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

export function MetaTags({ title, description, image, url }: Props) {
  useEffect(() => {
    const base = "DesignAR.by";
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
  }, [title, description, image, url]);

  return null;
}
