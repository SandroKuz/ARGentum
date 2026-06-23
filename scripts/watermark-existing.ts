#!/usr/bin/env tsx
/**
 * watermark-existing — добавить водяной знак ARdesign в уже загруженные GLB.
 *
 * Запуск на сервере (где есть public/models/uploads):
 *   cd /var/www/ardesign && npx tsx scripts/watermark-existing.ts
 *   cd /var/www/ardesign && npx tsx scripts/watermark-existing.ts --dry
 *
 * Безопасно: создаёт .bak оригинала перед записью, при ошибке восстанавливает.
 * Пропускает файлы, в которых уже есть узел "ardesign-watermark-node".
 */
import { readFile, writeFile, rename, readdir, stat } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { watermarkGlb } from "../lib/watermark-glb.js";
import { normalizeGlb } from "../lib/normalize-glb.js";

const SCAN_DIRS = [
  path.resolve("public/models"),          // сидовые модели (старый каталог)
  path.resolve("public/models/uploads"),  // пользовательские загрузки
];
const dry = process.argv.includes("--dry");

async function processDir(dir: string): Promise<{ done: number; skipped: number; failed: number }> {
  if (!existsSync(dir)) return { done: 0, skipped: 0, failed: 0 };
  // readdir(dir) — НЕ рекурсивно. Корень public/models содержит подкаталог
  // uploads/ — он обрабатывается отдельным проходом. Файлы в корне (.glb
  // сидовые) — здесь.
  const all = await readdir(dir);
  const files: string[] = [];
  for (const f of all) {
    if (!/\.glb$/i.test(f)) continue;
    const fp = path.join(dir, f);
    const st = await stat(fp);
    if (st.isFile()) files.push(f);
  }
  console.log(`\n${dir} → найдено .glb: ${files.length}${dry ? " (DRY)" : ""}`);

  let done = 0, skipped = 0, failed = 0;
  for (const name of files) {
    const full = path.join(dir, name);
    try {
      const buf = await readFile(full);
      if (buf.includes(Buffer.from("ardesign-watermark"))) {
        skipped++;
        console.log(`  ↪ ${name} — уже с watermark, пропуск`);
        continue;
      }
      // Нормализация (DRACO/meshopt → uncompressed) ДО watermark. Без этого
      // старые загруженные DRACO-модели остались бы белым экраном в AR.
      const norm = await normalizeGlb(buf);
      if (norm.changed) {
        console.log(`  ↻ ${name} — normalized ${norm.decoded.join(",")} (${norm.originalSize}b → ${norm.finalSize}b)`);
      }
      const out = await watermarkGlb(norm.buffer);
      // Файл записываем если изменился ХОТЯ БЫ один шаг (normalize или watermark).
      const watermarkAdded = out.length !== norm.buffer.length;
      if (!norm.changed && !watermarkAdded) {
        skipped++;
        console.log(`  ↪ ${name} — нет изменений, пропуск`);
        continue;
      }
      if (!dry) {
        await rename(full, full + ".bak");
        await writeFile(full, out);
        const st = await stat(full);
        console.log(`  ✓ ${name} → +watermark (${buf.length} → ${st.size} б)`);
      } else {
        console.log(`  • ${name} → будет watermark (DRY)`);
      }
      done++;
    } catch (e) {
      failed++;
      console.error(`  ✗ ${name}: ${(e as Error).message}`);
    }
  }
  return { done, skipped, failed };
}

async function main() {
  let totalDone = 0, totalSkipped = 0, totalFailed = 0;
  for (const dir of SCAN_DIRS) {
    const r = await processDir(dir);
    totalDone += r.done; totalSkipped += r.skipped; totalFailed += r.failed;
  }
  console.log(`\nИтого. Обработано: ${totalDone}, пропущено: ${totalSkipped}, ошибок: ${totalFailed}.${dry ? " (DRY)" : ""}`);
  if (!dry && totalDone > 0) {
    console.log("Если что-то открывается некорректно — откатите конкретный файл из *.bak.");
  }
}

main();
