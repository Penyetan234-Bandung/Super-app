import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Clock,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  DEFAULT_RFID_SHIFT_CUTOFF,
  sha256HexClient,
} from '../services/firestoreSync';
import {
  PimpinanPayrollEmployee,
  PimpinanRfidCard,
  PimpinanRfidConfig,
  PimpinanRfidDeviceKeyEntry,
  PimpinanRfidFonnteConfig,
  PimpinanRfidLog,
  PimpinanRfidShiftCutoff,
  RfidTapStatus,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';

type RfidSubTab = 'logs' | 'cards' | 'settings';

interface PimpinanRfidAbsensiProps {
  user: User;
  defaultMonthKey: string;
  payrollEmployees: PimpinanPayrollEmployee[];
}

function getTodayJakartaISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return `${map.year || '2026'}-${map.month || '01'}-${map.day || '01'}`;
}

function formatStatusLabel(status: RfidTapStatus, lateMinutes: number): string {
  if (status === 'TERLAMBAT') {
    return lateMinutes > 0 ? `Terlambat +${lateMinutes}m` : 'Terlambat';
  }
  if (status === 'VIP') return 'VIP (Bebas Telat)';
  if (status === 'PULANG') return 'Pulang';
  return 'Tepat Waktu';
}

export const PimpinanRfidAbsensi: React.FC<PimpinanRfidAbsensiProps> = ({
  user,
  defaultMonthKey,
  payrollEmployees,
}) => {
  const [subTab, setSubTab] = useState<RfidSubTab>('logs');
  const [monthKey, setMonthKey] = useState<string>(() =>
    /^\d{4}-\d{2}$/.test(defaultMonthKey)
      ? defaultMonthKey
      : getTodayJakartaISO().slice(0, 7)
  );
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RfidTapStatus>('ALL');

  const [logs, setLogs] = useState<PimpinanRfidLog[]>([]);
  const [cards, setCards] = useState<PimpinanRfidCard[]>([]);
  const [config, setConfig] = useState<PimpinanRfidConfig>(() => ({
    id: 'settings',
    shiftConfig: { ...DEFAULT_RFID_SHIFT_CUTOFF },
    deviceKeys: [],
    updatedByUid: user.uid,
    updatedByEmail: (user.email || '').toLowerCase(),
  }));
  const [configExists, setConfigExists] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [noticeMessage, setNoticeMessage] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string>('');

  // Card editor state
  const [editingCard, setEditingCard] = useState<PimpinanRfidCard | null>(null);
  const [savingCard, setSavingCard] = useState<boolean>(false);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string>('');
  const [confirmDeleteCardUid, setConfirmDeleteCardUid] = useState<string>('');

  // Settings / Device Key registration state
  const [shiftDraft, setShiftDraft] = useState<PimpinanRfidShiftCutoff>({
    ...DEFAULT_RFID_SHIFT_CUTOFF,
  });
  const [fonnteDraft, setFonnteDraft] = useState<PimpinanRfidFonnteConfig>({
    enabled: true,
    target: '',
    token: '',
  });
  const [showFonnteToken, setShowFonnteToken] = useState<boolean>(false);
  const [newKeyLabel, setNewKeyLabel] = useState<string>('Mesin RFID Utama');
  const [newKeyPlain, setNewKeyPlain] = useState<string>('');
  const [savingConfig, setSavingConfig] = useState<boolean>(false);

  // Client-side attendance tap + WhatsApp test state
  const [testUid, setTestUid] = useState<string>('TEST001');
  const [testNama, setTestNama] = useState<string>('Uji Coba Mesin');
  const [testBagian, setTestBagian] = useState<string>('Dapur');
  const [testingEndpoint, setTestingEndpoint] = useState<boolean>(false);
  const [testResponseText, setTestResponseText] = useState<string>('');

  const endpointUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/public/absensi`
      : '/api/public/absensi';

  const callRfidManageApi = useCallback(
    async <T,>(payload: Record<string, unknown>): Promise<T> => {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/rfid/manage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let json: ({ ok?: boolean; error?: string } & T) | null = null;
      try {
        json = JSON.parse(rawText) as { ok?: boolean; error?: string } & T;
      } catch {
        json = null;
      }
      if (!res.ok || !json || json.ok === false) {
        const fallback = rawText.trim().slice(0, 180) || `HTTP ${res.status}`;
        throw new Error(json?.error || fallback);
      }
      return json;
    },
    [user]
  );

  const loadAllRfidData = useCallback(
    async (targetMonth: string) => {
      setLoading(true);
      setErrorMessage('');
      try {
        const res = await callRfidManageApi<{
          logs: PimpinanRfidLog[];
          cards: PimpinanRfidCard[];
          config: PimpinanRfidConfig;
          exists: boolean;
        }>({
          action: 'loadAll',
          monthKey: targetMonth,
        });
        setLogs(res.logs);
        setCards(res.cards);
        setConfig(res.config);
        setConfigExists(res.exists);
        setShiftDraft(res.config.shiftConfig);
        setFonnteDraft({
          enabled: res.config.fonnteConfig?.enabled !== false,
          target: res.config.fonnteConfig?.target ?? '',
          token: res.config.fonnteConfig?.token ?? '',
        });
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data absensi RFID dari server.'
        );
      } finally {
        setLoading(false);
      }
    },
    [callRfidManageApi]
  );

  useEffect(() => {
    void loadAllRfidData(monthKey);
  }, [loadAllRfidData, monthKey]);

  const handleCopy = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(tag);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (dateFilter && log.dateISO !== dateFilter) return false;
      if (statusFilter !== 'ALL' && log.status !== statusFilter) return false;
      if (!q) return true;
      return (
        log.nama.toLowerCase().includes(q) ||
        log.uid.toLowerCase().includes(q) ||
        log.bagian.toLowerCase().includes(q) ||
        log.keterangan.toLowerCase().includes(q)
      );
    });
  }, [logs, dateFilter, statusFilter, searchQuery]);

  const summary = useMemo(() => {
    const todayISO = getTodayJakartaISO();
    const todayLogs = logs.filter((l) => l.dateISO === todayISO);
    const activeSet = filteredLogs;
    let ontime = 0;
    let late = 0;
    let vip = 0;
    let pulang = 0;
    const uniqueUids = new Set<string>();
    for (const item of activeSet) {
      uniqueUids.add(item.uid);
      if (item.status === 'ONTIME') ontime++;
      else if (item.status === 'TERLAMBAT') late++;
      else if (item.status === 'VIP') vip++;
      else if (item.status === 'PULANG') pulang++;
    }
    return {
      todayCount: todayLogs.length,
      totalFiltered: activeSet.length,
      uniqueCards: uniqueUids.size,
      ontime,
      late,
      vip,
      pulang,
    };
  }, [logs, filteredLogs]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        c.uid.toLowerCase().includes(q) ||
        c.bagian.toLowerCase().includes(q)
    );
  }, [cards, searchQuery]);

  const handleExportLogsExcel = () => {
    const rows: ExcelCell[][] = [
      ['LAPORAN ABSENSI RFID KARYAWAN — KHUSUS PIMPINAN'],
      [`Periode: ${monthKey}${dateFilter ? ` | Tanggal: ${dateFilter}` : ''}`],
      [],
      [
        'Tanggal',
        'Jam (WIB)',
        'UID Kartu',
        'Nama',
        'Bagian',
        'Keterangan',
        'JK',
        'Shift',
        'Tipe Tap',
        'Status',
        'Telat (Menit)',
      ],
      ...filteredLogs.map((l) => [
        l.dateISO,
        l.timeWIB,
        l.uid,
        l.nama,
        l.bagian || '-',
        l.keterangan || '-',
        l.jk || '-',
        l.shift,
        l.tapType,
        formatStatusLabel(l.status, l.lateMinutes),
        l.lateMinutes,
      ]),
    ];
    exportRowsToExcel(
      `Absensi-RFID-${monthKey}${dateFilter ? `-${dateFilter}` : ''}.xlsx`,
      [{ name: 'Absensi RFID', rows }]
    );
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    setSavingCard(true);
    setErrorMessage('');
    setNoticeMessage('');
    try {
      const res = await callRfidManageApi<{ card: PimpinanRfidCard }>({
        action: 'upsertCard',
        card: editingCard,
      });
      const saved = res.card;
      setCards((prev) => {
        const idx = prev.findIndex((c) => c.uid === saved.uid);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
      });
      setEditingCard(null);
      setNoticeMessage(`Kartu RFID ${saved.uid} (${saved.nama}) berhasil disimpan.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan data kartu RFID.'
      );
    } finally {
      setSavingCard(false);
    }
  };

  const handleToggleCardField = async (
    card: PimpinanRfidCard,
    field: 'isVip' | 'active'
  ) => {
    setErrorMessage('');
    const updated: PimpinanRfidCard = {
      ...card,
      [field]: !card[field],
    };
    try {
      const res = await callRfidManageApi<{ card: PimpinanRfidCard }>({
        action: 'upsertCard',
        card: updated,
      });
      const saved = res.card;
      setCards((prev) => prev.map((c) => (c.uid === saved.uid ? saved : c)));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memperbarui status kartu.'
      );
    }
  };

  const handleDeleteLog = async (logId: string) => {
    setErrorMessage('');
    try {
      await callRfidManageApi({ action: 'deleteLog', logId });
      setLogs((prev) => prev.filter((l) => l.id !== logId));
      setConfirmDeleteLogId('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghapus log absensi.'
      );
    }
  };

  const handleDeleteCard = async (uid: string) => {
    setErrorMessage('');
    try {
      await callRfidManageApi({ action: 'deleteCard', uid });
      setCards((prev) => prev.filter((c) => c.uid !== uid));
      setConfirmDeleteCardUid('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghapus kartu RFID.'
      );
    }
  };

  const handleSaveShiftConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setErrorMessage('');
    setNoticeMessage('');
    try {
      const nextConfig: PimpinanRfidConfig = {
        ...config,
        shiftConfig: shiftDraft,
        updatedByUid: user.uid,
        updatedByEmail: (user.email || '').toLowerCase(),
      };
      await callRfidManageApi({ action: 'saveConfig', config: nextConfig });
      setConfig(nextConfig);
      setConfigExists(true);
      setNoticeMessage('Pengaturan jam shift dan batas keterlambatan berhasil disimpan.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan shift.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveFonnteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setErrorMessage('');
    setNoticeMessage('');
    try {
      const cleanTarget = fonnteDraft.target.trim();
      const cleanToken = (fonnteDraft.token || '').trim();
      const nextConfig: PimpinanRfidConfig = {
        ...config,
        fonnteConfig: {
          enabled: fonnteDraft.enabled,
          target: cleanTarget,
          ...(cleanToken ? { token: cleanToken } : {}),
        },
        updatedByUid: user.uid,
        updatedByEmail: (user.email || '').toLowerCase(),
      };
      await callRfidManageApi({ action: 'saveConfig', config: nextConfig });
      setConfig(nextConfig);
      setConfigExists(true);
      setNoticeMessage(
        'Pengaturan notifikasi WhatsApp (Fonnte) berhasil disimpan.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pengaturan WhatsApp Fonnte.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddDeviceKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawKey = newKeyPlain.trim();
    if (rawKey.length < 8) {
      setErrorMessage('Device key minimal 8 karakter.');
      return;
    }
    setSavingConfig(true);
    setErrorMessage('');
    setNoticeMessage('');
    try {
      const hash = await sha256HexClient(rawKey);
      if (config.deviceKeys.some((k) => k.keyHash === hash)) {
        setErrorMessage('Device key ini sudah terdaftar.');
        setSavingConfig(false);
        return;
      }
      const entry: PimpinanRfidDeviceKeyEntry = {
        id: `key_${Date.now()}`,
        label: newKeyLabel.trim().slice(0, 80) || 'Mesin RFID',
        keyHash: hash,
        last4: rawKey.slice(-4),
        active: true,
        createdAtISO: new Date().toISOString(),
      };
      const nextConfig: PimpinanRfidConfig = {
        ...config,
        deviceKeys: [...config.deviceKeys, entry],
        updatedByUid: user.uid,
        updatedByEmail: (user.email || '').toLowerCase(),
      };
      await callRfidManageApi({ action: 'saveConfig', config: nextConfig });
      setConfig(nextConfig);
      setConfigExists(true);
      setNewKeyPlain('');
      setNoticeMessage(
        `Device key (${entry.label}) berhasil didaftarkan secara terenkripsi (SHA-256).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mendaftarkan device key.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRemoveDeviceKey = async (keyId: string) => {
    setSavingConfig(true);
    setErrorMessage('');
    try {
      const nextConfig: PimpinanRfidConfig = {
        ...config,
        deviceKeys: config.deviceKeys.filter((k) => k.id !== keyId),
        updatedByUid: user.uid,
        updatedByEmail: (user.email || '').toLowerCase(),
      };
      await callRfidManageApi({ action: 'saveConfig', config: nextConfig });
      setConfig(nextConfig);
      setConfigExists(true);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghapus device key.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleGenerateRandomKey = () => {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    setNewKeyPlain(hex);
  };

  const handleTestEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestingEndpoint(true);
    setTestResponseText('');
    setErrorMessage('');
    try {
      const res = await callRfidManageApi<Record<string, unknown>>({
        action: 'simulateTap',
        uid: testUid.trim() || 'TEST001',
        nama: testNama.trim() || 'Uji Coba Mesin',
        bagian: testBagian.trim() || 'Dapur',
        keterangan: 'Simulasi Pimpinan',
        jk: 'L',
      });
      setTestResponseText(JSON.stringify(res, null, 2));
      await loadAllRfidData(monthKey);
    } catch (err) {
      setTestResponseText(
        `Error: ${err instanceof Error ? err.message : 'Gagal mencatat absensi.'}`
      );
    } finally {
      setTestingEndpoint(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-xl border border-slate-300 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700">
              <ShieldCheck className="w-4 h-4" />
              <span>Akses Eksklusif Pimpinan</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Absensi Mesin RFID (ESP8266 / NFC)
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Pantau rekam tap kartu RFID karyawan secara real-time, kelola status VIP bebas telat, dan sinkronkan kunci mesin ke Vercel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllRfidData(monthKey)}
              disabled={loading}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={handleExportLogsExcel}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              subTab === 'logs'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ScanLine className="w-4 h-4" />
            <span>Log Absen RFID ({logs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cards')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              subTab === 'cards'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Kartu &amp; VIP ({cards.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              subTab === 'settings'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Settings2 className="w-4 h-4" />
            <span>Koneksi Mesin &amp; Shift</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800">
          {errorMessage}
        </div>
      )}
      {noticeMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800">
          {noticeMessage}
        </div>
      )}

      {/* TAB 1: LOG ABSEN RFID */}
      {subTab === 'logs' && (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl border border-slate-300 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Tap Hari Ini (WIB)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {summary.todayCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-300 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Total Log Tampil</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {summary.totalFiltered}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.uniqueCards} kartu unik
              </div>
            </div>
            <div className="rounded-xl border border-slate-300 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Tepat Waktu</div>
              <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
                {summary.ontime}
              </div>
            </div>
            <div className="rounded-xl border border-slate-300 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Terlambat</div>
              <div className="mt-1 text-2xl font-bold text-rose-700 tabular-nums">
                {summary.late}
              </div>
            </div>
            <div className="rounded-xl border border-slate-300 bg-white p-4 col-span-2 lg:col-span-1">
              <div className="text-xs font-medium text-slate-500">VIP / Pulang</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {summary.vip + summary.pulang}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {summary.vip} VIP · {summary.pulang} Pulang
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="rounded-xl border border-slate-300 bg-white p-4 flex flex-col md:flex-row md:items-end gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                Bulan
              </label>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => {
                  if (e.target.value) {
                    setMonthKey(e.target.value);
                    setDateFilter('');
                  }
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                Filter Tanggal
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                />
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    Semua
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | RfidTapStatus)
                }
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
              >
                <option value="ALL">Semua Status</option>
                <option value="ONTIME">Tepat Waktu</option>
                <option value="TERLAMBAT">Terlambat</option>
                <option value="VIP">VIP</option>
                <option value="PULANG">Pulang</option>
              </select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                Cari Nama / UID / Bagian
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ketik nama, UID kartu, atau bagian..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                />
              </div>
            </div>
          </div>

          {/* Logs Table */}
          <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white text-xs uppercase tracking-wider">
                    <th className="py-3 px-4 font-semibold">Tanggal &amp; Jam</th>
                    <th className="py-3 px-4 font-semibold">Nama Karyawan</th>
                    <th className="py-3 px-4 font-semibold">UID Kartu</th>
                    <th className="py-3 px-4 font-semibold">Bagian</th>
                    <th className="py-3 px-4 font-semibold">Shift</th>
                    <th className="py-3 px-4 font-semibold">Tipe</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        Memuat log absensi RFID...
                      </td>
                    </tr>
                  ) : filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        Belum ada data tap kartu RFID untuk filter ini. Pastikan mesin ESP8266 sudah diarahkan ke{' '}
                        <span className="font-mono text-slate-700">/api/public/absensi</span>.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          <div className="font-semibold text-slate-900">
                            {log.timeWIB} WIB
                          </div>
                          <div className="text-xs text-slate-500">{log.dateISO}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {log.nama}
                          </div>
                          <div className="text-xs text-slate-500">
                            {[log.keterangan, log.jk].filter(Boolean).join(' · ') || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {log.uid}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {log.bagian || '-'}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                          {log.shift}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">
                          {log.tapType}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-bold ${
                              log.status === 'TERLAMBAT'
                                ? 'text-rose-700'
                                : log.status === 'VIP'
                                  ? 'text-amber-700'
                                  : log.status === 'PULANG'
                                    ? 'text-sky-700'
                                    : 'text-emerald-700'
                            }`}
                          >
                            {formatStatusLabel(log.status, log.lateMinutes)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {confirmDeleteLogId === log.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDeleteLog(log.id)}
                                className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteLogId('')}
                                className="px-2.5 py-1 rounded bg-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-300"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLogId(log.id)}
                              title="Hapus log"
                              className="p-2 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KARTU & VIP */}
      {subTab === 'cards' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-300 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kartu UID, nama, atau bagian..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingCard({
                  uid: '',
                  nama: '',
                  bagian: '',
                  keterangan: '',
                  jk: 'L',
                  isVip: false,
                  active: true,
                  shiftOverride: 'AUTO',
                  totalTaps: 0,
                })
              }
              className="min-h-[40px] px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Daftarkan Kartu Baru</span>
            </button>
          </div>

          {editingCard && (
            <form
              onSubmit={(e) => void handleSaveCard(e)}
              className="rounded-xl border border-teal-300 bg-white p-4 sm:p-5 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  {cards.some((c) => c.uid === editingCard.uid)
                    ? `Edit Kartu RFID: ${editingCard.uid}`
                    : 'Daftarkan Kartu RFID Baru'}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingCard(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Tutup
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    UID Kartu (Hex / Alfanumerik)
                  </label>
                  <input
                    type="text"
                    required
                    value={editingCard.uid}
                    disabled={cards.some((c) => c.uid === editingCard.uid)}
                    onChange={(e) =>
                      setEditingCard({
                        ...editingCard,
                        uid: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="Contoh: A1B2C3D4"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Karyawan
                  </label>
                  <input
                    type="text"
                    required
                    value={editingCard.nama}
                    onChange={(e) =>
                      setEditingCard({ ...editingCard, nama: e.target.value })
                    }
                    placeholder="Nama tampil di LCD & laporan"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bagian / Divisi
                  </label>
                  <input
                    type="text"
                    value={editingCard.bagian}
                    onChange={(e) =>
                      setEditingCard({ ...editingCard, bagian: e.target.value })
                    }
                    placeholder="Contoh: Dapur, Kasir, Baker"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shift Khusus
                  </label>
                  <select
                    value={editingCard.shiftOverride}
                    onChange={(e) =>
                      setEditingCard({
                        ...editingCard,
                        shiftOverride: e.target.value as PimpinanRfidCard['shiftOverride'],
                      })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="AUTO">Otomatis sesuai jam tap</option>
                    <option value="Pagi">Selalu Shift Pagi</option>
                    <option value="Siang">Selalu Shift Siang</option>
                    <option value="Malam">Selalu Shift Malam</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tautkan Karyawan Payroll
                  </label>
                  <select
                    value={editingCard.employeeId || ''}
                    onChange={(e) => {
                      const emp = payrollEmployees.find(
                        (item) => item.id === e.target.value
                      );
                      setEditingCard({
                        ...editingCard,
                        employeeId: e.target.value || undefined,
                        nama:
                          !editingCard.nama.trim() && emp
                            ? emp.nama
                            : editingCard.nama,
                        bagian:
                          !editingCard.bagian.trim() && emp
                            ? emp.bagian
                            : editingCard.bagian,
                      });
                    }}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="">-- Opsional: pilih karyawan --</option>
                    {payrollEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.nama} ({emp.bagian || 'Karyawan'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Keterangan / JK
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editingCard.keterangan}
                      onChange={(e) =>
                        setEditingCard({
                          ...editingCard,
                          keterangan: e.target.value,
                        })
                      }
                      placeholder="Keterangan"
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                    />
                    <select
                      value={editingCard.jk}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, jk: e.target.value })
                      }
                      className="w-20 min-h-[40px] px-2 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      <option value="L">L</option>
                      <option value="P">P</option>
                      <option value="-">-</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCard.isVip}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, isVip: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-slate-300 text-amber-600"
                    />
                    <span>VIP (Bebas Potongan Terlambat)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCard.active}
                      onChange={(e) =>
                        setEditingCard({ ...editingCard, active: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-slate-300 text-teal-600"
                    />
                    <span>Kartu Aktif</span>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={savingCard}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingCard ? 'Menyimpan...' : 'Simpan Kartu'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white text-xs uppercase tracking-wider">
                    <th className="py-3 px-4 font-semibold">UID Kartu</th>
                    <th className="py-3 px-4 font-semibold">Nama &amp; Bagian</th>
                    <th className="py-3 px-4 font-semibold">Shift</th>
                    <th className="py-3 px-4 font-semibold">VIP</th>
                    <th className="py-3 px-4 font-semibold">Status Kartu</th>
                    <th className="py-3 px-4 font-semibold">Tap Terakhir</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredCards.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        Belum ada kartu RFID terdaftar. Kartu akan otomatis tercatat saat pertama kali di-tap ke mesin ESP8266.
                      </td>
                    </tr>
                  ) : (
                    filteredCards.map((card) => (
                      <tr key={card.uid} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {card.uid}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {card.nama}
                          </div>
                          <div className="text-xs text-slate-500">
                            {[card.bagian, card.keterangan].filter(Boolean).join(' · ') || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {card.shiftOverride === 'AUTO' ? 'Otomatis Jam' : card.shiftOverride}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void handleToggleCardField(card, 'isVip')}
                            className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors ${
                              card.isVip
                                ? 'bg-amber-50 border-amber-300 text-amber-800'
                                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {card.isVip ? 'VIP Aktif' : 'Reguler'}
                          </button>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void handleToggleCardField(card, 'active')}
                            className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors ${
                              card.active
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                : 'bg-rose-50 border-rose-300 text-rose-800'
                            }`}
                          >
                            {card.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {card.lastTapDateISO ? (
                            <>
                              <div className="font-semibold text-slate-800">
                                {card.lastTapDateISO} · {card.lastTapTimeWIB}
                              </div>
                              <div>Total tap: {card.totalTaps}</div>
                            </>
                          ) : (
                            <span>Belum ada tap</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingCard({ ...card })}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            {confirmDeleteCardUid === card.uid ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCard(card.uid)}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCardUid('')}
                                  className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold"
                                >
                                  Batal
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCardUid(card.uid)}
                                className="p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                                title="Hapus kartu"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KONEKSI MESIN & SHIFT */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Endpoint & Device Key Manager */}
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-300 bg-white p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                <KeyRound className="w-5 h-5 text-teal-600" />
                <h2>Endpoint &amp; Device Key ESP8266</h2>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-600 mb-1">
                  URL API untuk diisi ke <code className="font-mono">api_url[]</code> di Arduino:
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2 rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs overflow-x-auto whitespace-nowrap">
                    {endpointUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopy(endpointUrl, 'endpoint')}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedKey === 'endpoint' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
                  Database RFID terhubung ke proyek Firebase <code className="font-mono font-semibold text-slate-800">rfid-8a02b</code>. Di Vercel, pastikan Anda mengisi Environment Variable <code className="font-mono text-slate-800">RFID_FIREBASE_SERVICE_ACCOUNT_JSON</code> dari proyek <code className="font-mono">rfid-8a02b</code> agar mesin ESP8266 dapat mengirim tap 24 jam penuh.
                </p>
              </div>

              <form onSubmit={(e) => void handleAddDeviceKey(e)} className="space-y-3 pt-3 border-t border-slate-200">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Daftarkan Device Key Mesin
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    placeholder="Label mesin (mis. Mesin Kasir)"
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newKeyPlain}
                      onChange={(e) => setNewKeyPlain(e.target.value)}
                      placeholder="Tempel device_key dari Arduino"
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateRandomKey}
                      className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      Acak
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Kunci disimpan sebagai hash SHA-256, bukan teks asli.
                  </span>
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Daftarkan Key</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-700">
                  Daftar Key Terdaftar ({config.deviceKeys.length})
                </div>
                {config.deviceKeys.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada Device Key di Firestore. Anda dapat mendaftarkan{' '}
                    <code className="font-mono">device_key</code> di atas atau lewat env{' '}
                    <code className="font-mono">RFID_DEVICE_KEY</code> di Vercel.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                    {config.deviceKeys.map((dk) => (
                      <div
                        key={dk.id}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {dk.label}
                          </div>
                          <div className="text-slate-500 font-mono">
                            ****{dk.last4} · {dk.createdAtISO.slice(0, 10)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRemoveDeviceKey(dk.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                          title="Cabut key"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Tap + Fonnte Test Box */}
            <form
              onSubmit={(e) => void handleTestEndpoint(e)}
              className="rounded-xl border border-slate-300 bg-white p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                <UserCheck className="w-5 h-5 text-teal-600" />
                <h2>Tes Simulasi Tap &amp; WhatsApp Fonnte</h2>
              </div>
              <p className="text-xs text-slate-600">
                Menyimpan log tap ke proyek Firebase <strong>rfid-8a02b</strong> dan langsung menguji pengiriman notifikasi WhatsApp Fonnte.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={testUid}
                  onChange={(e) => setTestUid(e.target.value)}
                  placeholder="UID Kartu"
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs"
                />
                <input
                  type="text"
                  value={testNama}
                  onChange={(e) => setTestNama(e.target.value)}
                  placeholder="Nama Karyawan"
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                />
                <input
                  type="text"
                  value={testBagian}
                  onChange={(e) => setTestBagian(e.target.value)}
                  placeholder="Bagian"
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm sm:col-span-2"
                />
              </div>
              <button
                type="submit"
                disabled={testingEndpoint}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
              >
                <ScanLine className="w-4 h-4" />
                <span>{testingEndpoint ? 'Memproses...' : 'Catat Tap & Tes WhatsApp'}</span>
              </button>
              {testResponseText && (
                <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                  {testResponseText}
                </pre>
              )}
            </form>
          </div>

          {/* Shift Cutoff & WhatsApp Fonnte Column */}
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleSaveShiftConfig(e)}
              className="rounded-xl border border-slate-300 bg-white p-4 sm:p-5 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                <Clock className="w-5 h-5 text-teal-600" />
                <h2>Pengaturan Jam Shift &amp; Batas Terlambat (WIB)</h2>
              </div>
              <p className="text-xs text-slate-600">
                Server menghitung status <strong>ONTIME</strong> atau{' '}
                <strong>TERLAMBAT</strong> secara otomatis berdasarkan waktu WIB dan aturan di bawah ini (mengikuti logika shift mesin ESP8266 Anda).
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mulai Shift Pagi (Jam)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={shiftDraft.pagiStartHour}
                    onChange={(e) =>
                      setShiftDraft({
                        ...shiftDraft,
                        pagiStartHour: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batas Telat Pagi (HH:MM)
                  </label>
                  <input
                    type="time"
                    value={shiftDraft.pagiCutoff}
                    onChange={(e) =>
                      setShiftDraft({ ...shiftDraft, pagiCutoff: e.target.value })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mulai Shift Siang (Jam)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={shiftDraft.siangStartHour}
                    onChange={(e) =>
                      setShiftDraft({
                        ...shiftDraft,
                        siangStartHour: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batas Telat Siang (HH:MM)
                  </label>
                  <input
                    type="time"
                    value={shiftDraft.siangCutoff}
                    onChange={(e) =>
                      setShiftDraft({ ...shiftDraft, siangCutoff: e.target.value })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mulai Shift Malam (Jam)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={shiftDraft.malamStartHour}
                    onChange={(e) =>
                      setShiftDraft({
                        ...shiftDraft,
                        malamStartHour: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batas Telat Malam (HH:MM)
                  </label>
                  <input
                    type="time"
                    value={shiftDraft.malamCutoff}
                    onChange={(e) =>
                      setShiftDraft({ ...shiftDraft, malamCutoff: e.target.value })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Akhir Jam Malam (Jam)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={shiftDraft.malamEndHour}
                    onChange={(e) =>
                      setShiftDraft({
                        ...shiftDraft,
                        malamEndHour: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jeda Tap Pulang (Menit)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={720}
                    value={shiftDraft.pulangMinGapMinutes}
                    onChange={(e) =>
                      setShiftDraft({
                        ...shiftDraft,
                        pulangMinGapMinutes: Number(e.target.value) || 90,
                      })
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingConfig}
                className="min-h-[42px] w-full px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan Shift'}</span>
              </button>
            </form>

            {/* Fonnte WhatsApp Notification Settings */}
            <form
              onSubmit={(e) => void handleSaveFonnteConfig(e)}
              className="rounded-xl border border-slate-300 bg-white p-4 sm:p-5 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                <MessageCircle className="w-5 h-5 text-emerald-600" />
                <h2>Notifikasi WhatsApp (Fonnte)</h2>
              </div>
              <p className="text-xs text-slate-600">
                Kirim laporan otomatis ke grup atau nomor WhatsApp setiap kali karyawan tap kartu RFID. Bisa diisi di sini atau lewat Environment Variable Vercel (<code className="font-mono text-slate-700">FONNTE_TOKEN</code> &amp; <code className="font-mono text-slate-700">FONNTE_TARGET</code>).
              </p>

              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fonnteDraft.enabled}
                  onChange={(e) =>
                    setFonnteDraft({ ...fonnteDraft, enabled: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                <span>Aktifkan notifikasi WhatsApp otomatis</span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tujuan Grup Chat ID / Nomor WhatsApp
                </label>
                <input
                  type="text"
                  value={fonnteDraft.target}
                  onChange={(e) =>
                    setFonnteDraft({ ...fonnteDraft, target: e.target.value })
                  }
                  placeholder="Contoh: 120363425447955942@g.us"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Token API Fonnte
                </label>
                <div className="flex gap-1.5">
                  <input
                    type={showFonnteToken ? 'text' : 'password'}
                    value={fonnteDraft.token || ''}
                    onChange={(e) =>
                      setFonnteDraft({ ...fonnteDraft, token: e.target.value })
                    }
                    placeholder="Masukkan token Fonnte (atau kosongkan jika pakai env Vercel)"
                    autoComplete="off"
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFonnteToken((v) => !v)}
                    className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
                    title={showFonnteToken ? 'Sembunyikan token' : 'Tampilkan token'}
                  >
                    {showFonnteToken ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingConfig}
                className="min-h-[42px] w-full px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan WhatsApp'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
