/*
 * Знак ARdesign для ролика: лента Мёбиуса, свёрнутая в бесконечность, из точек.
 * Та же геометрия и свет, что в src/components/ParticleInfinity.tsx (150×9 точек,
 * белые точки, коралловая кромка #FF8A7C на ночи #0B0B0D), но детерминированно:
 * «хаос» берётся из сидированного ГПСЧ, кадр — функция (сборка k, поворот t).
 *
 * Новый логотип = заменить этот файл (тот же API: window.ARdesignMark.draw).
 */
(function () {
  var TAU = Math.PI * 2;
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function f(u, v) {
    var t = u * TAU, d = 1 + Math.pow(Math.sin(t), 2);
    var cx = (Math.cos(t) / d) * 1.6, cy = ((Math.sin(t) * Math.cos(t)) / d) * 1.6;
    var w = (v - 0.5) * 0.42, tw = t / 2;
    return [cx + w * Math.cos(tw) * 0.15, cy + w * Math.sin(tw) * 0.9, w * Math.cos(tw)];
  }
  var R = rng(20261106), pts = [], e = 1e-3, nu = 150, nv = 9;
  for (var i = 0; i < nu; i++) for (var j = 0; j < nv; j++) {
    var u = i / nu, v = j / (nv - 1);
    var p = f(u, v), pu = f(u + e, v), pv = f(u, Math.min(1, v + e));
    var a = [pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]], b = [pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]];
    var nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0];
    var l = Math.hypot(nx, ny, nz) || 1;
    var r = 2.6 * Math.cbrt(R()), th = R() * TAU, ph = Math.acos(2 * R() - 1);
    pts.push({ x: p[0], y: p[1], z: p[2], nx: nx / l, ny: ny / l, nz: nz / l, edge: j === 0,
      sx: r * Math.sin(ph) * Math.cos(th), sy: r * Math.sin(ph) * Math.sin(th), sz: r * Math.cos(ph) });
  }
  var L = (function () { var q = [-0.4, -0.6, 0.7], m = Math.hypot(q[0], q[1], q[2]); return [q[0] / m, q[1] / m, q[2] / m]; })();
  var proj = new Array(pts.length);

  /* k — сборка 0..1 (ease-out внутри), t — секунды медленного вращения. */
  function draw(ctx, w, h, k, t) {
    var mix = 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
    var ry = t * 0.22 - 0.45, rx = 0.5, rz = 0.12;
    var cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    var scale = Math.min(w * 0.29, h * 0.42), cam = 5;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var X = p.sx + (p.x - p.sx) * mix, Y = p.sy + (p.y - p.sy) * mix, Z = p.sz + (p.z - p.sz) * mix;
      var y1 = Y * cx - Z * sx, z1 = Y * sx + Z * cx;
      var x2 = X * cy + z1 * sy, z2 = -X * sy + z1 * cy;
      var x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
      var ny1 = p.ny * cx - p.nz * sx, nz1 = p.ny * sx + p.nz * cx;
      var nx2 = p.nx * cy + nz1 * sy, nz2 = -p.nx * sy + nz1 * cy;
      var nx3 = nx2 * cz - ny1 * sz, ny3 = nx2 * sz + ny1 * cz;
      var lit = Math.abs(nx3 * L[0] + ny3 * L[1] + nz2 * L[2]) * mix + (1 - mix) * 0.6;
      var kk = cam / (cam - z2);
      proj[i] = { x: w / 2 + x3 * scale * kk, y: h / 2 + y3 * scale * kk, z: z2,
        r: 2.3 * kk * (0.55 + 0.6 * lit) * Math.max(1, scale / 220) * 0.9,
        a: 0.22 + 0.78 * lit * (0.55 + 0.45 * (z2 + 1) / 2), edge: p.edge };
    }
    proj.sort(function (m, n) { return m.z - n.z; });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (var j = 0; j < proj.length; j++) {
      var d = proj[j];
      ctx.globalAlpha = Math.max(0, Math.min(1, d.a));
      ctx.fillStyle = d.edge ? "#FF8A7C" : "#FFFFFF";
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  window.ARdesignMark = { draw: draw, count: pts.length };
})();
