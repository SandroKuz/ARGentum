import React, { useEffect, useRef, useState } from 'react';
import { Camera, Share2, Heart, Check } from 'lucide-react';

interface Product {
  id: number;
  name: string;
  description: string;
  model_url: string;
  thumbnail_url: string;
  price: number;
  variants_list?: string;
}

export default function ARViewer({ product }: { product: Product }) {
  const viewerRef = useRef<any>(null);
  const [saved, setSaved] = useState(false);
  const [activeColor, setActiveColor] = useState<string | null>(null);

  useEffect(() => {
    import('@google/model-viewer');
  }, []);

  const variants = product.variants_list 
    ? product.variants_list.split(',').map(v => {
        const [name, color] = v.split(':');
        return { name, color };
      })
    : [{ name: 'Default', color: '#ffffff' }, { name: 'Oak', color: '#b58b5f' }, { name: 'Dark', color: '#3d2b1f' }];

  const changeColor = (color: string) => {
    setActiveColor(color);
    if (!viewerRef.current) return;
    const modelViewer = viewerRef.current;
    const material = modelViewer.model?.materials[0];
    if (material) {
      material.pbrMetallicRoughness.setBaseColorFactor(color);
    }
  };

  const takeScreenshot = async () => {
    if (!viewerRef.current) return;
    const blob = await viewerRef.current.toBlob({ idealAspect: true });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ARDesign-${product.name}.png`;
    a.click();
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ARDesign - ${product.name}`,
          text: `Посмотри на эту дверь в AR!`,
          url: window.location.href,
        });
      } catch (e) { console.error(e); }
    } else {
      alert("Ссылка скопирована!");
      navigator.clipboard.writeText(window.location.href);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="relative w-full aspect-[4/5] rounded-[32px] overflow-hidden glass-card group">
        {/* @ts-ignore */}
        <model-viewer
          ref={viewerRef}
          src={product.model_url}
          ar
          ar-modes="webxr scene-viewer quick-look"
          camera-controls
          poster={product.thumbnail_url}
          shadow-intensity="1"
          auto-rotate
          style={{ width: '100%', height: '100%', backgroundColor: 'transparent' }}
        >
          <button
            slot="ar-button"
            className="absolute bottom-6 left-1/2 -translate-x-1/2 btn-primary"
          >
            Примерить в комнате
          </button>
        </model-viewer>

        {/* Controls Overlay */}
        <div className="absolute top-6 right-6 flex flex-col gap-3">
          <button onClick={takeScreenshot} className="w-12 h-12 glass rounded-2xl flex items-center justify-center hover:bg-white/20 transition-all">
            <Camera className="w-5 h-5" />
          </button>
          <button onClick={share} className="w-12 h-12 glass rounded-2xl flex items-center justify-center hover:bg-white/20 transition-all">
            <Share2 className="w-5 h-5" />
          </button>
          <button onClick={() => setSaved(!saved)} className={`w-12 h-12 glass rounded-2xl flex items-center justify-center transition-all ${saved ? 'bg-red-500/20 text-red-500 border-red-500/30' : 'hover:bg-white/20'}`}>
            <Heart className={`w-5 h-5 ${saved ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Variant Picker */}
      <div className="p-6 rounded-[32px] glass space-y-4">
        <div className="text-sm font-bold uppercase tracking-widest opacity-50">Выберите исполнение</div>
        <div className="flex gap-3">
          {variants.map((v, i) => (
            <button
              key={i}
              onClick={() => changeColor(v.color)}
              className={`w-12 h-12 rounded-xl border-2 transition-all flex items-center justify-center ${activeColor === v.color ? 'border-accent scale-110' : 'border-transparent'}`}
              style={{ backgroundColor: v.color }}
              title={v.name}
            >
              {activeColor === v.color && <Check className="w-5 h-5 text-white mix-blend-difference" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
