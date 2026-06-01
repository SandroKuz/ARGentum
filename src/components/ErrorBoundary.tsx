/**
 * ErrorBoundary — catches React render errors and shows a recovery UI.
 *
 * Written as a class component (required by React's error boundary API).
 * Typed explicitly to work around the tsconfig combination:
 *   experimentalDecorators:true + useDefineForClassFields:false
 * which prevents TypeScript from resolving Component<P,S> member types.
 * We avoid the issue by declaring state & instance fields inline.
 */
import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}
interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    // Don't blank the page for third-party-injected errors that have nothing
    // to do with our code (see main.tsx — Mi Browser / MIUI WebView injects
    // a "photoMode"-using helper that ReferenceErrors on some builds).
    // Window-level error listener already preventDefault'd it; this is the
    // second line of defence for the rare case the error reaches React first.
    if (error?.message && /\bphotoMode\b|\bMiuiVideo|MIUI helper|miui_browser/i.test(error.message)) {
      return { hasError: false, error: null };
    }
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: { componentStack?: string }) {
    if (import.meta.env.DEV) {
      console.error("[ErrorBoundary]", error.message, info?.componentStack ?? "");
    }
    // Report to Sentry in production (graceful — works even if @sentry/react not installed)
    if (import.meta.env.PROD) {
      import("@sentry/react")
        .then(Sentry => Sentry.captureException(error, {
          extra: { componentStack: info?.componentStack },
        }))
        .catch(() => {/* Sentry not configured — safe no-op */});
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="error-boundary-page">
          <div className="error-boundary-content">
            <div className="error-boundary-icon">⚠️</div>
            <h2 className="error-boundary-title">Что-то пошло не так</h2>
            <p className="error-boundary-msg">
              {this.state.error?.message ?? "Неизвестная ошибка"}
            </p>
            <div className="error-boundary-actions">
              <button className="btn-primary" onClick={this.handleReset}>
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
