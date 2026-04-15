#!/usr/bin/env node
/**
 * Generate PWA icons (192×192 and 512×512 PNG) and placeholder screenshots
 * from branded SVG sources using sharp.
 */
import sharp from "sharp";
import { writeFileSync } from "fs";

// ── Icon SVG: blue circle + AR text ─────────────────────────────────────────
function iconSvg(size) {
  const r = size / 2;
  const fontSize = size * 0.32;
  const subFontSize = size * 0.13;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0050a0"/>
      <stop offset="100%" stop-color="#0071e3"/>
    </linearGradient>
    <linearGradient id="shine" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <!-- Background circle (maskable safe zone = inner 80%) -->
  <rect width="${size}" height="${size}" fill="url(#bg)" rx="${r * 0.22}"/>
  <!-- Shine overlay -->
  <rect width="${size}" height="${size * 0.5}" fill="url(#shine)" rx="${r * 0.22}"/>
  <!-- AR letters -->
  <text x="${r}" y="${r * 1.08}"
        font-family="-apple-system,BlinkMacSystemFont,'SF Pro Display',Helvetica,sans-serif"
        font-size="${fontSize}" font-weight="700" fill="#ffffff"
        text-anchor="middle" dominant-baseline="middle" letter-spacing="-1">AR</text>
  <!-- "design" subtitle -->
  <text x="${r}" y="${r * 1.58}"
        font-family="-apple-system,BlinkMacSystemFont,'SF Pro Display',Helvetica,sans-serif"
        font-size="${subFontSize}" font-weight="300" fill="#ffffffcc"
        text-anchor="middle" dominant-baseline="middle" letter-spacing="2">design</text>
  <!-- AR corner brackets (top-left) -->
  <g stroke="#ffffff40" stroke-width="${size * 0.018}" fill="none">
    <path d="M${size*0.12},${size*0.12} L${size*0.12},${size*0.22} L${size*0.22},${size*0.22}"/>
    <path d="M${size*0.88},${size*0.12} L${size*0.88},${size*0.22} L${size*0.78},${size*0.22}"/>
    <path d="M${size*0.12},${size*0.88} L${size*0.12},${size*0.78} L${size*0.22},${size*0.78}"/>
    <path d="M${size*0.88},${size*0.88} L${size*0.88},${size*0.78} L${size*0.78},${size*0.78}"/>
  </g>
</svg>`;
}

// ── Screenshot SVG placeholder ────────────────────────────────────────────────
function screenshotSvg(label, emoji, bgColor) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844" viewBox="0 0 390 844">
  <rect width="390" height="844" fill="${bgColor}"/>
  <rect width="390" height="844" fill="url(#sg)"/>
  <defs>
    <linearGradient id="sg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0071e3" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#34aadc" stop-opacity="0.04"/>
    </linearGradient>
  </defs>
  <!-- Status bar placeholder -->
  <rect width="390" height="44" fill="#00000040"/>
  <!-- App name bar -->
  <rect y="44" width="390" height="56" fill="#0071e3"/>
  <text x="195" y="79" font-family="Helvetica,sans-serif" font-size="20" font-weight="600"
        fill="#ffffff" text-anchor="middle">ARdesign</text>
  <!-- Big emoji center -->
  <text x="195" y="430" font-family="Helvetica" font-size="80" text-anchor="middle">${emoji}</text>
  <!-- Label -->
  <text x="195" y="530" font-family="Helvetica,sans-serif" font-size="22" font-weight="600"
        fill="#1d1d1f" text-anchor="middle">${label}</text>
  <text x="195" y="562" font-family="Helvetica,sans-serif" font-size="15" fill="#6e6e73"
        text-anchor="middle">ardesign.by</text>
  <!-- Bottom nav bar -->
  <rect y="768" width="390" height="76" fill="#f2f2f7"/>
  <text x="195" y="810" font-family="Helvetica,sans-serif" font-size="11" fill="#6e6e73"
        text-anchor="middle">Каталог · AR · История · Профиль</text>
</svg>`;
}

async function run() {
  // Icons
  for (const size of [192, 512]) {
    const svg = Buffer.from(iconSvg(size));
    await sharp(svg).png().toFile(`/home/user/DesignAR/public/icons/icon-${size}.png`);
    console.log(`✓ icon-${size}.png`);
  }

  // Also a 96×96 for push notification badge
  const svg96 = Buffer.from(iconSvg(96));
  await sharp(svg96).png().toFile(`/home/user/DesignAR/public/icons/icon-96.png`);
  console.log("✓ icon-96.png");

  // Apple touch icon 180×180
  const svg180 = Buffer.from(iconSvg(180));
  await sharp(svg180).png().toFile(`/home/user/DesignAR/public/icons/icon-192.png`);
  console.log("✓ icon-192.png (also used as apple-touch-icon)");

  // Screenshots (converted to JPEG)
  const screens = [
    ["home.jpg",    "Главная страница",  "🏠", "#fafafa"],
    ["catalog.jpg", "Каталог дверей",    "🚪", "#f5f5f7"],
    ["ar.jpg",      "AR примерка",       "📱", "#0a0a12"],
  ];
  for (const [filename, label, emoji, bg] of screens) {
    const svg = Buffer.from(screenshotSvg(label, emoji, bg));
    await sharp(svg).jpeg({ quality: 85 }).toFile(`/home/user/DesignAR/public/screenshots/${filename}`);
    console.log(`✓ screenshots/${filename}`);
  }

  console.log("\nAll PWA assets generated!");
}

run().catch(e => { console.error(e); process.exit(1); });
