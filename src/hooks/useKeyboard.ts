/**
 * Global keyboard shortcuts — desktop power-user experience.
 * Shows shortcut hint on ? key. Navigation shortcuts for main routes.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const SHORTCUTS = [
  { keys: "G H",  label: "На главную",       path: "/" },
  { keys: "G C",  label: "Каталог входных",  path: "/doors/entrance" },
  { keys: "G I",  label: "Каталог межкомн.", path: "/doors/interior" },
  { keys: "G W",  label: "Избранное",        path: "/wishlist" },
  { keys: "G D",  label: "Дашборд",          path: "/dashboard" },
  { keys: "G A",  label: "Аналитика",        path: "/analytics" },
  { keys: "G S",  label: "Настройки",        path: "/settings" },
  { keys: "?",    label: "Показать шорткаты", path: "" },
];

export function useKeyboard() {
  const navigate = useNavigate();
  const [showHelp, setShowHelp] = useState(false);
  const pending = { current: "" };

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;

    const onKey = (e: KeyboardEvent) => {
      // Ignore when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const key = e.key.toLowerCase();

      if (key === "?") {
        setShowHelp(v => !v);
        return;
      }
      if (key === "escape") {
        setShowHelp(false);
        return;
      }

      // Two-key sequences: g then h/c/i/w/d/a/s
      if (key === "g") {
        pending.current = "g";
        clearTimeout(timeout);
        timeout = setTimeout(() => { pending.current = ""; }, 1500);
        return;
      }
      if (pending.current === "g") {
        clearTimeout(timeout);
        pending.current = "";
        const map: Record<string, string> = {
          h: "/", c: "/doors/entrance", i: "/doors/interior",
          w: "/wishlist", d: "/dashboard", a: "/analytics", s: "/settings",
        };
        if (map[key]) { navigate(map[key]); setShowHelp(false); }
        return;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(timeout); };
  }, [navigate]);

  return { showHelp, setShowHelp, SHORTCUTS };
}
