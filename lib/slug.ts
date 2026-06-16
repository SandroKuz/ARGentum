/**
 * slugifyAscii — кириллица → латиница + только ASCII-safe слаг для имён файлов.
 *
 * КРИТИЧНО для GLB-моделей: Google Scene Viewer (Android) URI-парсит путь через
 * intent://, и при попадании non-ASCII символов в URL «теряет» файл и
 * показывает «Загрузка не выполнена / При загрузке объекта возникла ошибка».
 * Раньше слаг разрешал [а-я], из-за чего файлы типа /models/диван-xxx.glb
 * корректно отдавались nginx, но Scene Viewer не мог их открыть.
 */
const TRANSLIT: Record<string, string> = {
  а: "a",  б: "b", в: "v",  г: "g",  д: "d",  е: "e",  ё: "e",  ж: "zh", з: "z",
  и: "i",  й: "i", к: "k",  л: "l",  м: "m",  н: "n",  о: "o",  п: "p",  р: "r",
  с: "s",  т: "t", у: "u",  ф: "f",  х: "h",  ц: "c",  ч: "ch", ш: "sh", щ: "sch",
  ъ: "",   ы: "y", ь: "",   э: "e",  ю: "yu", я: "ya",
};

export function slugifyAscii(input: string, maxLen = 60, fallback = "model"): string {
  const lower = (input ?? "").toLowerCase();
  const transliterated = lower.split("").map(ch => TRANSLIT[ch] ?? ch).join("");
  const slug = transliterated
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen);
  return slug || fallback;
}
