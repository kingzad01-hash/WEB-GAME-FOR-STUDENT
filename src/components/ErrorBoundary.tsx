import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Terjadi gangguan ringan pada halaman Buku Perjalanan.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        friendly = 'Akses catatan perkemahan terhambat. Coba muat ulang halaman.';
      }
    } catch {
      if (error.message && error.message.length < 160) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary menangkap gangguan:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen watercolor-canvas flex items-center justify-center p-6">
          <div className="paper-card rounded-3xl max-w-md w-full p-7 text-center space-y-4">
            <h1 className="text-2xl font-semibold text-[#2E3A40]">
              Halaman Buku Sedikit Terlipat
            </h1>
            <p className="text-sm leading-relaxed text-[#5A6A72]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#43684B] text-[#FBF7EE] text-sm font-medium hover:bg-[#36553D] transition-colors whitespace-nowrap"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
