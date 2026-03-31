/**
 * Confetti burst when door is first placed in AR.
 * Canvas-based, runs for 2.5s then self-removes.
 */
import { useEffect, useRef } from "react";

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  color: string; size: number;
  rotation: number; rotSpeed: number;
  life: number; maxLife: number;
}

const COLORS = ["#0071e3", "#34c759", "#ff9500", "#af52de", "#ff3b30", "#fff"];

function rand(min: number, max: number) { return Math.random() * (max - min) + min; }

export function ArConfetti({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    // Spawn from bottom-center (where door is placed)
    const cx = canvas.width / 2;
    const cy = canvas.height * 0.75;

    const particles: Particle[] = Array.from({ length: 80 }, () => ({
      x: cx + rand(-40, 40),
      y: cy,
      vx: rand(-8, 8),
      vy: rand(-18, -6),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      size: rand(5, 10),
      rotation: rand(0, Math.PI * 2),
      rotSpeed: rand(-0.2, 0.2),
      life: 0,
      maxLife: rand(80, 140),
    }));

    let frame: number;
    let tick = 0;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;

      particles.forEach(p => {
        p.life++;
        if (p.life > p.maxLife) return;
        alive++;

        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.4; // gravity
        p.vx *= 0.99;
        p.rotation += p.rotSpeed;

        const alpha = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        // Alternate squares and circles
        if (p.size > 7.5) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        }
        ctx.restore();
      });

      tick++;
      if (alive > 0 && tick < 200) {
        frame = requestAnimationFrame(draw);
      } else {
        onDone();
      }
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [onDone]);

  return <canvas ref={canvasRef} className="ar-confetti-canvas" aria-hidden />;
}
