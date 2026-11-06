/**
 * MetaTags — dynamic per-page Open Graph + Twitter + canonical + JSON-LD.
 * Zero dependencies — uses DOM manipulation directly.
 * JSON-LD supports Google Shopping / Rich Results (Product, ItemList, Organization).
 */
import { useEffect } from "react";

interface Props {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  /** schema.org JSON-LD — single object, array, or null to skip default. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[] | null;
}

const APP_URL = "https://ardesign.by";
const LD_ID = "jsonld-main";

function setMeta(nameOrProp: string, content: string) {
  const attr = nameOrProp.startsWith("og:") || nameOrProp.startsWith("twitter:") ? "property" : "name";
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${nameOrProp}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, nameOrProp);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(href: string) {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function setJsonLd(data: Record<string, unknown> | Record<string, unknown>[]) {
  let el = document.getElementById(LD_ID) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement("script");
    el.id = LD_ID;
    el.type = "application/ld+json";
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

function removeJsonLd() {
  document.getElementById(LD_ID)?.remove();
}

export function MetaTags({ title, description, image, url, jsonLd }: Props) {
  useEffect(() => {
    const base      = "ARdesign";
    const fullTitle = title ? `${title} — ARdesign` : `${base} — Сначала примерь. Потом купи.`;
    const desc      = description ?? "Примерь любую дверь в своей комнате до покупки — WebAR прямо в браузере, без приложений.";
    // /og-image.jpg не существовало → соцсети получали 404. Карточку главной
    // генерирует сервер (GET /og/home.jpg, lib/og-card.ts).
    const img       = image ?? `${APP_URL}/og/home.jpg`;
    const href      = url ?? window.location.href;

    document.title = fullTitle;

    // Core meta
    setMeta("description", desc);

    // Open Graph
    setMeta("og:type",        "website");
    setMeta("og:site_name",   "ARdesign");
    setMeta("og:title",       fullTitle);
    setMeta("og:description", desc);
    setMeta("og:image",       img);
    setMeta("og:url",         href);
    setMeta("og:locale",      "ru_BY");

    // Twitter Card
    setMeta("twitter:card",        "summary_large_image");
    setMeta("twitter:title",       fullTitle);
    setMeta("twitter:description", desc);
    setMeta("twitter:image",       img);

    // Canonical
    setCanonical(href);

    // JSON-LD: explicit null skips, undefined → default Organization, value → use it.
    if (jsonLd === null) {
      removeJsonLd();
    } else if (jsonLd) {
      setJsonLd(jsonLd);
    } else {
      setJsonLd({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "ARdesign",
        url: APP_URL,
        logo: `${APP_URL}/logo.svg`,
        contactPoint: { "@type": "ContactPoint", email: "admin@ardesign.by", contactType: "customer support" },
        sameAs: [`${APP_URL}`],
      });
    }
  }, [title, description, image, url, jsonLd]);

  return null;
}
