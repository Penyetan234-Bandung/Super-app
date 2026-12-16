import React, { useState } from 'react';
import { CATEGORIES, REKAP_CATEGORY_ORDER } from '../data/catalog';
import { DailyShoppingSheet, ExtraExpenses, SignOff } from '../types';
import { computeSheetTotals, formatRupiah, parseRupiahInput } from '../utils/format';

interface RekapPanelProps {
  sheet: DailyShoppingSheet;
  onUpdateExtra: (patch: Partial<ExtraExpenses>) => void;
  onUpdateModal: (modal: number) => void;
  onUpdateSignOff: (patch: Partial<SignOff>) => void;
}

export const RekapPanel: React.FC<RekapPanelProps> = ({
  sheet,
  onUpdateExtra,
  onUpdateModal,
  onUpdateSignOff,
}) => {
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const totals = computeSheetTotals(sheet);

  const baseLen = REKAP_CATEGORY_ORDER.length;
  const extraFields: Array<{
    no: number;
    key: keyof ExtraExpenses;
    label: string;
  }> = [
    { no: baseLen + 1, key: 'belanjaSore', label: 'Belanja Sore' },
    { no: baseLen + 2, key: 'bensin', label: 'Bensin' },
    { no: baseLen + 3, key: 'parkir', label: 'Parkir' },
    { no: baseLen + 4, key: 'uangMakan', label: 'Uang Makan' },
  ];

  const renderRupiahInput = (
    fieldId: string,
    value: number,
    onChange: (num: number) => void,
    emphasize = false
  ) => (
    <div className="relative flex items-center w-44 ml-auto">
      <span className="pointer-events-none absolute left-2.5 text-xs font-mono text-slate-400">
        Rp
      </span>
      <input
        type="text"
        inputMode="numeric"
        value={
          focusedField === fieldId
            ? value === 0
              ? ''
              : String(value)
            : value === 0
            ? ''
            : formatRupiah(value, false)
        }
        placeholder="0"
        onFocus={() => setFocusedField(fieldId)}
        onBlur={() => setFocusedField(null)}
        onChange={(e) => onChange(parseRupiahInput(e.target.value))}
        className={`w-full min-h-[36px] pl-8 pr-2.5 py-1 text-right font-mono text-sm tabular-nums border rounded outline-none transition-colors ${
          emphasize
            ? 'bg-teal-50/40 border-teal-400 font-semibold text-slate-900 focus:border-teal-600 focus:bg-white'
            : 'bg-slate-50/70 border-slate-200 text-slate-900 focus:border-teal-600 focus:bg-white'
        }`}
      />
    </div>
  );

  const isDeficit = totals.sisaModal < 0;
  const isSurplus = totals.sisaModal > 0;

  const barColors = [
    'bg-teal-600',
    'bg-sky-600',
    'bg-indigo-600',
    'bg-amber-600',
    'bg-emerald-600',
    'bg-rose-600',
    'bg-cyan-700',
    'bg-slate-600',
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-7 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#1e293b] text-white flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">
            Rekapitulasi Belanja
          </h2>
          <span className="text-xs text-slate-300">
            {sheet.dateLabel || sheet.dateISO}
          </span>
        </div>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-xs font-bold text-slate-700">
              <th className="py-2.5 pl-5 pr-2 w-12 text-center">No</th>
              <th className="py-2.5 px-3 text-left">Keterangan</th>
              <th className="py-2.5 pl-3 pr-5 text-right">Jml (Rp)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80">
            {REKAP_CATEGORY_ORDER.map((catId, index) => {
              const meta = CATEGORIES.find((c) => c.id === catId)!;
              const amount = totals.categoryTotals[catId];
              const pct =
                totals.totalBelanja > 0
                  ? Math.round((amount / totals.totalBelanja) * 100)
                  : 0;
              return (
                <tr
                  key={catId}
                  className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                >
                  <td className="py-2.5 pl-5 pr-2 text-center font-mono text-xs text-slate-500 tabular-nums">
                    {index + 1}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-medium text-slate-800">
                        {meta.rekapTitle}
                      </span>
                      {totals.totalBelanja > 0 && amount > 0 && (
                        <span className="text-xs font-mono font-semibold text-teal-700 tabular-nums">
                          {pct}%
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatRupiah(amount)}
                  </td>
                </tr>
              );
            })}

            {extraFields.map((field) => (
              <tr
                key={field.key}
                className="bg-amber-50/45 hover:bg-amber-50/75 transition-colors"
              >
                <td className="py-2 pl-5 pr-2 text-center font-mono text-xs text-amber-800 tabular-nums">
                  {field.no}
                </td>
                <td className="py-2 px-3 font-medium text-slate-800">
                  {field.label}
                </td>
                <td className="py-2 pl-3 pr-5 text-right">
                  {renderRupiahInput(
                    field.key,
                    sheet.extraExpenses[field.key],
                    (num) => onUpdateExtra({ [field.key]: num })
                  )}
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot className="border-t-2 border-slate-300">
            <tr className="bg-slate-800 text-white">
              <td colSpan={2} className="py-3 pl-5 pr-3 font-bold">
                TOTAL BELANJA
              </td>
              <td className="py-3 pl-3 pr-5 text-right font-mono text-base font-bold text-teal-300 tabular-nums">
                {formatRupiah(totals.totalBelanja)}
              </td>
            </tr>
            <tr className="border-t border-slate-300 bg-white">
              <td colSpan={2} className="py-2.5 pl-5 pr-3 font-bold text-slate-900">
                MODAL BELANJA
              </td>
              <td className="py-2.5 pl-3 pr-5 text-right">
                {renderRupiahInput(
                  'modalBelanja',
                  sheet.modalBelanja,
                  onUpdateModal,
                  true
                )}
              </td>
            </tr>
            <tr
              className={`border-t border-slate-300 ${
                isDeficit
                  ? 'bg-rose-50'
                  : isSurplus
                  ? 'bg-emerald-50'
                  : 'bg-slate-100'
              }`}
            >
              <td colSpan={2} className="py-3 pl-5 pr-3 font-bold text-slate-900">
                SISA
              </td>
              <td className="py-3 pl-3 pr-5 text-right">
                <div className="flex items-center justify-end gap-3">
                  <span
                    className={`text-xs font-semibold ${
                      isDeficit
                        ? 'text-rose-700'
                        : isSurplus
                        ? 'text-emerald-800'
                        : 'text-slate-600'
                    }`}
                  >
                    {isDeficit ? 'Kurang' : isSurplus ? 'Kembali' : 'Pas'}
                  </span>
                  <span
                    className={`font-mono text-base font-bold tabular-nums ${
                      isDeficit
                        ? 'text-rose-700'
                        : isSurplus
                        ? 'text-emerald-800'
                        : 'text-slate-900'
                    }`}
                  >
                    {formatRupiah(totals.sisaModal)}
                  </span>
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div className="lg:col-span-5 space-y-6">
        <section className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">
            Pengesahan Formulir
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Disusun Oleh
              </label>
              <input
                type="text"
                value={sheet.signOff.disusunOleh}
                onChange={(e) => onUpdateSignOff({ disusunOleh: e.target.value })}
                placeholder="Nama staf dapur / penyusun"
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded focus:border-teal-600 focus:bg-white outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Diperiksa Oleh
              </label>
              <input
                type="text"
                value={sheet.signOff.diperiksaOleh}
                onChange={(e) =>
                  onUpdateSignOff({ diperiksaOleh: e.target.value })
                }
                placeholder="Nama penanggung jawab / kasir"
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded focus:border-teal-600 focus:bg-white outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Disetujui Oleh
              </label>
              <input
                type="text"
                value={sheet.signOff.disetujuiOleh}
                onChange={(e) =>
                  onUpdateSignOff({ disetujuiOleh: e.target.value })
                }
                placeholder="Nama pimpinan / owner"
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded focus:border-teal-600 focus:bg-white outline-none transition-colors"
              />
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Proporsi Pengeluaran
          </h3>
          {totals.totalBelanja === 0 ? (
            <p className="text-xs text-slate-500">
              Belum ada nominal belanja yang diisi untuk hari ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {REKAP_CATEGORY_ORDER.map((catId, idx) => {
                const meta = CATEGORIES.find((c) => c.id === catId)!;
                const amount = totals.categoryTotals[catId];
                if (amount === 0) return null;
                const pct = Math.round((amount / totals.totalBelanja) * 100);
                const barClass = barColors[idx % barColors.length];
                return (
                  <div key={catId}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-700 font-medium">
                        {meta.rekapTitle}
                      </span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {formatRupiah(amount)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barClass}`}
                        style={{ width: `${Math.max(pct, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {totals.extraTotal > 0 && (
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">
                      Operasional & Sore
                    </span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {formatRupiah(totals.extraTotal)} (
                      {Math.round((totals.extraTotal / totals.totalBelanja) * 100)}
                      %)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-200/80 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-600"
                      style={{
                        width: `${Math.max(
                          Math.round((totals.extraTotal / totals.totalBelanja) * 100),
                          2
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
