/**
 * LazyImg — IntersectionObserver-based lazy image with blur-up effect.
 * Uses native loading="lazy" as fallback when IntersectionObserver unavailable.
 */
import { useEffect, useRef, useState } from "react";

interface Props {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  /** Wrapper aspect ratio, e.g. "1 / 1" */
  aspect?: string;
}

export function LazyImg({ src, alt, className = "", style, aspect = "1 / 1" }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { setInView(true); return; }
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setInView(true); obs.disconnect(); } },
      { rootMargin: "200px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Reset state if the src changes (e.g. seller adds a real photo later).
  useEffect(() => { setLoaded(false); setFailed(false); }, [src]);

  return (
    <div
      ref={wrapRef}
      className={`lazy-img-wrap ${className} ${failed ? "lazy-img-wrap--failed" : ""}`}
      style={{ aspectRatio: aspect, ...style }}
    >
      <div className={`lazy-img-blur ${loaded ? "lazy-img-blur--out" : ""}`} />
      {inView && !failed && (
        <img
          src={src}
          alt={alt}
          className={`lazy-img ${loaded ? "lazy-img--loaded" : ""}`}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
