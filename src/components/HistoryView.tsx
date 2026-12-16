import React, { useState } from 'react';
import { Copy, FilePlus, Trash2 } from 'lucide-react';
import { DailyShoppingSheet } from '../types';
import { computeSheetTotals, formatRupiah } from '../utils/format';

interface HistoryViewProps {
  sheets: DailyShoppingSheet[];
  activeSheetId: string;
  onSelectSheet: (id: string) => void;
  onCreateNewSheet: () => void;
  onDuplicateSheet: (sourceSheet: DailyShoppingSheet) => void;
  onDeleteSheet: (id: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  sheets,
  activeSheetId,
  onSelectSheet,
  onCreateNewSheet,
  onDuplicateSheet,
  onDeleteSheet,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sorted = [...sheets].sort((a, b) => b.dateISO.localeCompare(a.dateISO));

  return (
    <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 bg-[#1e293b] text-white">
        <div>
          <h2 className="text-sm font-bold text-white">
            Riwayat Daftar Belanja Harian
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Semua catatan tersimpan otomatis dan tersinkronisasi.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNewSheet}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus className="w-3.5 h-3.5" />
          Buat Lembar Baru
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm text-slate-500 mb-3">
            Belum ada riwayat daftar belanja tersimpan.
          </p>
          <button
            type="button"
            onClick={onCreateNewSheet}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded transition-colors"
          >
            Mulai Catatan Pertama
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 text-xs font-bold text-slate-700">
                <th className="py-3 pl-5 pr-3">Hari, Tanggal</th>
                <th className="py-3 px-3 text-right">Item Dibeli</th>
                <th className="py-3 px-3 text-right">Modal Belanja</th>
                <th className="py-3 px-3 text-right">Total Belanja</th>
                <th className="py-3 px-3 text-right">Sisa</th>
                <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {sorted.map((s) => {
                const totals = computeSheetTotals(s);
                const isActive = s.id === activeSheetId;
                return (
                  <tr
                    key={s.id}
                    className={`transition-colors ${
                      isActive
                        ? 'bg-teal-50/80 hover:bg-teal-50'
                        : 'odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55'
                    }`}
                  >
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-semibold text-slate-900">
                        {s.dateLabel || s.dateISO}
                      </div>
                      <div className="text-xs text-slate-500">
                        {isActive ? 'Sedang dibuka' : s.dateISO}
                        {s.signOff.disusunOleh
                          ? ` · Disusun: ${s.signOff.disusunOleh}`
                          : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {totals.totalItemsToBuy} item
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatRupiah(s.modalBelanja)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatRupiah(totals.totalBelanja)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                        totals.sisaModal < 0
                          ? 'text-red-600'
                          : totals.sisaModal > 0
                          ? 'text-emerald-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {formatRupiah(totals.sisaModal)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => onSelectSheet(s.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors whitespace-nowrap"
                          >
                            Buka
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDuplicateSheet(s)}
                          title="Salin sebagai template belanja hari ini"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Duplikat
                        </button>
                        {sheets.length > 1 && (
                          confirmDeleteId === s.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteSheet(s.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded transition-colors whitespace-nowrap"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(s.id)}
                              title="Hapus catatan"
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
