import React, { useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import kitchenPrepImg from '../assets/images/penyetan_kitchen_prep_1796643716909.jpg';
import {
  FIREBASE_CONSOLE_UPGRADE_URL,
  auth,
  googleProvider,
  sendVerificationEmailSafe,
} from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

type AuthMode = 'login' | 'activate' | 'reset';

interface LoginScreenProps {
  pendingVerificationUser?: User | null;
  deniedUser?: User | null;
  accessErrorMsg?: string | null;
  isQuotaError?: boolean;
  onVerifiedRefresh?: () => Promise<boolean>;
  onRetryAccessCheck?: () => void;
  onClearCachedAndSignOut?: () => Promise<void>;
}

const REMEMBERED_EMAIL_KEY = 'penyetan234_remembered_email_v1';

const WORKSPACE_MODULES = [
  {
    num: '01',
    title: 'Belanja Harian & Rekap',
    desc: 'Pencatatan belanja harian terstruktur dan ringkasan pengeluaran.',
  },
  {
    num: '02',
    title: 'Stok Akhir & Matang',
    desc: 'Kontrol stok bahan baku, sambal, dan lauk matang per periode.',
  },
  {
    num: '03',
    title: 'Monitoring Stok Harian',
    desc: 'Pelacakan stok awal otomatis, produksi, PLU kasir, dan selisih.',
  },
  {
    num: '04',
    title: 'Kalkulasi HPP Menu',
    desc: 'Perhitungan harga pokok sayuran, sambal, lauk, dan paket naskot.',
  },
];

function getFirebaseAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  const host =
    typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau password tidak sesuai. Periksa kembali atau gunakan Reset Password.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk atau gunakan Reset Password.';
    case 'auth/weak-password':
      return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Tunggu beberapa menit sebelum mencoba lagi.';
    case 'auth/unauthorized-domain':
      return host
        ? `Domain "${host}" belum diizinkan di Firebase Authentication. Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains, atau buka aplikasi melalui domain resmi (penyetansuperapp.vercel.app).`
        : 'Domain ini belum diizinkan di Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/network-request-failed':
      return 'Koneksi ke server login terputus atau terblokir (auth/network-request-failed). Pastikan internet stabil, nonaktifkan VPN/AdBlocker/ekstensi privasi, atau coba ganti jaringan/DNS (mis. hotspot HP).';
    case 'auth/operation-not-allowed':
      return 'Metode login ini belum diaktifkan di Firebase Console (Authentication → Sign-in method).';
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return 'Browser atau mode privasi saat ini membatasi penyimpanan sesi login. Izinkan cookies/storage atau buka di jendela browser biasa.';
    case 'auth/app-not-authorized':
    case 'auth/invalid-api-key':
      return `Konfigurasi Firebase Authentication tidak valid (${code}). Hubungi administrator.`;
    case 'auth/internal-error':
      return 'Terjadi kesalahan internal dari server login Firebase (auth/internal-error). Coba muat ulang halaman atau masuk lewat domain resmi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum proses selesai. Jika Anda membukanya dari preview AI Studio atau terhalang pemblokir pop-up, buka aplikasi di tab baru lalu coba lagi.';
    case 'auth/cancelled-popup-request':
      return 'Proses pop-up login Google dibatalkan karena ada permintaan login lain. Klik "Masuk dengan Google" satu kali saja.';
    case 'auth/popup-blocked':
      return 'Pop-up login diblokir browser. Izinkan pop-up atau buka aplikasi di tab baru untuk melanjutkan.';
    case 'auth/account-exists-with-different-credential':
      return 'Email ini sudah terhubung dengan metode login lain. Gunakan metode login yang sesuai.';
    case 'auth/user-disabled':
      return 'Akun ini sedang dinonaktifkan. Hubungi administrator operasional.';
    default:
      return code
        ? `Terjadi kendala saat autentikasi (${code}). Silakan coba lagi.`
        : 'Terjadi kendala saat autentikasi. Silakan coba lagi.';
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  pendingVerificationUser = null,
  deniedUser = null,
  accessErrorMsg = null,
  isQuotaError = false,
  onVerifiedRefresh,
  onRetryAccessCheck,
  onClearCachedAndSignOut,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [rememberEmail, setRememberEmail] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBERED_EMAIL_KEY));
    } catch {
      return true;
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loadingMethod, setLoadingMethod] = useState<
    'email' | 'google' | 'reset' | 'verify' | 'resend' | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [popupIssue, setPopupIssue] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPopupIssue(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const persistRememberedEmail = (trimmedEmail: string) => {
    try {
      if (rememberEmail && trimmedEmail) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedEmail);
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
    } catch {
      // Ignore storage failures
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Masukkan email dan password Anda.');
      return;
    }

    setLoadingMethod('email');
    try {
      persistRememberedEmail(trimmedEmail);
      const cred = await signInWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      if (!cred.user.emailVerified) {
        setSuccessMsg(
          'Login berhasil. Silakan verifikasi email Anda untuk membuka workspace.'
        );
      }
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setErrorMsg('Masukkan nama lengkap Anda.');
      return;
    }
    if (!trimmedEmail) {
      setErrorMsg('Masukkan alamat email yang aktif.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password harus terdiri dari minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }

    setLoadingMethod('email');
    try {
      persistRememberedEmail(trimmedEmail);
      const cred = await createUserWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      await updateProfile(cred.user, {
        displayName: trimmedName.slice(0, 120),
      }).catch(() => {});
      const sendRes = await sendVerificationEmailSafe(cred.user);
      if (sendRes.sent) {
        setResendCooldown(60);
        setSuccessMsg(
          `Akun dibuat. Tautan verifikasi telah dikirim ke ${trimmedEmail} (cek Inbox dan folder Spam/Promosi).`
        );
      } else {
        setErrorMsg(
          sendRes.errorMessage ||
            'Akun dibuat, namun email verifikasi gagal dikirim. Coba tekan Kirim Ulang Verifikasi.'
        );
      }
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Masukkan alamat email akun yang ingin direset.');
      return;
    }

    setLoadingMethod('reset');
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setSuccessMsg(
        `Tautan reset password telah dikirim ke ${trimmedEmail}. Periksa kotak masuk atau folder spam Anda.`
      );
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPopupIssue(false);
    setLoadingMethod('google');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request' ||
        (code === 'auth/network-request-failed' && isInIframe)
      ) {
        setPopupIssue(true);
      }
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleResendVerification = async () => {
    if (!pendingVerificationUser || resendCooldown > 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoadingMethod('resend');
    try {
      const sendRes = await sendVerificationEmailSafe(pendingVerificationUser);
      if (sendRes.sent) {
        setResendCooldown(60);
        setSuccessMsg(
          `Email verifikasi baru telah dikirim ke ${pendingVerificationUser.email}. Periksa Inbox serta folder Spam/Promosi.`
        );
      } else {
        setErrorMsg(
          sendRes.errorMessage ||
            'Gagal mengirim ulang email verifikasi. Coba beberapa saat lagi.'
        );
      }
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleCheckVerification = async () => {
    if (!onVerifiedRefresh) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoadingMethod('verify');
    try {
      const verified = await onVerifiedRefresh();
      if (!verified) {
        setErrorMsg(
          'Email belum terverifikasi. Buka tautan verifikasi di inbox atau folder spam Anda, lalu coba lagi.'
        );
      }
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleSwitchAccount = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (onClearCachedAndSignOut) {
      await onClearCachedAndSignOut();
    } else {
      await signOut(auth);
    }
    switchMode('login');
  };

  const passwordStrengthLabel =
    password.length === 0
      ? null
      : password.length < 6
        ? 'Minimal 6 karakter'
        : password.length >= 10 && /[0-9]/.test(password) && /[A-Za-z]/.test(password)
          ? 'Kuat'
          : 'Cukup';

  const isBusy = loadingMethod !== null;

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 grid lg:grid-cols-[1.08fr_1fr]">
      {/* Left Brand & Editorial Showcase Panel */}
      <section className="hidden lg:flex relative flex-col justify-between bg-[#0f172a] text-white overflow-hidden p-10 xl:p-12">
        {/* Background Editorial Photography + Contrast Scrim */}
        {!heroImgFailed ? (
          <img
            src={kitchenPrepImg}
            alt="Persiapan dapur bahan baku segar Penyetan 234"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#134e4a]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0f172a] via-[#0f172a]/75 to-[#0f172a]/55"
        />

        {/* Brand Wordmark Header */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-white whitespace-nowrap">
                PENYETAN 234
              </span>
              <span className="block text-xs text-slate-300">
                Bandung · Operasional Dapur & Keuangan
              </span>
            </div>
          </div>
        </div>

        {/* Central Editorial Copy */}
        <div className="relative z-10 max-w-xl my-auto py-10 space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-teal-300">
              Workspace Operasional Terintegrasi
            </p>
            <h1 className="text-3xl xl:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              Belanja harian, kontrol stok akhir, dan kalkulasi HPP dalam satu sistem.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-lg">
              Seluruh catatan harian dapur, pemantauan produksi lauk & sambal,
              hingga standar harga bahan tersinkronisasi otomatis untuk menjaga
              akurasi operasional cabang.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-5 pt-6 border-t border-white/15">
            {WORKSPACE_MODULES.map((mod) => (
              <div key={mod.num} className="space-y-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-xs font-semibold text-teal-400 tabular-nums">
                    {mod.num}.
                  </span>
                  <h2 className="text-sm font-semibold text-white">
                    {mod.title}
                  </h2>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {mod.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Quiet Footer */}
        <div className="relative z-10 flex items-center justify-between gap-4 pt-6 border-t border-white/10 text-xs text-slate-400">
          <span>Penyetan 234 Bandung</span>
          <span className="tabular-nums">Sinkronisasi Cloud & Google Auth</span>
        </div>
      </section>

      {/* Right Authentication Panel */}
      <main className="flex flex-col justify-between min-h-screen bg-white lg:border-l lg:border-slate-200 px-5 py-8 sm:px-10 lg:px-14">
        {/* Mobile Brand Header */}
        <div className="lg:hidden flex items-center justify-between gap-3 pb-6 border-b border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1e293b] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-teal-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-slate-900 truncate">
                PENYETAN 234 BANDUNG
              </p>
              <p className="text-xs text-slate-500 truncate">
                Belanja Harian, Monitoring Stok & HPP
              </p>
            </div>
          </div>
          <PWAInstallButton compact />
        </div>

        {/* Desktop Top-Right Install Action */}
        <div className="hidden lg:flex justify-end min-h-[36px]">
          <PWAInstallButton />
        </div>

        {/* Centered Form Container */}
        <div className="w-full max-w-[420px] mx-auto my-auto py-6 space-y-6">
          {deniedUser ? (
            <div className="space-y-5">
              <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5 text-red-700" />
              </div>

              <div className="space-y-2">
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Akses Ditolak — Akun Tidak Terdaftar
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Email{' '}
                  <span className="font-semibold text-slate-900 break-all">
                    {deniedUser.email}
                  </span>{' '}
                  tidak termasuk dalam daftar akun terpilih yang diizinkan
                  mengakses data operasional Penyetan 234.
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Jika Anda seharusnya memiliki akses, hubungi administrator
                  untuk menambahkan email Anda ke Daftar Akun Terpilih, lalu
                  periksa ulang.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                {onRetryAccessCheck && (
                  <button
                    type="button"
                    onClick={onRetryAccessCheck}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0 text-slate-600" />
                    <span>Periksa Izin Akses Ulang</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#1e293b] hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Keluar & Gunakan Akun Lain</span>
                </button>
              </div>
            </div>
          ) : accessErrorMsg ? (
            <div className="space-y-5">
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                <Lock className="w-5 h-5 text-amber-700" />
              </div>

              <div className="space-y-2">
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  {isQuotaError
                    ? 'Batas Kuota Harian Database Tercapai'
                    : 'Verifikasi Akses Tertunda'}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {accessErrorMsg}
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                {isQuotaError && (
                  <a
                    href={FIREBASE_CONSOLE_UPGRADE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#1e293b] hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Kelola / Upgrade Kuota Firebase</span>
                  </a>
                )}

                {onRetryAccessCheck && (
                  <button
                    type="button"
                    onClick={onRetryAccessCheck}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0" />
                    <span>Coba Verifikasi Ulang</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Keluar & Gunakan Akun Lain</span>
                </button>
              </div>
            </div>
          ) : pendingVerificationUser ? (
            <div className="space-y-5">
              <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center">
                <Mail className="w-5 h-5 text-teal-700" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Verifikasi Alamat Email
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Demi keamanan data operasional, verifikasi email{' '}
                  <span className="font-semibold text-slate-900">
                    {pendingVerificationUser.email}
                  </span>{' '}
                  terlebih dahulu melalui tautan yang telah dikirimkan (cek{' '}
                  <span className="font-semibold text-slate-800">
                    Inbox / Spam / Promosi
                  </span>
                  ).
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Jika email Anda adalah akun Gmail/Google dan tautan verifikasi
                  belum masuk, Anda dapat langsung masuk memakai tombol Google di
                  bawah.
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
                >
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCheckVerification}
                  disabled={isBusy}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                >
                  <RefreshCw
                    className={`w-4 h-4 shrink-0 ${
                      loadingMethod === 'verify' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {loadingMethod === 'verify'
                      ? 'Memeriksa status...'
                      : 'Saya Sudah Verifikasi'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isBusy || resendCooldown > 0}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                >
                  <Mail className="w-4 h-4 shrink-0 text-slate-500" />
                  <span className="tabular-nums">
                    {resendCooldown > 0
                      ? `Kirim Ulang dalam ${resendCooldown}d`
                      : loadingMethod === 'resend'
                        ? 'Mengirim ulang...'
                        : 'Kirim Ulang Email Verifikasi'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isBusy}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                >
                  <svg
                    aria-hidden="true"
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>
                    {loadingMethod === 'google'
                      ? 'Menghubungkan Google...'
                      : 'Masuk dengan Google (Verifikasi Otomatis)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  disabled={isBusy}
                  className="w-full min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Gunakan Akun Lain</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Heading */}
              {mode === 'login' ? (
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                    <Lock className="w-3 h-3 text-teal-700" />
                    <span>Akses Terbatas · Khusus Akun Terpilih</span>
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                      Masuk ke Workspace
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Hanya akun yang telah didaftarkan administrator yang
                      diizinkan masuk dan melihat data.
                    </p>
                  </div>
                </div>
              ) : mode === 'activate' ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>Kembali ke Halaman Masuk</span>
                  </button>
                  <div className="space-y-1">
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                      Aktivasi Akun Terpilih
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Khusus email yang sudah diizinkan admin untuk membuat
                      password login pertama kali.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>Kembali ke Halaman Masuk</span>
                  </button>
                  <div className="space-y-1">
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                      Reset Password
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Masukkan email akun Anda. Kami akan mengirimkan tautan
                      untuk mengatur ulang password.
                    </p>
                  </div>
                </div>
              )}

              {/* Feedback Alerts */}
              {errorMsg && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed space-y-2"
                >
                  <p>{errorMsg}</p>
                  {popupIssue && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-red-300 text-red-800 font-semibold hover:bg-red-100/60 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>Buka Aplikasi di Tab Baru</span>
                    </a>
                  )}
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Mode: Reset Password Form */}
              {mode === 'reset' && (
                <form onSubmit={handlePasswordReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="reset-email"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Email Terdaftar
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@penyetan234.com"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>
                      {loadingMethod === 'reset'
                        ? 'Mengirim link reset...'
                        : 'Kirim Link Reset Password'}
                    </span>
                  </button>
                </form>
              )}

              {/* Mode: Email & Password Sign In */}
              {mode === 'login' && (
                <form onSubmit={handleEmailLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Alamat Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@penyetan234.com"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline whitespace-nowrap shrink-0"
                      >
                        Lupa password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan password"
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? 'Sembunyikan password'
                            : 'Tampilkan password'
                        }
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberEmail}
                        onChange={(e) => setRememberEmail(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>Ingat email ini</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                  >
                    <span>
                      {loadingMethod === 'email'
                        ? 'Memverifikasi akun...'
                        : 'Masuk dengan Email'}
                    </span>
                  </button>
                </form>
              )}

              {/* Mode: Activate Pre-Approved Account Form */}
              {mode === 'activate' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="register-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="register-name"
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={120}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Admin Dapur 234"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="register-email"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Alamat Email Terdaftar
                    </label>
                    <input
                      id="register-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@penyetan234.com"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="register-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Password Baru
                      </label>
                      {passwordStrengthLabel && (
                        <span
                          className={`text-[11px] font-medium ${
                            password.length < 6
                              ? 'text-amber-700'
                              : passwordStrengthLabel === 'Kuat'
                                ? 'text-emerald-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {passwordStrengthLabel}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="register-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? 'Sembunyikan password'
                            : 'Tampilkan password'
                        }
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="register-confirm-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Konfirmasi Password
                    </label>
                    <div className="relative">
                      <input
                        id="register-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi password"
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Sembunyikan konfirmasi password'
                            : 'Tampilkan konfirmasi password'
                        }
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                  >
                    <span>
                      {loadingMethod === 'email'
                        ? 'Mengaktifkan akun...'
                        : 'Aktivasi & Kirim Verifikasi'}
                    </span>
                  </button>
                </form>
              )}

              {/* Google Sign-In Section (shown in login mode) */}
              {mode === 'login' && (
                <>
                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="shrink-0 px-3 text-xs text-slate-500">
                      atau lanjutkan dengan
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={isBusy}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 text-sm font-semibold text-slate-800 flex items-center justify-center gap-3 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                  >
                    <svg
                      aria-hidden="true"
                      className="w-4 h-4 shrink-0"
                      viewBox="0 0 24 24"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>
                      {loadingMethod === 'google'
                        ? 'Menghubungkan Google...'
                        : 'Masuk dengan Google'}
                    </span>
                  </button>

                  {isInIframe && typeof window !== 'undefined' && (
                    <p className="text-center text-[11px] text-slate-500">
                      Jika pop-up Google otomatis tertutup di preview,{' '}
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-teal-700 hover:underline"
                      >
                        buka di tab baru
                      </a>
                      .
                    </p>
                  )}

                  <p className="text-center text-xs text-slate-500 pt-1">
                    Email sudah diizinkan admin tapi belum punya password?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('activate')}
                      className="font-semibold text-teal-700 hover:text-teal-800 hover:underline"
                    >
                      Aktivasi akun
                    </button>
                  </p>
                </>
              )}
            </>
          )}
        </div>

        {/* Clean Footer */}
        <div className="w-full max-w-[420px] mx-auto pt-4 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span>Terlindungi oleh Firebase Authentication</span>
          </div>
          <span className="lg:hidden">Penyetan 234</span>
        </div>
      </main>
    </div>
  );
};
