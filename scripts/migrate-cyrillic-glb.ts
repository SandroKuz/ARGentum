#!/usr/bin/env tsx
/**
 * migrate-cyrillic-glb — переименовать существующие GLB-файлы с кириллицей
 * в имени в ASCII-only. Scene Viewer (Android) не открывает GLB с non-ASCII
 * символами в URL → пользователь видит «Загрузка не выполнена».
 *
 * Скрипт:
 *   1) Находит products где basename(model_url) содержит non-ASCII.
 *   2) Транслитерирует имя в ASCII (тот же lib/slug.ts что в загрузках).
 *   3) Переименовывает файл на диске и обновляет model_url в БД.
 *
 * Использование:  npx tsx scripts/migrate-cyrillic-glb.ts
 *               [--dry] чтобы только показать, что будет сделано.
 */
import Database from "better-sqlite3";
import path from "path";
import { existsSync, renameSync } from "fs";
import { slugifyAscii } from "../lib/slug.js";

const DB_PATH = process.env.DB_PATH || "database.db";
const dry = process.argv.includes("--dry");
const PUBLIC_MODELS = path.resolve("public/models");

const db = new Database(DB_PATH);
const rows = db.prepare("SELECT id, name, model_url FROM products WHERE model_url LIKE '/models/%'").all() as {
  id: number; name: string; model_url: string;
}[];

let fixed = 0, missing = 0, ok = 0;
for (const r of rows) {
  const base = path.basename(r.model_url);
  if (/^[\x00-\x7F]+$/.test(base)) { ok++; continue; } // ASCII-only, fine

  const ext = base.match(/\.(glb|gltf)$/i)?.[1] ?? "glb";
  // Сохраняем суффикс-хэш если он есть (последние 8 hex), иначе генерируем.
  const m = base.match(/-([0-9a-f]{8})\.(glb|gltf)$/i);
  const suffix = m ? m[1] : Math.random().toString(16).slice(2, 10);
  const newBase = `${slugifyAscii(r.name)}-${suffix}.${ext}`;
  const newUrl  = `/models/${newBase}`;

  const oldPath = path.join(PUBLIC_MODELS, base);
  const newPath = path.join(PUBLIC_MODELS, newBase);

  if (!existsSync(oldPath)) {
    console.warn(`[id=${r.id}] FILE MISSING на диске: ${oldPath}`);
    missing++;
    continue;
  }

  console.log(`[id=${r.id}] ${base}  →  ${newBase}`);
  if (!dry) {
    renameSync(oldPath, newPath);
    db.prepare("UPDATE products SET model_url = ? WHERE id = ?").run(newUrl, r.id);
  }
  fixed++;
}

console.log(`\nГотово. ASCII уже: ${ok}, переименовано: ${fixed}, файлов нет: ${missing}.${dry ? " (DRY)" : ""}`);
