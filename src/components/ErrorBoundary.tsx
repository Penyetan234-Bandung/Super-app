import React from 'react';
import {
  FIREBASE_CONSOLE_UPGRADE_URL,
  isFirestoreOfflineError,
  isFirestoreQuotaError,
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
    const isQuota = isFirestoreQuotaError(error);

    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        displayMsg = parsed.error;
      }
    } catch {
      // Keep raw error message
    }

    if (isQuota) {
      displayMsg =
        'Kuota harian database Firestore telah habis. Kuota direset otomatis setiap hari (tengah malam waktu Pacific / sekitar pukul 15.00 WIB), atau aktifkan billing pada proyek Firebase untuk melanjutkan tanpa menunggu reset.';
    } else if (isFirestoreOfflineError(error)) {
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
            {this.state.message}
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
