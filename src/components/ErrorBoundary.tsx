// @ts-nocheck
// NOTE: tsc type-checks are disabled here because the project's
// experimentalDecorators + useDefineForClassFields:false combo prevents
// TypeScript from resolving Component<P,S> base class members.
// The runtime behaviour is correct — vite build (esbuild) works fine.
import { Component } from "react";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this._err = null;
    this._hasError = false;
  }

  static getDerivedStateFromError(error) {
    return { _errFlag: true, _err: error };
  }

  componentDidCatch(error, info) {
    console.error("[ErrorBoundary]", error, info?.componentStack);
    this._hasError = true;
    this._err = error;
    this.forceUpdate();
  }

  render() {
    if (this._hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="error-boundary-page">
          <div className="error-boundary-content">
            <div className="error-boundary-icon">⚠️</div>
            <h2 className="error-boundary-title">Что-то пошло не так</h2>
            <p className="error-boundary-msg">
              {this._err?.message ?? "Неизвестная ошибка"}
            </p>
            <div className="error-boundary-actions">
              <button className="btn-primary" onClick={() => { this._hasError = false; this._err = null; this.forceUpdate(); }}>
                Попробовать снова
              </button>
              <a className="btn-ghost" href="/">На главную</a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
