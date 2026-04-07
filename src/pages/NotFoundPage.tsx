import { Link } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";

export function NotFoundPage() {
  return (
    <div className="notfound-page">
      <MetaTags title="404 — Страница не найдена" description="Страница была удалена, перемещена или никогда не существовала." />
      <div className="notfound-content">
        <div className="notfound-icon">🚪</div>
        <h1 className="notfound-code">404</h1>
        <p className="notfound-title">Эта дверь не существует</p>
        <p className="notfound-sub">
          Страница была удалена, перемещена или никогда не существовала.
        </p>
        <div className="notfound-actions">
          <Link to="/" className="btn-primary">На главную</Link>
          <Link to="/doors/entrance" className="btn-ghost">Каталог дверей</Link>
        </div>
      </div>
    </div>
  );
}
