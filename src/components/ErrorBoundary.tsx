import React from 'react';
import {
  FIREBASE_CONSOLE_UPGRADE_URL,
  isFirestoreOfflineError,
} from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Terjadi kesalahan pada aplikasi.';
    let displayMsg = raw;
    let isQuota = raw.includes('Quota exceeded');

    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        displayMsg = parsed.error;
        isQuota = parsed.error.includes('Quota exceeded');
      }
    } catch {
      // Keep raw error message
    }

    if (isFirestoreOfflineError(error)) {
      displayMsg =
        'Koneksi ke server database terputus atau belum merespons. Periksa koneksi internet Anda lalu muat ulang halaman.';
    }

    return {
      hasError: true,
      message: displayMsg,
      isQuotaError: isQuota,
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#f4f6f9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h1 className="text-base font-bold text-slate-900">
            {this.state.isQuotaError
              ? 'Batas Kuota Harian Tercapai'
              : 'Terjadi Kendala Koneksi Data'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {this.state.isQuotaError
              ? 'Kuota harian database tercapai dan akan direset otomatis keesokan harinya (midnight Pacific).'
              : this.state.message}
          </p>
          {this.state.isQuotaError && (
            <a
              href={FIREBASE_CONSOLE_UPGRADE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-semibold text-teal-700 hover:underline"
            >
              Kelola Paket Database Firebase →
            </a>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#1e293b] hover:bg-slate-800 rounded-lg transition-colors"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      </div>
    );
  }
}
