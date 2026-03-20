export function HomeScreen({ onScan }: { onScan: () => void }) {
  return (
    <div className="home">
      <div className="home-logo">
        Design<span className="home-logo-ar">AR</span>
      </div>

      <div className="home-content">
        <h1 className="home-title">
          Мебель<br />в вашей<br />комнате
        </h1>
        <p className="home-subtitle">
          AI подберёт и расставит<br />— вам только нажать
        </p>
      </div>

      <div className="home-action">
        <button className="scan-btn" onClick={onScan}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M3 7V5a2 2 0 0 1 2-2h2" />
            <path d="M17 3h2a2 2 0 0 1 2 2v2" />
            <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
            <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
          </svg>
          Сканировать комнату
        </button>
        <p className="home-hint">Работает без приложения · Нужна камера</p>
      </div>
    </div>
  );
}
