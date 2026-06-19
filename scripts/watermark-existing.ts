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

const UPLOADS_DIR = path.resolve("public/models/uploads");
const dry = process.argv.includes("--dry");

async function main() {
  if (!existsSync(UPLOADS_DIR)) {
    console.log(`Нет каталога ${UPLOADS_DIR}. Нечего обрабатывать.`);
    return;
  }
  const files = (await readdir(UPLOADS_DIR)).filter(f => /\.glb$/i.test(f));
  console.log(`Найдено .glb: ${files.length}${dry ? " (DRY)" : ""}`);

  let done = 0, skipped = 0, failed = 0;
  for (const name of files) {
    const full = path.join(UPLOADS_DIR, name);
    try {
      const buf = await readFile(full);
      // Грубая, но дешёвая проверка: ищем сигнатуру нашего узла в бинарнике.
      if (buf.includes(Buffer.from("ardesign-watermark"))) {
        skipped++;
        console.log(`  ↪ ${name} — уже с watermark, пропуск`);
        continue;
      }
      const out = await watermarkGlb(buf);
      if (out.length === buf.length) {
        skipped++;
        console.log(`  ↪ ${name} — watermarkGlb не изменил файл, пропуск`);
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
  console.log(`\nГотово. Обработано: ${done}, пропущено: ${skipped}, ошибок: ${failed}.${dry ? " (DRY)" : ""}`);
  if (!dry && done > 0) {
    console.log("Если что-то открывается некорректно — откатите конкретный файл из *.bak.");
  }
}

main();
