#!/usr/bin/env tsx
/**
 * restore-glb-bak — восстанавливает .glb из .glb.bak для моделей, сломанных
 * нашим watermark/normalize пайплайном.
 *
 * Контекст: watermark-existing.ts при первом запуске сохраняет оригинал в
 * `<file>.glb.bak` и пишет обработанный `<file>.glb`. У пользователя
 * обработка сломала ранее работавшие модели (только тень/висят в воздухе).
 * Этот скрипт возвращает оригинал, перемещая `<file>.glb` (битый) в
 * `<file>.glb.broken` и `<file>.glb.bak` обратно в `<file>.glb`.
 *
 * Идемпотентно: пропускает файлы где `.bak` отсутствует.
 * Безопасно: не удаляет ничего, переименовывает.
 *
 *   sudo -u ardesign bash -c "cd /var/www/ardesign && npx tsx scripts/restore-glb-bak.ts"
 *   sudo -u ardesign bash -c "cd /var/www/ardesign && npx tsx scripts/restore-glb-bak.ts --dry"
 */
import { readdir, rename, stat } from "fs/promises";
import { existsSync } from "fs";
import path from "path";

const SCAN_DIRS = [
  path.resolve("public/models"),
  path.resolve("public/models/uploads"),
];
const dry = process.argv.includes("--dry");

async function processDir(dir: string): Promise<{ restored: number; skipped: number; failed: number }> {
  if (!existsSync(dir)) return { restored: 0, skipped: 0, failed: 0 };
  const all = await readdir(dir);
  const baks = all.filter(f => /\.glb\.bak$/i.test(f));
  console.log(`\n${dir} → найдено .glb.bak: ${baks.length}${dry ? " (DRY)" : ""}`);

  let restored = 0, skipped = 0, failed = 0;
  for (const bakName of baks) {
    const bakPath = path.join(dir, bakName);
    const glbPath = bakPath.replace(/\.bak$/i, "");
    try {
      const stBak = await stat(bakPath);
      const stGlb = existsSync(glbPath) ? await stat(glbPath) : null;
      if (stGlb && stGlb.size === stBak.size) {
        // Уже совпадает с .bak (вероятно уже восстанавливали) — пропускаем.
        skipped++;
        console.log(`  ↪ ${bakName} — .glb совпадает с .bak, пропуск`);
        continue;
      }
      if (!dry) {
        if (stGlb) await rename(glbPath, glbPath + ".broken");
        await rename(bakPath, glbPath);
        console.log(`  ✓ ${path.basename(glbPath)} ← ${bakName} (битый → .broken, ${stBak.size}b)`);
      } else {
        console.log(`  • ${path.basename(glbPath)} ← ${bakName} (DRY)`);
      }
      restored++;
    } catch (e) {
      failed++;
      console.error(`  ✗ ${bakName}: ${(e as Error).message}`);
    }
  }
  return { restored, skipped, failed };
}

async function main() {
  let r = 0, s = 0, f = 0;
  for (const d of SCAN_DIRS) {
    const x = await processDir(d);
    r += x.restored; s += x.skipped; f += x.failed;
  }
  console.log(`\nИтого. Восстановлено: ${r}, пропущено: ${s}, ошибок: ${f}.${dry ? " (DRY)" : ""}`);
  if (!dry && r > 0) {
    console.log("Битые файлы остались как *.glb.broken — удалите когда убедитесь что AR работает.");
  }
}

main();
