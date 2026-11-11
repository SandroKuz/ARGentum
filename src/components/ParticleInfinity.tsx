/**
 * ParticleInfinity — живой знак ARdesign: лента Мёбиуса, свёрнутая в
 * бесконечность, из ~1300 точек. Один перекрут: «реальная» и «виртуальная»
 * стороны ленты перетекают друг в друга без шва — метафора AR.
 *
 * Вход: точки собираются из хаоса в ленту (~1.6 с). Дальше медленное
 * вращение + наклон за курсором/пальцем. Чистый canvas 2D, без зависимостей.
 * Пауза вне экрана (IntersectionObserver); prefers-reduced-motion — статичный кадр.
 */
import { useEffect, useRef } from "react";

const TAU = Math.PI * 2;

type P = { x: number; y: number; z: number; nx: number; ny: number; nz: number; edge: boolean; sx: number; sy: number; sz: number };

function buildPoints(nu = 150, nv = 9): P[] {
  const pts: P[] = [];
  const f = (u: number, v: number): [number, number, number] => {
    const t = u * TAU, d = 1 + Math.sin(t) ** 2;
    const cx = (Math.cos(t) / d) * 1.6, cy = ((Math.sin(t) * Math.cos(t)) / d) * 1.6;
    const w = (v - 0.5) * 0.42, tw = t / 2;
    return [cx + w * Math.cos(tw) * 0.15, cy + w * Math.sin(tw) * 0.9, w * Math.cos(tw)];
  };
  const e = 1e-3;
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const u = i / nu, v = j / (nv - 1);
      const p = f(u, v), pu = f(u + e, v), pv = f(u, Math.min(1, v + e));
      const a = [pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]];
      const b = [pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]];
      let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0];
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      // Стартовая позиция «хаоса» — случайная точка в сфере.
      const r = 2.6 * Math.cbrt(Math.random()), th = Math.random() * TAU, ph = Math.acos(2 * Math.random() - 1);
      pts.push({ x: p[0], y: p[1], z: p[2], nx, ny, nz, edge: j === 0, sx: r * Math.sin(ph) * Math.cos(th), sy: r * Math.sin(ph) * Math.sin(th), sz: r * Math.cos(ph) });
    }
  }
  return pts;
}

export function ParticleInfinity({ className = "", label = "Знак ARdesign — бесконечность из точек" }: { className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pts = buildPoints();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const L = (() => { const v = [-0.4, -0.6, 0.7]; const l = Math.hypot(...v); return v.map(x => x / l); })();
    let w = 0, h = 0, dpr = 1, raf = 0, visible = true;
    let tiltX = 0, tiltY = 0, targetX = 0, targetY = 0;
    const t0 = performance.now();

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      // Смена размера очищает canvas. При reduced-motion цикла нет — без
      // перерисовки знак пропадал после поворота экрана/ресайза.
      if (!raf) raf = requestAnimationFrame(draw);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      targetY = ((e.clientX - r.left) / r.width - 0.5) * 0.8;
      targetX = ((e.clientY - r.top) / r.height - 0.5) * 0.5;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(draw); }, { threshold: 0 });
    io.observe(canvas);

    // Кадр без аллокаций: проекция в типизированные массивы, порядок отрисовки
    // (painter's algorithm) — индексный массив, который досортировывается
    // вставками. Между соседними кадрами глубина меняется чуть-чуть, так что
    // это ~O(n) вместо sort() по 1350 новым объектам каждый кадр.
    const n = pts.length;
    const PX = new Float32Array(n), PY = new Float32Array(n), PZ = new Float32Array(n);
    const PR = new Float32Array(n), PA = new Float32Array(n);
    const EDGE = Uint8Array.from(pts, p => (p.edge ? 1 : 0));
    const order = new Uint16Array(n);
    let ordered = false;
    function draw(now: number) {
      raf = 0;
      if (!ctx) return;
      const t = (now - t0) / 1000;
      // Сборка из хаоса: ease-out cubic за 1.6 с.
      const k = reduce ? 1 : Math.min(1, t / 1.6);
      const mix = 1 - Math.pow(1 - k, 3);
      tiltX += (targetX - tiltX) * 0.05; tiltY += (targetY - tiltY) * 0.05;
      const ry = (reduce ? 0 : t * 0.22) - 0.45 + tiltY, rx = 0.5 + tiltX, rz = 0.12;
      const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
      const scale = Math.min(w * 0.29, h * 0.42), cam = 5;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const X = p.sx + (p.x - p.sx) * mix, Y = p.sy + (p.y - p.sy) * mix, Z = p.sz + (p.z - p.sz) * mix;
        const y1 = Y * cx - Z * sx, z1 = Y * sx + Z * cx;
        const x2 = X * cy + z1 * sy, z2 = -X * sy + z1 * cy;
        const x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
        const ny1 = p.ny * cx - p.nz * sx, nz1 = p.ny * sx + p.nz * cx;
        const nx2 = p.nx * cy + nz1 * sy, nz2 = -p.nx * sy + nz1 * cy;
        const nx3 = nx2 * cz - ny1 * sz, ny3 = nx2 * sz + ny1 * cz;
        const lit = Math.abs(nx3 * L[0] + ny3 * L[1] + nz2 * L[2]) * mix + (1 - mix) * 0.6;
        const kk = cam / (cam - z2);
        PX[i] = w / 2 + x3 * scale * kk; PY[i] = h / 2 + y3 * scale * kk; PZ[i] = z2;
        PR[i] = 2.3 * kk * (0.55 + 0.6 * lit) * Math.max(1, scale / 220) * 0.9;
        PA[i] = Math.max(0, Math.min(1, 0.22 + 0.78 * lit * (0.55 + 0.45 * (z2 + 1) / 2)));
      }
      if (!ordered) {
        const init = Array.from({ length: n }, (_, i) => i).sort((a, b) => PZ[a] - PZ[b]);
        order.set(init); ordered = true;
      } else {
        for (let j = 1; j < n; j++) {
          const id = order[j], z = PZ[id];
          let m = j - 1;
          while (m >= 0 && PZ[order[m]] > z) { order[m + 1] = order[m]; m--; }
          order[m + 1] = id;
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      let lastEdge = -1;
      for (let j = 0; j < n; j++) {
        const i = order[j];
        ctx.globalAlpha = PA[i];
        if (EDGE[i] !== lastEdge) { lastEdge = EDGE[i]; ctx.fillStyle = lastEdge ? "#FF8A7C" : "#FFFFFF"; }
        ctx.beginPath(); ctx.arc(PX[i], PY[i], PR[i], 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (visible && (!reduce || k < 1)) raf = requestAnimationFrame(draw);
    }
    if (!raf) raf = requestAnimationFrame(draw);

    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener("pointermove", onMove); };
  }, []);

  return <canvas ref={ref} className={className} role="img" aria-label={label} />;
}
