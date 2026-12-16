import React from 'react';
import { CATEGORIES, PRINT_REKAP_ORDER } from '../data/catalog';
import { CategoryId, DailyShoppingSheet } from '../types';
import { computeSheetTotals, formatRupiah } from '../utils/format';

interface PrintSheetProps {
  sheet: DailyShoppingSheet;
}

const EXTRA_PRINT_CATS: CategoryId[] = ['es_softdrink', 'bumbu', 'biang', 'gas_arang'];

export const PrintSheet: React.FC<PrintSheetProps> = ({ sheet }) => {
  const totals = computeSheetTotals(sheet);

  const hasFilledItems = (catId: CategoryId) =>
    sheet.items.some(
      (i) =>
        i.categoryId === catId &&
        (i.beli.trim() !== '' || i.sisa.trim() !== '' || i.jml > 0)
    );

  const renderCategoryBlock = (catId: CategoryId) => {
    const meta = CATEGORIES.find((c) => c.id === catId)!;
    const catItems = sheet.items.filter((i) => i.categoryId === catId);
    const totalRows = Math.max(catItems.length, meta.minPrintRows);
    const subtotal = totals.categoryTotals[catId];

    return (
      <div key={catId} className="mb-3">
        <table className="w-full border-collapse border border-black text-[9.5px] leading-tight">
          <thead>
            <tr>
              <th
                colSpan={6}
                className="border border-black py-0.5 px-1 text-center font-bold bg-slate-100"
              >
                {meta.title}
              </th>
            </tr>
            <tr className="font-bold text-center">
              <th className="border border-black w-6 py-0.5">NO</th>
              <th className="border border-black py-0.5 px-1 text-left">
                NAMA BARANG
              </th>
              <th className="border border-black w-9 py-0.5">SISA</th>
              <th className="border border-black w-9 py-0.5">BELI</th>
              <th className="border border-black w-10 py-0.5">SAT</th>
              <th className="border border-black w-16 py-0.5">JML</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: totalRows }).map((_, idx) => {
              const item = catItems[idx];
              return (
                <tr key={item?.id ?? `${catId}_blank_${idx}`}>
                  <td className="border border-black text-center py-[1px] font-mono">
                    {idx + 1}
                  </td>
                  <td className="border border-black px-1 py-[1px]">
                    {item?.name || ''}
                  </td>
                  <td className="border border-black text-center py-[1px] font-mono">
                    {item?.sisa || ''}
                  </td>
                  <td className="border border-black text-center py-[1px] font-mono">
                    {item?.beli || ''}
                  </td>
                  <td className="border border-black text-center py-[1px]">
                    {item?.name ? item.unit : ''}
                  </td>
                  <td className="border border-black text-right px-1 py-[1px] font-mono">
                    {item && item.jml > 0 ? formatRupiah(item.jml, false) : ''}
                  </td>
                </tr>
              );
            })}
            <tr className="font-bold">
              <td colSpan={5} className="border border-black text-center py-0.5">
                Total
              </td>
              <td className="border border-black text-right px-1 py-0.5 font-mono">
                {subtotal > 0 ? formatRupiah(subtotal, false) : ''}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  const activeExtraCats = EXTRA_PRINT_CATS.filter(hasFilledItems);
  const rekapCatIds: CategoryId[] = [...PRINT_REKAP_ORDER, ...activeExtraCats];

  return (
    <div className="bg-white text-black p-4 md:p-6 border border-slate-200 rounded-lg print:border-none print:p-0">
      <div className="text-center font-bold text-xs underline mb-1">
        DAFTAR BELANJA PENYETAN 234
      </div>
      <div className="text-[10px] font-semibold mb-2">
        Hari, Tanggal: {sheet.dateLabel || sheet.dateISO}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-3 items-start">
        <div>
          {renderCategoryBlock('sayuran')}
          {renderCategoryBlock('daging')}
          {renderCategoryBlock('sayuran_karyawan')}
          {renderCategoryBlock('lain_lain')}
        </div>

        <div>
          {renderCategoryBlock('supplies')}
          {renderCategoryBlock('minuman')}
          {renderCategoryBlock('gudang')}
          {activeExtraCats.map((catId) => renderCategoryBlock(catId))}

          <table className="w-full border-collapse border border-black text-[9.5px] leading-tight">
            <thead>
              <tr className="font-bold">
                <th
                  colSpan={2}
                  className="border border-black py-0.5 px-1 text-center bg-slate-100"
                >
                  REKAPITULASI BELANJA
                </th>
                <th className="border border-black w-20 py-0.5 text-center bg-slate-100">
                  JML
                </th>
              </tr>
            </thead>
            <tbody>
              {rekapCatIds.map((catId, idx) => {
                const meta = CATEGORIES.find((c) => c.id === catId)!;
                const val = totals.categoryTotals[catId];
                return (
                  <tr key={catId}>
                    <td className="border border-black w-6 text-center py-[1px] font-mono">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-1 py-[1px]">
                      {meta.rekapTitle}
                    </td>
                    <td className="border border-black px-1 py-[1px] text-right font-mono">
                      {val > 0 ? formatRupiah(val, false) : ''}
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td className="border border-black text-center py-[1px] font-mono">
                  {rekapCatIds.length + 1}
                </td>
                <td className="border border-black px-1 py-[1px]">
                  Belanja Sore
                </td>
                <td className="border border-black px-1 py-[1px] text-right font-mono">
                  {sheet.extraExpenses.belanjaSore > 0
                    ? formatRupiah(sheet.extraExpenses.belanjaSore, false)
                    : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black text-center py-[1px] font-mono">
                  {rekapCatIds.length + 2}
                </td>
                <td className="border border-black px-1 py-[1px]">Bensin</td>
                <td className="border border-black px-1 py-[1px] text-right font-mono">
                  {sheet.extraExpenses.bensin > 0
                    ? formatRupiah(sheet.extraExpenses.bensin, false)
                    : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black text-center py-[1px] font-mono">
                  {rekapCatIds.length + 3}
                </td>
                <td className="border border-black px-1 py-[1px]">Parkir</td>
                <td className="border border-black px-1 py-[1px] text-right font-mono">
                  {sheet.extraExpenses.parkir > 0
                    ? formatRupiah(sheet.extraExpenses.parkir, false)
                    : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black text-center py-[1px] font-mono">
                  {rekapCatIds.length + 4}
                </td>
                <td className="border border-black px-1 py-[1px]">
                  Uang Makan
                </td>
                <td className="border border-black px-1 py-[1px] text-right font-mono">
                  {sheet.extraExpenses.uangMakan > 0
                    ? formatRupiah(sheet.extraExpenses.uangMakan, false)
                    : ''}
                </td>
              </tr>
              <tr className="font-bold">
                <td colSpan={2} className="border border-black text-center py-0.5">
                  TOTAL BELANJA
                </td>
                <td className="border border-black px-1 py-0.5 text-right font-mono">
                  {totals.totalBelanja > 0
                    ? formatRupiah(totals.totalBelanja, false)
                    : ''}
                </td>
              </tr>
              <tr className="font-bold">
                <td colSpan={2} className="border border-black text-center py-0.5">
                  MODAL BELANJA
                </td>
                <td className="border border-black px-1 py-0.5 text-right font-mono">
                  {sheet.modalBelanja > 0
                    ? formatRupiah(sheet.modalBelanja, false)
                    : ''}
                </td>
              </tr>
              <tr className="font-bold">
                <td colSpan={2} className="border border-black text-center py-0.5">
                  SISA
                </td>
                <td className="border border-black px-1 py-0.5 text-right font-mono">
                  {sheet.modalBelanja > 0 || totals.totalBelanja > 0
                    ? formatRupiah(totals.sisaModal, false)
                    : ''}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 mt-6 text-center text-[10px]">
        <div>
          <div className="mb-10">Disusun Oleh</div>
          <div>( {sheet.signOff.disusunOleh || '                    '} )</div>
        </div>
        <div>
          <div className="mb-10">Diperiksa Oleh</div>
          <div>( {sheet.signOff.diperiksaOleh || '                    '} )</div>
        </div>
        <div>
          <div className="mb-10">Disetujui Oleh</div>
          <div>( {sheet.signOff.disetujuiOleh || '                    '} )</div>
        </div>
      </div>
    </div>
  );
};
