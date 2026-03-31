import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Log to console for debugging; in prod pipe to Sentry/etc.
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  reset = () => this.setState({ hasError: false, error: undefined });

  render() {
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
              <button className="btn-primary" onClick={this.reset}>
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
