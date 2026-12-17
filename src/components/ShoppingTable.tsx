import React, { useRef, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { CategoryMeta, ShoppingItem } from '../types';
import { formatRupiah, parseRupiahInput } from '../utils/format';

interface ShoppingTableProps {
  category: CategoryMeta;
  items: ShoppingItem[];
  onUpdateItem: (id: string, patch: Partial<ShoppingItem>) => void;
  onAddItem: (categoryId: CategoryMeta['id'], name: string, unit: string) => void;
  onRemoveItem: (id: string) => void;
  showCategoryBadge?: boolean;
  kasirMode?: boolean;
  kasirActorName?: string;
}

export const ShoppingTable: React.FC<ShoppingTableProps> = ({
  category,
  items,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
  kasirMode = false,
  kasirActorName = 'Kasir',
}) => {
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('kg');
  const [focusedJmlId, setFocusedJmlId] = useState<string | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const subtotal = items.reduce((sum, item) => sum + (item.jml || 0), 0);
  const activeCount = items.filter(
    (item) => item.beli.trim() !== '' || (item.jml || 0) > 0
  ).length;
  const checkedCount = items.filter((item) => Boolean(item.kasirChecked)).length;

  const stampKasirPatch = (patch: Partial<ShoppingItem>): Partial<ShoppingItem> => ({
    ...patch,
    kasirCheckedBy: kasirActorName,
    kasirCheckedAt: new Date().toISOString(),
  });

  const handleToggleKasirChecked = (item: ShoppingItem) => {
    const next = !item.kasirChecked;
    onUpdateItem(
      item.id,
      next
        ? stampKasirPatch({ kasirChecked: true })
        : {
            kasirChecked: false,
            kasirCheckedBy: item.kasirTimbangan?.trim() ? kasirActorName : undefined,
            kasirCheckedAt: item.kasirTimbangan?.trim()
              ? new Date().toISOString()
              : undefined,
          }
    );
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddItem(category.id, trimmed, newUnit.trim() || 'pcs');
    setNewName('');
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colKey: 'name' | 'sisa' | 'beli' | 'unit' | 'jml' | 'kasirTimbangan'
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = tableRef.current?.querySelector<HTMLInputElement>(
        `input[data-row="${rowIndex + 1}"][data-col="${colKey}"]`
      );
      next?.focus();
      next?.select();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = tableRef.current?.querySelector<HTMLInputElement>(
        `input[data-row="${rowIndex - 1}"][data-col="${colKey}"]`
      );
      prev?.focus();
      prev?.select();
    }
  };

  return (
    <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 bg-[#1e293b] text-white">
        <div className="flex items-baseline gap-3">
          <h2 className="text-sm font-bold tracking-tight text-white">
            {category.title}
          </h2>
          <span className="text-xs text-slate-300 tabular-nums">
            {kasirMode
              ? `${items.length} baris · ${checkedCount} sesuai`
              : `${items.length} baris · ${activeCount} terisi`}
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-xs text-slate-300">Subtotal</span>
          <span className="font-mono text-sm font-bold text-teal-300 tabular-nums">
            {formatRupiah(subtotal)}
          </span>
        </div>
      </div>

      {/* Mobile Vertical Item Cards */}
      <div className="md:hidden divide-y divide-slate-200">
        {items.length === 0 ? (
          <div className="py-8 px-4 text-center text-sm text-slate-500">
            Tidak ada barang yang cocok dengan filter saat ini.
          </div>
        ) : (
          items.map((item, idx) => {
            const isActive = item.beli.trim() !== '' || item.jml > 0;
            const isEditableName =
              !kasirMode && (category.allowInlineNameEdit || item.isCustom);
            const hasKasirFeedback =
              Boolean(item.kasirChecked) ||
              Boolean(item.kasirTimbangan?.trim()) ||
              Boolean(item.kasirNote?.trim());

            return (
              <div
                key={`m_${item.id}`}
                className={`p-3.5 space-y-2.5 ${
                  kasirMode && item.kasirChecked
                    ? 'bg-emerald-50/75'
                    : isActive
                      ? 'bg-teal-50/75'
                      : 'odd:bg-white even:bg-slate-50/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      {isEditableName ? (
                        <input
                          type="text"
                          value={item.name}
                          placeholder="Ketik nama barang..."
                          onChange={(e) =>
                            onUpdateItem(item.id, { name: e.target.value })
                          }
                          className="flex-1 min-w-0 min-h-[36px] px-2 py-1 text-sm font-medium text-slate-900 bg-white border border-slate-200 focus:border-teal-600 rounded outline-none"
                        />
                      ) : (
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {item.name}
                        </span>
                      )}
                    </div>
                    {!kasirMode && hasKasirFeedback && (
                      <div className="mt-1 pl-5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {item.kasirChecked && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            <Check className="w-3 h-3" />
                            <span>Dicek Kasir: Sesuai</span>
                          </span>
                        )}
                        {item.kasirTimbangan?.trim() && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-medium">
                            Timbangan: {item.kasirTimbangan}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isEditableName ? (
                      <input
                        type="text"
                        value={item.unit}
                        aria-label={`Satuan ${item.name || idx + 1}`}
                        onChange={(e) =>
                          onUpdateItem(item.id, { unit: e.target.value })
                        }
                        className="w-14 min-h-[36px] px-1.5 py-1 text-center text-xs text-slate-600 bg-white border border-slate-200 focus:border-teal-600 rounded outline-none"
                      />
                    ) : (
                      <span className="text-xs font-medium text-slate-500">
                        {item.unit}
                      </span>
                    )}
                    {!kasirMode && item.isCustom && (
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        title="Hapus baris"
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className={`grid gap-2 ${
                    kasirMode ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {!kasirMode && (
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">
                        Sisa
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={item.sisa}
                        placeholder="—"
                        aria-label={`Sisa ${item.name || idx + 1}`}
                        onChange={(e) =>
                          onUpdateItem(item.id, { sisa: e.target.value })
                        }
                        className="w-full min-h-[38px] px-2 py-1 text-right font-mono text-sm tabular-nums text-slate-800 bg-slate-50/70 border border-slate-200 focus:border-teal-600 focus:bg-white rounded outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-1">
                      {kasirMode ? `Beli / Qty (${item.unit})` : `Beli (${item.unit})`}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={item.beli}
                      placeholder="0"
                      aria-label={`Beli ${item.name || idx + 1}`}
                      onChange={(e) =>
                        onUpdateItem(
                          item.id,
                          kasirMode
                            ? stampKasirPatch({ beli: e.target.value })
                            : { beli: e.target.value }
                        )
                      }
                      className={`w-full min-h-[38px] px-2 py-1 text-right font-mono text-sm tabular-nums border rounded outline-none ${
                        item.beli.trim() !== ''
                          ? 'bg-teal-50/50 border-teal-400 text-slate-900 font-semibold focus:border-teal-600 focus:bg-white'
                          : 'bg-slate-50/70 border-slate-200 text-slate-800 focus:border-teal-600 focus:bg-white'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-1">
                      Jumlah (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={
                        focusedJmlId === item.id
                          ? item.jml === 0
                            ? ''
                            : String(item.jml)
                          : item.jml === 0
                            ? ''
                            : formatRupiah(item.jml, false)
                      }
                      placeholder="0"
                      aria-label={`Nominal ${item.name || idx + 1}`}
                      onFocus={() => setFocusedJmlId(item.id)}
                      onBlur={() => setFocusedJmlId(null)}
                      onChange={(e) => {
                        const val = parseRupiahInput(e.target.value);
                        onUpdateItem(
                          item.id,
                          kasirMode
                            ? stampKasirPatch({ jml: val })
                            : { jml: val }
                        );
                      }}
                      className={`w-full min-h-[38px] px-2 py-1 text-right font-mono text-sm tabular-nums border rounded outline-none ${
                        item.jml > 0
                          ? 'bg-white border-slate-300 text-slate-900 font-semibold focus:border-teal-600'
                          : 'bg-slate-50/70 border-slate-200 text-slate-800 focus:border-teal-600 focus:bg-white'
                      }`}
                    />
                  </div>
                </div>

                {kasirMode && (
                  <div className="pt-1 flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={item.kasirTimbangan ?? ''}
                      placeholder="Catat hasil timbangan / qty cek..."
                      aria-label={`Hasil cek timbangan ${item.name || idx + 1}`}
                      onChange={(e) =>
                        onUpdateItem(
                          item.id,
                          stampKasirPatch({ kasirTimbangan: e.target.value })
                        )
                      }
                      className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1 text-xs font-medium text-slate-900 bg-white border border-slate-300 focus:border-sky-600 rounded-md outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleToggleKasirChecked(item)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors ${
                        item.kasirChecked
                          ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{item.kasirChecked ? 'Sesuai' : 'Cek Sesuai'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table ref={tableRef} className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-300 text-xs font-bold text-slate-700 bg-slate-100">
              <th className="py-2.5 pl-4 pr-2 w-12 text-center">No</th>
              <th className="py-2.5 px-3 min-w-[200px]">Nama Barang</th>
              {!kasirMode && (
                <th className="py-2.5 px-2 w-24 text-right bg-sky-100/70 text-sky-900">
                  Sisa
                </th>
              )}
              <th className="py-2.5 px-2 w-24 text-right bg-teal-100/70 text-teal-900">
                Beli
              </th>
              <th className="py-2.5 px-2 w-20 text-center">Sat</th>
              <th className="py-2.5 pl-2 pr-3 w-36 text-right bg-emerald-100/60 text-emerald-950">
                Jml (Rp)
              </th>
              {kasirMode ? (
                <>
                  <th className="py-2.5 px-2.5 min-w-[190px] bg-sky-100/70 text-sky-950">
                    Hasil Timbangan / Cek
                  </th>
                  <th className="py-2.5 pr-4 pl-2 w-32 text-center bg-emerald-100/60 text-emerald-950">
                    Status Cek
                  </th>
                </>
              ) : (
                <th className="py-2.5 pr-3 w-10"></th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 text-sm">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={kasirMode ? 7 : 7}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  Tidak ada barang yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const isActive = item.beli.trim() !== '' || item.jml > 0;
                const isEditableName =
                  !kasirMode && (category.allowInlineNameEdit || item.isCustom);
                const hasKasirFeedback =
                  Boolean(item.kasirChecked) ||
                  Boolean(item.kasirTimbangan?.trim()) ||
                  Boolean(item.kasirNote?.trim());

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      kasirMode && item.kasirChecked
                        ? 'bg-emerald-50/60 hover:bg-emerald-50/90'
                        : isActive
                          ? 'bg-teal-50/65 hover:bg-teal-50'
                          : 'odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/60'
                    }`}
                  >
                    <td className="py-1.5 pl-4 pr-2 text-center font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>

                    <td className="py-1.5 px-3">
                      {isEditableName ? (
                        <input
                          type="text"
                          value={item.name}
                          data-row={idx}
                          data-col="name"
                          placeholder="Ketik nama barang..."
                          onChange={(e) =>
                            onUpdateItem(item.id, { name: e.target.value })
                          }
                          onKeyDown={(e) => handleKeyDown(e, idx, 'name')}
                          className="w-full min-h-[34px] px-2 py-1 text-sm text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded outline-none transition-colors"
                        />
                      ) : (
                        <div>
                          <span
                            className={`block py-0.5 text-sm ${
                              isActive
                                ? 'font-medium text-slate-900'
                                : 'text-slate-700'
                            }`}
                          >
                            {item.name}
                          </span>
                          {!kasirMode && hasKasirFeedback && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                              {item.kasirChecked && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                  <Check className="w-3 h-3" />
                                  <span>Kasir: Sesuai</span>
                                </span>
                              )}
                              {item.kasirTimbangan?.trim() && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-medium">
                                  Timbangan: {item.kasirTimbangan}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {!kasirMode && (
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.sisa}
                          data-row={idx}
                          data-col="sisa"
                          placeholder="—"
                          aria-label={`Sisa ${item.name || idx + 1}`}
                          onChange={(e) =>
                            onUpdateItem(item.id, { sisa: e.target.value })
                          }
                          onKeyDown={(e) => handleKeyDown(e, idx, 'sisa')}
                          className="w-full min-h-[34px] px-2 py-1 text-right font-mono text-sm tabular-nums text-slate-800 bg-sky-50/50 border border-slate-300 focus:border-sky-600 focus:bg-white rounded outline-none transition-colors"
                        />
                      </td>
                    )}

                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={item.beli}
                        data-row={idx}
                        data-col="beli"
                        placeholder="0"
                        aria-label={`Beli ${item.name || idx + 1}`}
                        onChange={(e) =>
                          onUpdateItem(
                            item.id,
                            kasirMode
                              ? stampKasirPatch({ beli: e.target.value })
                              : { beli: e.target.value }
                          )
                        }
                        onKeyDown={(e) => handleKeyDown(e, idx, 'beli')}
                        className={`w-full min-h-[34px] px-2 py-1 text-right font-mono text-sm tabular-nums border rounded outline-none transition-colors ${
                          item.beli.trim() !== ''
                            ? 'bg-teal-50/80 border-teal-500 text-teal-950 font-semibold focus:border-teal-700 focus:bg-white'
                            : 'bg-slate-50 border-slate-300 text-slate-800 focus:border-teal-600 focus:bg-white'
                        }`}
                      />
                    </td>

                    <td className="py-1.5 px-2 text-center">
                      {isEditableName ? (
                        <input
                          type="text"
                          value={item.unit}
                          data-row={idx}
                          data-col="unit"
                          aria-label={`Satuan ${item.name || idx + 1}`}
                          onChange={(e) =>
                            onUpdateItem(item.id, { unit: e.target.value })
                          }
                          onKeyDown={(e) => handleKeyDown(e, idx, 'unit')}
                          className="w-full min-h-[34px] px-1.5 py-1 text-center text-xs text-slate-600 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded outline-none transition-colors"
                        />
                      ) : (
                        <span className="text-xs text-slate-500">{item.unit}</span>
                      )}
                    </td>

                    <td className="py-1.5 pl-2 pr-3">
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-2.5 text-xs font-mono text-slate-400">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={
                            focusedJmlId === item.id
                              ? item.jml === 0
                                ? ''
                                : String(item.jml)
                              : item.jml === 0
                                ? ''
                                : formatRupiah(item.jml, false)
                          }
                          data-row={idx}
                          data-col="jml"
                          placeholder="0"
                          aria-label={`Nominal ${item.name || idx + 1}`}
                          onFocus={() => setFocusedJmlId(item.id)}
                          onBlur={() => setFocusedJmlId(null)}
                          onChange={(e) => {
                            const val = parseRupiahInput(e.target.value);
                            onUpdateItem(
                              item.id,
                              kasirMode
                                ? stampKasirPatch({ jml: val })
                                : { jml: val }
                            );
                          }}
                          onKeyDown={(e) => handleKeyDown(e, idx, 'jml')}
                          className={`w-full min-h-[34px] pl-8 pr-2.5 py-1 text-right font-mono text-sm tabular-nums border rounded outline-none transition-colors ${
                            item.jml > 0
                              ? 'bg-white border-emerald-500/70 text-slate-900 font-semibold focus:border-teal-600'
                              : 'bg-slate-50 border-slate-300 text-slate-800 focus:border-teal-600 focus:bg-white'
                          }`}
                        />
                      </div>
                    </td>

                    {kasirMode ? (
                      <>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="text"
                            maxLength={120}
                            value={item.kasirTimbangan ?? ''}
                            data-row={idx}
                            data-col="kasirTimbangan"
                            placeholder="Mis. 9,8 kg / pas 5 ikat..."
                            aria-label={`Timbangan kasir ${item.name || idx + 1}`}
                            onChange={(e) =>
                              onUpdateItem(
                                item.id,
                                stampKasirPatch({
                                  kasirTimbangan: e.target.value,
                                })
                              )
                            }
                            onKeyDown={(e) =>
                              handleKeyDown(e, idx, 'kasirTimbangan')
                            }
                            className="w-full min-h-[34px] px-2.5 py-1 text-xs font-medium text-slate-900 bg-sky-50/40 border border-slate-300 focus:border-sky-600 focus:bg-white rounded outline-none transition-colors"
                          />
                        </td>
                        <td className="py-1.5 pr-4 pl-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleKasirChecked(item)}
                            className={`w-full min-h-[34px] px-2.5 py-1 rounded-md border text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                              item.kasirChecked
                                ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {item.kasirChecked ? 'Sesuai' : 'Cek'}
                            </span>
                          </button>
                        </td>
                      </>
                    ) : (
                      <td className="py-1.5 pr-3 text-right">
                        {item.isCustom ? (
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            title="Hapus baris"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!kasirMode && (
        <form
          onSubmit={handleAddSubmit}
          className="flex flex-wrap items-center gap-2 px-4 py-3 border-t border-slate-300 bg-slate-100/85"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={`Tambah barang baru di ${category.rekapTitle}...`}
            className="flex-1 min-w-[200px] min-h-[36px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded focus:border-teal-600 outline-none"
          />
          <input
            type="text"
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value)}
            placeholder="Satuan (kg/pcs)"
            className="w-28 min-h-[36px] px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:border-teal-600 outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Baris
          </button>
        </form>
      )}
    </section>
  );
};

