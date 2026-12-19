import React, { useCallback, useEffect, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  ProvisionAccountResult,
  auth,
  isFirestoreOfflineError,
  provisionEmailPasswordUser,
} from '../lib/firebase';
import {
  AllowedAccountRecord,
  BOOTSTRAPPED_ADMIN_EMAIL,
  listAllowedAccounts,
  normalizeAccessRole,
  removeAllowedAccount,
  upsertAllowedAccount,
} from '../services/firestoreSync';
import { AccessRole } from '../types';
import { SupabaseMigrationPanel } from './SupabaseMigrationPanel';

interface AllowedAccountsManagerProps {
  currentUserEmail: string;
}

function formatRoleLabel(role: AccessRole): string {
  if (role === 'admin') return 'Admin';
  if (role === 'pimpinan') return 'Pimpinan';
  if (role === 'kasir') return 'Kasir';
  if (role === 'karyawan') return 'Karyawan';
  return 'Operator';
}

export const AllowedAccountsManager: React.FC<AllowedAccountsManagerProps> = ({
  currentUserEmail,
}) => {
  const [accounts, setAccounts] = useState<AllowedAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newRole, setNewRole] = useState<AccessRole>('user');

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listAllowedAccounts(currentUserEmail);
      setAccounts(list);
    } catch (err) {
      setErrorMsg(
        isFirestoreOfflineError(err)
          ? 'Koneksi ke server database sedang offline atau terganggu. Periksa internet lalu klik Muat Ulang.'
          : 'Gagal memuat daftar akun terpilih. Pastikan koneksi stabil.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUserEmail]);

  useEffect(() => {
    void fetchAccounts();
  }, [fetchAccounts]);

  const getProvisionErrorMessage = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    switch (code) {
      case 'auth/invalid-email':
        return 'Format alamat email tidak valid.';
      case 'auth/weak-password':
        return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
      case 'auth/operation-not-allowed':
        return 'Metode login Email & Password belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password).';
      case 'auth/network-request-failed':
        return 'Koneksi internet bermasalah saat mendaftarkan akun. Coba lagi.';
      default:
        return err instanceof Error
          ? err.message
          : 'Gagal menyimpan akun terpilih.';
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedEmail = newEmail.trim().toLowerCase();
    const trimmedLabel = newLabel.trim() || 'Operator Penyetan 234';
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }
    if (newPassword.length > 0 && newPassword.length < 6) {
      setErrorMsg('Password minimal harus terdiri dari 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      let provisionOutcome: ProvisionAccountResult | null = null;

      if (newPassword.length >= 6) {
        provisionOutcome = await provisionEmailPasswordUser({
          email: trimmedEmail,
          password: newPassword,
          displayName: trimmedLabel,
        });
      }

      await upsertAllowedAccount({
        email: trimmedEmail,
        label: trimmedLabel,
        role: newRole,
        active: true,
        addedBy: currentUserEmail,
      });

      setNewEmail('');
      setNewPassword('');
      setShowNewPassword(false);
      setNewLabel('');
      setNewRole('user');

      if (!provisionOutcome) {
        setSuccessMsg(
          `Akses untuk ${trimmedEmail} berhasil disimpan dan langsung aktif (login Google atau aktivasi mandiri).`
        );
      } else if (provisionOutcome.status === 'already_exists_verified') {
        setSuccessMsg(
          `${trimmedEmail} ditambahkan ke daftar akun terpilih dan sudah terverifikasi sebelumnya sehingga siap langsung login.`
        );
      } else if (provisionOutcome.status === 'already_exists_different_auth') {
        setSuccessMsg(
          `${trimmedEmail} ditambahkan ke daftar akun terpilih. Email ini sudah terdaftar sebelumnya (jika lupa sandi, klik Reset Sandi atau masuk dengan Google).`
        );
      } else if (provisionOutcome.verificationSent) {
        setSuccessMsg(
          `Akun ${trimmedEmail} berhasil didaftarkan & diizinkan. Email verifikasi telah dikirim ke ${trimmedEmail} — minta pengguna cek Inbox atau folder Spam/Promosi (atau langsung klik Masuk dengan Google jika memakai Gmail).`
        );
      } else {
        setErrorMsg(
          provisionOutcome.verificationError
            ? `Akun ${trimmedEmail} sudah dibuat & diizinkan, namun email verifikasi gagal dikirim: ${provisionOutcome.verificationError} Jika memakai Gmail, pengguna bisa langsung klik "Masuk dengan Google".`
            : `Akun ${trimmedEmail} sudah dibuat & diizinkan, namun email verifikasi belum terkirim. Pengguna dapat menekan "Kirim Ulang Email Verifikasi" saat login pertama atau langsung "Masuk dengan Google".`
        );
      }

      await fetchAccounts();
    } catch (err) {
      setErrorMsg(getProvisionErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetPassword = async (acc: AllowedAccountRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(acc.id);
    try {
      await sendPasswordResetEmail(auth, acc.email);
      setSuccessMsg(
        `Tautan reset password telah dikirim ke ${acc.email}.`
      );
    } catch (err) {
      setErrorMsg(getProvisionErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (acc: AllowedAccountRecord) => {
    if (acc.email === BOOTSTRAPPED_ADMIN_EMAIL) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(acc.id);
    try {
      await upsertAllowedAccount({
        email: acc.email,
        label: acc.label,
        role: acc.role,
        active: !acc.active,
        addedBy: currentUserEmail,
      });
      setSuccessMsg(
        acc.active
          ? `Akses login ${acc.email} dinonaktifkan.`
          : `Akses login ${acc.email} diaktifkan kembali.`
      );
      await fetchAccounts();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui status akun.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleChangeRole = async (
    acc: AllowedAccountRecord,
    nextRole: AccessRole
  ) => {
    if (acc.email === BOOTSTRAPPED_ADMIN_EMAIL || acc.role === nextRole) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(acc.id);
    try {
      await upsertAllowedAccount({
        email: acc.email,
        label: acc.label,
        role: nextRole,
        active: acc.active,
        addedBy: currentUserEmail,
      });
      setSuccessMsg(
        `Peran ${acc.email} diubah menjadi ${formatRoleLabel(nextRole)}.`
      );
      await fetchAccounts();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengubah peran akun.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (acc: AllowedAccountRecord) => {
    if (acc.email === BOOTSTRAPPED_ADMIN_EMAIL) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(acc.id);
    try {
      await removeAllowedAccount(acc.id);
      setConfirmDeleteId(null);
      setSuccessMsg(`${acc.email} telah dihapus dari daftar akun terpilih.`);
      await fetchAccounts();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus akun terpilih.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = accounts.filter((a) => a.active).length;

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-teal-700" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              Daftar Akun Terpilih (Kontrol Akses)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              Hanya email yang terdaftar dan berstatus aktif di sini yang dapat
              masuk dan mengakses data operasional Penyetan 234. Akun di luar
              daftar ini otomatis ditolak oleh sistem autentikasi dan aturan
              database.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 tabular-nums">
            <span className="font-bold text-slate-900">{activeCount}</span>{' '}
            akun aktif
          </div>
          <button
            type="button"
            onClick={() => void fetchAccounts()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Add / Register Approved Account Form */}
      <form
        onSubmit={handleAddAccount}
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Daftarkan &amp; Izinkan Akun Manual
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Isi email dan password untuk langsung membuat akun login karyawan,
            atau kosongkan password jika akun akan masuk memakai Google.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-4 space-y-1">
            <label
              htmlFor="allowed-email"
              className="block text-xs font-semibold text-slate-700"
            >
              Alamat Email
            </label>
            <input
              id="allowed-email"
              type="email"
              required
              autoComplete="off"
              maxLength={254}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="contoh@gmail.com"
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="lg:col-span-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="allowed-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Password Login
              </label>
              <span className="text-[11px] text-slate-400">
                {newPassword.length > 0 && newPassword.length < 6
                  ? 'Min. 6 karakter'
                  : 'Opsional'}
              </span>
            </div>
            <div className="relative">
              <input
                id="allowed-password"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 6 karakter"
                className="w-full min-h-[40px] pl-3 pr-10 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={
                  showNewPassword
                    ? 'Sembunyikan password'
                    : 'Tampilkan password'
                }
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              >
                {showNewPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-1">
            <label
              htmlFor="allowed-label"
              className="block text-xs font-semibold text-slate-700"
            >
              Nama / Jabatan
            </label>
            <input
              id="allowed-label"
              type="text"
              maxLength={120}
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Contoh: Kepala Dapur / Kasir"
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label
              htmlFor="allowed-role"
              className="block text-xs font-semibold text-slate-700"
            >
              Peran
            </label>
            <select
              id="allowed-role"
              value={newRole}
              onChange={(e) =>
                setNewRole(normalizeAccessRole(e.target.value))
              }
              className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            >
              <option value="user">Operator</option>
              <option value="kasir">Kasir</option>
              <option value="karyawan">Karyawan</option>
              <option value="admin">Admin</option>
              <option value="pimpinan">Pimpinan</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-500">
            Peran <span className="font-semibold text-slate-700">Kasir</span>{' '}
            hanya membuka Daftar Belanja Harian. Peran{' '}
            <span className="font-semibold text-slate-700">Karyawan</span> hanya
            membuka Monitoring Peralatan &amp; Monitoring Kebersihan.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>
              {submitting
                ? 'Mendaftarkan...'
                : newPassword.length > 0
                  ? 'Daftarkan & Izinkan Akun'
                  : 'Izinkan Akun'}
            </span>
          </button>
        </div>
      </form>

      {/* Accounts List (Mobile Cards + Desktop Table) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Daftar Email Terotorisasi
          </span>
          <span className="text-xs text-slate-500 tabular-nums">
            Total {accounts.length} akun
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Memuat daftar akun terpilih...
          </div>
        ) : accounts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada akun tambahan. Admin utama tetap dapat masuk secara otomatis.
          </div>
        ) : (
          <>
            {/* Mobile Vertical Cards */}
            <div className="md:hidden divide-y divide-slate-200">
              {accounts.map((acc) => {
                const isRootAdmin = acc.email === BOOTSTRAPPED_ADMIN_EMAIL;
                const isRowBusy = busyId === acc.id;
                return (
                  <div key={acc.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 break-all">
                          {acc.email}
                        </p>
                        <p className="text-xs text-slate-600">
                          {acc.label || 'Operator Penyetan 234'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold ${
                          acc.active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {acc.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700">
                        Peran:{' '}
                        <span className="font-semibold text-slate-900">
                          {isRootAdmin
                            ? 'Admin Utama'
                            : formatRoleLabel(acc.role)}
                        </span>
                      </span>
                      {acc.addedBy && (
                        <span className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          Oleh: {acc.addedBy}
                        </span>
                      )}
                    </div>

                    {isRootAdmin ? (
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Akun Admin Utama dilindungi permanen</span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => void handleToggleActive(acc)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          {acc.active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <select
                          aria-label={`Ubah peran ${acc.email}`}
                          disabled={isRowBusy}
                          value={acc.role}
                          onChange={(e) =>
                            void handleChangeRole(
                              acc,
                              normalizeAccessRole(e.target.value)
                            )
                          }
                          className="min-h-[34px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 outline-none focus:border-teal-600"
                        >
                          <option value="user">Operator</option>
                          <option value="kasir">Kasir</option>
                          <option value="karyawan">Karyawan</option>
                          <option value="admin">Admin</option>
                          <option value="pimpinan">Pimpinan</option>
                        </select>
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => void handleSendResetPassword(acc)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Reset Sandi</span>
                        </button>
                        {confirmDeleteId === acc.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => void handleDelete(acc)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white"
                            >
                              Yakin Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 text-xs text-slate-600"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => setConfirmDeleteId(acc.id)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Nama / Jabatan</th>
                    <th className="px-4 py-2.5">Peran</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Ditambahkan Oleh</th>
                    <th className="px-4 py-2.5 text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {accounts.map((acc) => {
                    const isRootAdmin = acc.email === BOOTSTRAPPED_ADMIN_EMAIL;
                    const isRowBusy = busyId === acc.id;
                    return (
                      <tr key={acc.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {acc.email}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {acc.label || 'Operator Penyetan 234'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded font-semibold text-[11px] ${
                              isRootAdmin || acc.role === 'admin'
                                ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                : acc.role === 'pimpinan'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : acc.role === 'kasir'
                                    ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                    : acc.role === 'karyawan'
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {isRootAdmin
                              ? 'Admin Utama'
                              : formatRoleLabel(acc.role)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold text-[11px] ${
                              acc.active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {acc.active ? (
                              <UserCheck className="w-3 h-3" />
                            ) : (
                              <UserX className="w-3 h-3" />
                            )}
                            <span>{acc.active ? 'Aktif' : 'Nonaktif'}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {acc.addedBy || '-'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isRootAdmin ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Lock className="w-3.5 h-3.5" />
                              <span>Dilindungi</span>
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => void handleToggleActive(acc)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 transition-colors"
                              >
                                {acc.active ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              <select
                                aria-label={`Ubah peran ${acc.email}`}
                                disabled={isRowBusy}
                                value={acc.role}
                                onChange={(e) =>
                                  void handleChangeRole(
                                    acc,
                                    normalizeAccessRole(e.target.value)
                                  )
                                }
                                className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 outline-none focus:border-teal-600 transition-colors"
                              >
                                <option value="user">Operator</option>
                                <option value="kasir">Kasir</option>
                                <option value="karyawan">Karyawan</option>
                                <option value="admin">Admin</option>
                                <option value="pimpinan">Pimpinan</option>
                              </select>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => void handleSendResetPassword(acc)}
                                title="Kirim tautan reset password ke email ini"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 transition-colors"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>Reset Sandi</span>
                              </button>
                              {confirmDeleteId === acc.id ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isRowBusy}
                                    onClick={() => void handleDelete(acc)}
                                    className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-[11px] font-semibold text-white transition-colors"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-md border border-slate-200 text-[11px] text-slate-600 hover:bg-slate-50"
                                  >
                                    Batal
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => setConfirmDeleteId(acc.id)}
                                  title="Hapus akun dari daftar terpilih"
                                  className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <SupabaseMigrationPanel user={auth.currentUser} mode="admin" />
    </div>
  );
};
