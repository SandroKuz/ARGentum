import { useEffect, useState } from "react";

/**
 * HeroCinemaBg — full-bleed cross-fading photo backdrop for the home hero.
 *
 * Master-prompt 2 (Совет): hero фон должен быть "красивые реальные интерьеры,
 * дорогие материалы, кинематографический стиль". Implementation: 4 premium
 * Unsplash interior photos crossfaded on a 7-second loop, preloaded at mount
 * so the rotation never flashes.
 *
 * Sits behind the brutalist title / HeroStage. Dark gradient overlay keeps
 * the type readable on any photo. Falls back to the existing mesh/blob
 * decorative layers when prefers-reduced-motion is set — accessibility wins
 * over the loop.
 */
const PHOTOS = [
  // Modern entrance hall — warm wood door, daylight
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&q=85&auto=format&fit=crop",
  // Premium living room — designer sofa, soft window light
  "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=1600&q=85&auto=format&fit=crop",
  // Walk-in wardrobe / corpus furniture, cinematic shadows
  "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?w=1600&q=85&auto=format&fit=crop",
  // Designer dining — table, sculptural pendant lamp
  "https://images.unsplash.com/photo-1615873968403-89e068629265?w=1600&q=85&auto=format&fit=crop",
];

const ROTATE_MS = 7000;

export function HeroCinemaBg() {
  const [idx, setIdx] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Preload all photos once. Otherwise the first cross-fade flashes empty.
  useEffect(() => {
    PHOTOS.forEach(src => { const img = new Image(); img.src = src; });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => setIdx(i => (i + 1) % PHOTOS.length), ROTATE_MS);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  return (
    <div className="hx-hero-cinema" aria-hidden>
      {PHOTOS.map((src, i) => (
        <div
          key={src}
          className={`hx-hero-cinema-slide ${i === idx ? "hx-hero-cinema-slide--on" : ""}`}
          style={{ backgroundImage: `url(${src})` }}
        />
      ))}
      <div className="hx-hero-cinema-veil" />
    </div>
  );
}
