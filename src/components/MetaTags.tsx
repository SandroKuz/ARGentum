/**
 * MetaTags — dynamic per-page Open Graph + Twitter + canonical + JSON-LD.
 * Zero dependencies — uses DOM manipulation directly.
 */
import { useEffect } from "react";

interface Props {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  /** JSON-LD structured data (schema.org). Pass null to skip. */
  jsonLd?: Record<string, unknown> | null;
}

const APP_URL = "https://ardesign.by";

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

function setJsonLd(data: Record<string, unknown>) {
  const id = "jsonld-main";
  let el = document.getElementById(id) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement("script");
    el.id = id;
    el.type = "application/ld+json";
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

function removeJsonLd() {
  document.getElementById("jsonld-main")?.remove();
}

export function MetaTags({ title, description, image, url, jsonLd }: Props) {
  useEffect(() => {
    const base      = "ARdesign";
    const fullTitle = title ? `${title} — ARdesign` : `${base} — Примерь интерьер до покупки`;
    const desc      = description ?? "Примерь любую дверь в своей комнате до покупки — WebAR прямо в браузере, без приложений.";
    const img       = image ?? `${APP_URL}/og-image.jpg`;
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

    // JSON-LD
    if (jsonLd === null) {
      removeJsonLd();
    } else if (jsonLd) {
      setJsonLd(jsonLd);
    } else {
      // Default: Organization schema on every page
      setJsonLd({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "ARdesign",
        url: APP_URL,
        logo: `${APP_URL}/logo.svg`,
        contactPoint: { "@type": "ContactPoint", email: "support@ardesign.by", contactType: "customer support" },
        sameAs: [`${APP_URL}`],
      });
    }
  }, [title, description, image, url, jsonLd]);

  return null;
}
