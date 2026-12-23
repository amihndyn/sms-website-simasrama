import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'Terjadi gangguan tak terduga pada aplikasi.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType && parsed.error) {
        message = `Operasi ${parsed.operationType} pada "${parsed.path || 'database'}" ditolak: ${parsed.error}`;
      }
    } catch {
      // Plain error string
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('SIMAS ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F2F3F5] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DFE2E8] rounded-xl p-8">
            <div className="w-11 h-11 rounded-lg bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center mb-5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-semibold text-[#243B64] mb-2">
              Terjadi Kendala Akses Data
            </h1>
            <p className="text-sm text-[#616773] leading-relaxed mb-6 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#243B64] text-white rounded-lg hover:bg-[#1B2D4E] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
