import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Beklenmeyen hata:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
          <AlertTriangle size={32} strokeWidth={1.5} style={{ color: '#c43d3d' }} className="mb-3" />
          <h1 className="text-lg font-semibold text-ink">Beklenmeyen bir hata oluştu</h1>
          <p className="mt-1.5 max-w-sm text-sm text-slate">
            Sayfa yüklenirken bir sorun çıktı. Yeniden yükleyip tekrar deneyebilirsiniz.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 rounded bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-light"
          >
            Sayfayı Yenile
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
