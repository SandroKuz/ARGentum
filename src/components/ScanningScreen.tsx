import { useEffect, useRef, useState } from 'react';
import { Product } from '../types';

type Phase = 'init' | 'scanning' | 'ai';

const FALLBACK: Product = {
  id: 0,
  name: 'Диван Nordic',
  description: 'Скандинавский минимализм',
  model_url: 'https://modelviewer.dev/shared-assets/models/Astronaut.glb',
  thumbnail_url: '',
  price: 45990,
  category: 'furniture',
};

async function fetchProduct(): Promise<Product> {
  try {
    const res = await fetch('/api/products');
    if (!res.ok) return FALLBACK;
    const data: Product[] = await res.json();
    if (!data.length) return FALLBACK;
    return data[Math.floor(Math.random() * data.length)];
  } catch {
    return FALLBACK;
  }
}

function delay(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms));
}

export function ScanningScreen({
  onReady,
  onBack,
}: {
  onReady: (product: Product) => void;
  onBack: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>('init');

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;

    const run = async () => {
      // Try to start camera
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch {
        // Camera denied — proceed without video
      }

      await delay(600);
      if (cancelled) return;
      setPhase('scanning');

      await delay(1600);
      if (cancelled) return;
      setPhase('ai');

      const product = await fetchProduct();
      if (cancelled) return;

      await delay(700);
      if (cancelled) return;

      stream?.getTracks().forEach(t => t.stop());
      onReady(product);
    };

    run();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [onReady]);

  return (
    <div className="scan">
      <video ref={videoRef} className="scan-video" autoPlay playsInline muted />

      <div className="scan-overlay">
        <button className="scan-back" onClick={onBack} aria-label="Назад">✕</button>

        <div className="scan-center">
          {phase === 'scanning' && (
            <div className="scan-reticle">
              <div className="scan-ring scan-ring-1" />
              <div className="scan-ring scan-ring-2" />
              <div className="scan-ring scan-ring-3" />
              <div className="scan-dot-grid">
                {Array.from({ length: 25 }).map((_, i) => (
                  <div key={i} className="scan-grid-dot" style={{ animationDelay: `${i * 60}ms` }} />
                ))}
              </div>
            </div>
          )}

          {phase === 'ai' && (
            <div className="scan-ai">
              <div className="scan-spinner" />
            </div>
          )}
        </div>

        <div className="scan-status">
          {phase === 'init' && 'Инициализация камеры…'}
          {phase === 'scanning' && 'Нацельтесь на пол'}
          {phase === 'ai' && 'AI подбирает мебель…'}
        </div>
      </div>
    </div>
  );
}
