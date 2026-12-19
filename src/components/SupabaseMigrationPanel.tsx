import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  Database,
  RefreshCw,
} from 'lucide-react';
import { isFirestoreQuotaError } from '../lib/firebase';
import {
  MigrationStageResult,
  SupabaseMigrationStats,
  fetchSupabaseMigrationStats,
  migrateStage1FromFirestoreToSupabase,
  migrateStage2FromFirestoreToSupabase,
  migrateStage3FromFirestoreToSupabase,
} from '../services/supabaseMigration';

interface SupabaseMigrationPanelProps {
  user: User | null;
  mode: 'admin' | 'pimpinan';
}

const TABLE_LABELS: Record<string, string> = {
  allowed_accounts: 'Akun Terpilih',
  user_profiles: 'Profil Pengguna',
  monitoring_peralatan: 'Monitoring Peralatan',
  monitoring_kebersihan: 'Monitoring Kebersihan',
  shared_belanja: 'Belanja Bersama (Kasir)',
  workspace_months: 'Workspace Bulanan',
  workspace_configs: 'Harga & HPP',
  pimpinan_payroll: 'Payroll Pimpinan',
  pimpinan_rfid_cards: 'Kartu RFID',
  pimpinan_rfid_logs: 'Log Tap RFID',
  pimpinan_rfid_config: 'Konfigurasi RFID',
};

export const SupabaseMigrationPanel: React.FC<SupabaseMigrationPanelProps> = ({
  user,
  mode,
}) => {
  const [stats, setStats] = useState<SupabaseMigrationStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyStage, setBusyStage] = useState<1 | 2 | 3 | null>(null);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<MigrationStageResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchSupabaseMigrationStats(user);
      setStats(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengecek status koneksi Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleMigrate = async (stage: 1 | 2 | 3) => {
    if (!user || busyStage !== null) return;
    setBusyStage(stage);
    setResultMsg(null);
    setErrorMsg(null);
    setProgressMsg('Memulai penyalinan data dari Firestore ke Supabase...');
    try {
      let res: MigrationStageResult;
      if (stage === 1) {
        res = await migrateStage1FromFirestoreToSupabase(user, setProgressMsg);
      } else if (stage === 2) {
        res = await migrateStage2FromFirestoreToSupabase(user, setProgressMsg);
      } else {
        res = await migrateStage3FromFirestoreToSupabase(user, setProgressMsg);
      }
      setResultMsg(res);
      await loadStats();
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        setErrorMsg(
          'Kuota harian Firestore sedang habis saat membaca data lama. Silakan coba salin ulang setelah kuota direset (±15.00 WIB).'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal menyalin data dari Firestore ke Supabase.'
        );
      }
    } finally {
      setBusyStage(null);
      setProgressMsg(null);
    }
  };

  if (!user) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4 text-teal-700" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Migrasi Database Supabase
              {stats?.configured ? ` — Tahap ${stats.phase} Aktif` : ''}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'admin'
                ? 'Cek jumlah baris di Supabase dan salin data lama dari Firestore sebelum menaikkan SUPABASE_MIGRATION_PHASE.'
                : 'Salin data Payroll & RFID dari Firestore ke Supabase sebelum mengaktifkan Tahap 3.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loading || busyStage !== null}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Cek Status</span>
        </button>
      </div>

      {stats && !stats.configured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          Server saat ini belum memiliki konfigurasi <strong>SUPABASE_URL</strong> &amp;{' '}
          <strong>SUPABASE_SERVICE_ROLE_KEY</strong>, sehingga aplikasi masih berjalan di Firestore.
        </div>
      )}

      {stats?.configured && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {Object.entries(stats.counts).map(([table, count]) => (
              <div
                key={table}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <div className="text-[11px] text-slate-500 truncate">
                  {TABLE_LABELS[table] ?? table}
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5 font-mono">
                  {count === null ? 'Error' : `${count} baris`}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            {mode === 'admin' ? (
              <>
                <button
                  type="button"
                  disabled={busyStage !== null}
                  onClick={() => void handleMigrate(1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white disabled:opacity-60 transition-colors"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>
                    {busyStage === 1
                      ? 'Menyalin Tahap 1...'
                      : 'Salin Data Tahap 1 (Akun & Monitoring)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busyStage !== null}
                  onClick={() => void handleMigrate(2)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-xs font-semibold text-white disabled:opacity-60 transition-colors"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>
                    {busyStage === 2
                      ? 'Menyalin Tahap 2...'
                      : 'Salin Data Tahap 2 (Belanja, Stok & HPP)'}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busyStage !== null}
                onClick={() => void handleMigrate(3)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white disabled:opacity-60 transition-colors"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>
                  {busyStage === 3
                    ? 'Menyalin Tahap 3...'
                    : 'Salin Data Tahap 3 (Payroll & RFID)'}
                </span>
              </button>
            )}
          </div>
        </>
      )}

      {progressMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800">
          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{progressMsg}</span>
        </div>
      )}

      {resultMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{resultMsg.summary}</span>
          </div>
          <div className="pl-5 text-emerald-700">
            {resultMsg.details.join(' · ')}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
