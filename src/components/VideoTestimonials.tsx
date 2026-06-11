import { useEffect, useRef, useState } from "react";

/**
 * VideoTestimonials — короткие ролики довольных клиентов.
 *
 * Master-Prompt 2 (Совет): "Социальное доказательство… счастливых
 * покупателей… короткие ролики". Replaces the removed stat band.
 *
 * DROP-IN, renders NOTHING until clips exist (no dead space). Each entry
 * probes its poster image; if the poster 404s the clip is skipped. So the
 * whole section silently disappears until the founder ships real content.
 *
 * TO ADD A CLIP:
 *   1. public/testimonials/{slug}.mp4   (9:16, ≤ 15 s, ≤ 6 МБ, H.264)
 *   2. public/testimonials/{slug}.jpg   (poster, first frame)
 *   3. Add an entry to CLIPS below (slug + name + city + caption)
 * Vertical reels, tap to play with sound — Instagram-stories feel.
 */
interface Clip {
  slug:    string;
  name:    string;
  city:    string;
  caption: string;
}

// Founder fills this as real clips land. Empty = section hidden.
const CLIPS: Clip[] = [
  // { slug: "marina-door", name: "Марина", city: "Минск",  caption: "Примерила дверь — подошла идеально" },
  // { slug: "alexey-sofa", name: "Алексей", city: "Гродно", caption: "Диван встал как влитой" },
];

export function VideoTestimonials() {
  // Track which clips have a working poster — only those render.
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState<string | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  // Probe posters on mount.
  useEffect(() => {
    let alive = true;
    CLIPS.forEach(c => {
      const img = new Image();
      img.onload = () => { if (alive) setOk(p => ({ ...p, [c.slug]: true })); };
      img.onerror = () => { if (alive) setOk(p => ({ ...p, [c.slug]: false })); };
      img.src = `/testimonials/${c.slug}.jpg`;
    });
    return () => { alive = false; };
  }, []);

  const live = CLIPS.filter(c => ok[c.slug]);
  if (live.length === 0) return null; // nothing to show → no dead space

  const toggle = (slug: string) => {
    const vid = videoRefs.current[slug];
    if (!vid) return;
    if (active && active !== slug) videoRefs.current[active]?.pause();
    if (vid.paused) { vid.play(); setActive(slug); }
    else { vid.pause(); setActive(null); }
  };

  return (
    <section className="vt" aria-label="Отзывы">
      <header className="vt-head">
        <p className="vt-eyebrow">Реальные истории</p>
        <h2 className="vt-title">Примерили у себя дома</h2>
      </header>
      <div className="vt-strip">
        {live.map(c => (
          <button key={c.slug} className="vt-card" onClick={() => toggle(c.slug)} aria-label={`Видео-отзыв: ${c.name}, ${c.city}`}>
            <video
              ref={el => { videoRefs.current[c.slug] = el; }}
              className="vt-video"
              src={`/testimonials/${c.slug}.mp4`}
              poster={`/testimonials/${c.slug}.jpg`}
              playsInline
              preload="none"
              loop
            />
            {active !== c.slug && (
              <span className="vt-play" aria-hidden>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              </span>
            )}
            <span className="vt-meta">
              <span className="vt-name">{c.name}</span>
              <span className="vt-city">{c.city}</span>
              <span className="vt-caption">{c.caption}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
