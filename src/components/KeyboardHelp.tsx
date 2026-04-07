import { useKeyboard } from "../hooks/useKeyboard";

export function KeyboardHelp() {
  const { showHelp, setShowHelp, SHORTCUTS } = useKeyboard();

  if (!showHelp) return null;

  return (
    <div className="kbd-overlay" onClick={() => setShowHelp(false)}>
      <div className="kbd-modal" onClick={e => e.stopPropagation()}>
        <div className="kbd-header">
          <p className="kbd-title">Клавиатурные ярлыки</p>
          <button className="kbd-close" onClick={() => setShowHelp(false)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="kbd-list">
          {SHORTCUTS.map(s => (
            <div key={s.keys} className="kbd-row">
              <div className="kbd-keys">
                {s.keys.split(" ").map((k, i) => (
                  <span key={i}>
                    <kbd className="kbd-key">{k}</kbd>
                    {i < s.keys.split(" ").length - 1 && <span className="kbd-then">then</span>}
                  </span>
                ))}
              </div>
              <span className="kbd-label">{s.label}</span>
            </div>
          ))}
        </div>
        <p className="kbd-hint">Нажмите <kbd className="kbd-key">?</kbd> чтобы показать/скрыть · <kbd className="kbd-key">Esc</kbd> закрыть</p>
      </div>
    </div>
  );
}
