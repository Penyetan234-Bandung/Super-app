import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatMonthLabel } from '../data/catalog';
import { createInitialHppSambalData } from '../data/hppSambalCatalog';
import {
  DailyShoppingSheet,
  HppIngredientRow,
  HppRecipe,
  HppRecipeGroup,
  HppSambalData,
  LalapanItem,
  MonthlyStockStore,
  PriceListItem,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import { formatRupiah, parseDecimalInput } from '../utils/format';
import {
  LatestPriceSource,
  buildLatestIngredientPriceMap,
  lookupLatestPrice,
} from '../utils/latestPrices';
import {
  RecipeDecimalInput,
  RecipeRupiahInput,
  computeHppRecipes,
  formatRecipeQty,
} from './HppSayuran';

interface HppSambalProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  daftarHargaItems: PriceListItem[];
  data: HppSambalData;
  onUpdateData: (updater: (prev: HppSambalData) => HppSambalData) => void;
}

type SambalFilter =
  | 'all'
  | 'sambal_ulek'
  | 'sambal_padang_dadak'
  | 'sambal_pelengkap'
  | 'nasi'
  | 'lalapan';

const GROUP_LABELS: Partial<Record<HppRecipeGroup, string>> = {
  sambal_ulek: 'Sambal Ulek & Penyet',
  sambal_padang_dadak: 'Padang & Dadak',
  sambal_pelengkap: 'Pelengkap & Biang',
  nasi: 'Aneka Nasi',
};

const FILTER_OPTIONS: Array<{ id: SambalFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'sambal_ulek', label: 'Sambal Ulek & Penyet' },
  { id: 'sambal_padang_dadak', label: 'Padang & Dadak' },
  { id: 'sambal_pelengkap', label: 'Pelengkap & Biang' },
  { id: 'nasi', label: 'Aneka Nasi' },
  { id: 'lalapan', label: 'Lalapan' },
];

interface ComputedLalapanRow {
  item: LalapanItem;
  effectivePrice: number;
  lineTotal: number;
  costPerPortion: number;
  sourceKind: 'manual' | LatestPriceSource | 'standar';
  sourceDateLabel?: string;
}

export function computeLalapanAndRataSambal(
  data: HppSambalData,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncShoppingPrices: boolean,
  computedRecipes: ReturnType<typeof computeHppRecipes>['computed'],
  daftarHargaItems: PriceListItem[] = []
) {
  const latestPrices = buildLatestIngredientPriceMap(
    monthKey,
    sheets,
    monthlyStockStore,
    daftarHargaItems
  );

  const lalapanRows: ComputedLalapanRow[] = data.lalapanItems.map((item) => {
    const isManual =
      item.priceOverride !== null && item.priceOverride !== undefined;
    let effectivePrice = item.defaultPrice;
    let sourceKind: ComputedLalapanRow['sourceKind'] = 'standar';
    let sourceDateLabel: string | undefined;

    if (isManual) {
      effectivePrice = item.priceOverride!;
      sourceKind = 'manual';
    } else if (syncShoppingPrices) {
      const liveMatch = lookupLatestPrice(latestPrices, {
        linkedShoppingItemId: item.linkedShoppingItemId,
        name: item.name,
        unit: item.unit,
      });
      if (liveMatch) {
        effectivePrice = liveMatch.price;
        sourceKind = liveMatch.source;
        sourceDateLabel = liveMatch.dateLabel;
      }
    }

    const lineTotal = (item.qty || 0) * effectivePrice;
    const yieldP = item.portionsPerUnit > 0 ? item.portionsPerUnit : 1;
    const costPerPortion = lineTotal / yieldP;
    return {
      item,
      effectivePrice,
      lineTotal,
      costPerPortion,
      sourceKind,
      sourceDateLabel,
    };
  });

  const totalLalapanPerPorsi = Math.round(
    lalapanRows.reduce((s, r) => s + r.costPerPortion, 0)
  );

  // Average HPP across Sambal recipes (excluding Nasi & Biang)
  const sambalOnly = computedRecipes.filter(
    (c) =>
      c.recipe.group === 'sambal_ulek' ||
      c.recipe.group === 'sambal_padang_dadak' ||
      (c.recipe.group === 'sambal_pelengkap' &&
        c.recipe.id !== 'hs_biang_rendaman_tempe')
  );
  const autoRata2Sambal =
    sambalOnly.length > 0
      ? Math.round(
          sambalOnly.reduce((s, c) => s + c.hppPerPorsi, 0) / sambalOnly.length
        )
      : 0;

  const isRata2Manual =
    data.rata2SambalOverride !== null && data.rata2SambalOverride !== undefined;
  const rata2Sambal = isRata2Manual
    ? data.rata2SambalOverride!
    : autoRata2Sambal;

  const totalLalapanDanSambal = totalLalapanPerPorsi + rata2Sambal;

  return {
    lalapanRows,
    totalLalapanPerPorsi,
    autoRata2Sambal,
    rata2Sambal,
    isRata2Manual,
    totalLalapanDanSambal,
  };
}

export function exportHppSambalToExcel(
  data: HppSambalData,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncShoppingPrices = true,
  daftarHargaItems: PriceListItem[] = []
): void {
  const { computed } = computeHppRecipes(
    data.recipes,
    monthKey,
    sheets,
    monthlyStockStore,
    syncShoppingPrices,
    daftarHargaItems
  );
  const lalapan = computeLalapanAndRataSambal(
    data,
    monthKey,
    sheets,
    monthlyStockStore,
    syncShoppingPrices,
    computed,
    daftarHargaItems
  );

  const rows: ExcelCell[][] = [
    ['HPP SAMBAL & NASI PENYETAN 234'],
    ['Bulan Referensi', monthKey],
    [],
  ];

  for (const item of computed) {
    rows.push([
      item.recipe.name,
      GROUP_LABELS[item.recipe.group] ?? item.recipe.group,
    ]);
    rows.push(['No', 'Bahan Baku', 'Satuan', 'Qty', 'Harga', 'Total', 'Sumber']);

    item.ingredients.forEach((ingItem, idx) => {
      rows.push([
        idx + 1,
        ingItem.row.name,
        ingItem.row.unit,
        ingItem.row.qty,
        Math.round(ingItem.effectivePrice),
        Math.round(ingItem.lineTotal),
        ingItem.sourceKind,
      ]);
    });

    rows.push([
      null,
      'JUMLAH',
      null,
      null,
      null,
      Math.round(item.subtotalIngredients),
      null,
    ]);
    rows.push([
      null,
      `GAS + OPERASIONAL (${item.recipe.gasPct}%)`,
      null,
      null,
      null,
      Math.round(item.gasCost),
      null,
    ]);
    rows.push([
      null,
      `TOTAL HPP (${item.recipe.yieldPortions} porsi/sdt)`,
      null,
      null,
      null,
      Math.round(item.totalHpp),
      null,
    ]);
    rows.push([
      null,
      item.recipe.resultLabel,
      null,
      null,
      null,
      item.hppPerPorsi,
      null,
    ]);
    rows.push([]);
  }

  const lalapanRows: ExcelCell[][] = [
    ['LALAPAN & RATA-RATA SAMBAL — PENYETAN 234'],
    ['Bulan Referensi', monthKey],
    [],
    [
      'No',
      'Bahan Baku',
      'Satuan',
      'Qty',
      'Harga',
      'Total',
      'Porsi/Satuan',
      'HPP/Porsi',
    ],
  ];
  lalapan.lalapanRows.forEach((r, idx) => {
    lalapanRows.push([
      idx + 1,
      r.item.name,
      r.item.unit,
      r.item.qty,
      Math.round(r.effectivePrice),
      Math.round(r.lineTotal),
      r.item.portionsPerUnit,
      Math.round(r.costPerPortion),
    ]);
  });
  lalapanRows.push([null, 'Lalapan', null, null, null, null, null, lalapan.totalLalapanPerPorsi]);
  lalapanRows.push([null, 'Rata2 Sambal', null, null, null, null, null, lalapan.rata2Sambal]);
  lalapanRows.push([
    null,
    'Lalapan + Sambal',
    null,
    null,
    null,
    null,
    null,
    lalapan.totalLalapanDanSambal,
  ]);

  exportRowsToExcel(`hpp-sambal-nasi-penyetan-234-${monthKey}.xlsx`, [
    { name: 'HPP Sambal & Nasi', rows },
    { name: 'Lalapan & Rata2 Sambal', rows: lalapanRows },
  ]);
}

export const HppSambal: React.FC<HppSambalProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  daftarHargaItems,
  data,
  onUpdateData,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<SambalFilter>('all');
  const [syncShoppingPrices, setSyncShoppingPrices] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteRecipeId, setConfirmDeleteRecipeId] = useState<
    string | null
  >(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [showAddRecipe, setShowAddRecipe] = useState(false);
  const [newRecipeName, setNewRecipeName] = useState('');
  const [newRecipeGroup, setNewRecipeGroup] =
    useState<HppRecipeGroup>('sambal_ulek');
  const [newRecipeYield, setNewRecipeYield] = useState('50');

  const { computed } = useMemo(
    () =>
      computeHppRecipes(
        data.recipes,
        monthKey,
        sheets,
        monthlyStockStore,
        syncShoppingPrices,
        daftarHargaItems
      ),
    [
      data.recipes,
      monthKey,
      sheets,
      monthlyStockStore,
      syncShoppingPrices,
      daftarHargaItems,
    ]
  );

  const lalapanComputed = useMemo(
    () =>
      computeLalapanAndRataSambal(
        data,
        monthKey,
        sheets,
        monthlyStockStore,
        syncShoppingPrices,
        computed,
        daftarHargaItems
      ),
    [
      data,
      monthKey,
      sheets,
      monthlyStockStore,
      syncShoppingPrices,
      computed,
      daftarHargaItems,
    ]
  );

  const stats = useMemo(() => {
    const recipesWithZeroPrice = computed.filter(
      (c) => c.zeroPriceCount > 0
    ).length;
    return {
      totalCards: computed.length + 1, // 20 recipe cards + Lalapan card
      rata2Sambal: lalapanComputed.rata2Sambal,
      lalapanPlusSambal: lalapanComputed.totalLalapanDanSambal,
      recipesWithZeroPrice,
    };
  }, [computed, lalapanComputed]);

  const filteredRecipes = useMemo(() => {
    if (filter === 'lalapan') return [];
    const q = searchQuery.trim().toLowerCase();
    return computed.filter((item) => {
      if (filter !== 'all' && item.recipe.group !== filter) {
        return false;
      }
      if (!q) return true;
      if (item.recipe.name.toLowerCase().includes(q)) return true;
      return item.ingredients.some((i) =>
        i.row.name.toLowerCase().includes(q)
      );
    });
  }, [computed, filter, searchQuery]);

  const showLalapanCard = useMemo(() => {
    if (filter !== 'all' && filter !== 'lalapan') return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if ('lalapan sambal'.includes(q)) return true;
    return lalapanComputed.lalapanRows.some((r) =>
      r.item.name.toLowerCase().includes(q)
    );
  }, [filter, searchQuery, lalapanComputed.lalapanRows]);

  const handleUpdateIngredient = (
    recipeId: string,
    rowId: string,
    patch: Partial<HppIngredientRow>
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((recipe) =>
        recipe.id === recipeId
          ? {
              ...recipe,
              ingredients: recipe.ingredients.map((r) =>
                r.id === rowId ? { ...r, ...patch } : r
              ),
            }
          : recipe
      ),
    }));
  };

  const handleAddIngredientRow = (recipeId: string) => {
    const newRow: HppIngredientRow = {
      id: `ing_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: 'Bahan Baru',
      unit: 'kg',
      qty: 0.1,
      defaultPrice: 0,
      priceOverride: null,
    };
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((recipe) =>
        recipe.id === recipeId
          ? { ...recipe, ingredients: [...recipe.ingredients, newRow] }
          : recipe
      ),
    }));
  };

  const handleRemoveIngredientRow = (recipeId: string, rowId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((recipe) =>
        recipe.id === recipeId
          ? {
              ...recipe,
              ingredients: recipe.ingredients.filter((r) => r.id !== rowId),
            }
          : recipe
      ),
    }));
  };

  const handleUpdateRecipeMeta = (
    recipeId: string,
    patch: Partial<Pick<HppRecipe, 'gasPct' | 'yieldPortions'>>
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((r) =>
        r.id === recipeId ? { ...r, ...patch } : r
      ),
    }));
  };

  const handleCreateRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRecipeName.trim().toUpperCase();
    if (!trimmed) return;
    const yieldVal = Math.max(1, parseDecimalInput(newRecipeYield) || 1);
    const created: HppRecipe = {
      id: `hs_custom_${Date.now()}`,
      name: trimmed,
      group: newRecipeGroup,
      gasPct: 20,
      yieldPortions: yieldVal,
      resultLabel: 'HPP PER PORSI',
      isCustom: true,
      ingredients: [
        {
          id: `ing_${Date.now()}`,
          name: 'Bahan Utama',
          unit: 'kg',
          qty: 0.1,
          defaultPrice: 0,
          priceOverride: null,
        },
      ],
    };
    onUpdateData((prev) => ({
      ...prev,
      recipes: [created, ...prev.recipes],
    }));
    setNewRecipeName('');
    setNewRecipeYield('50');
    setShowAddRecipe(false);
  };

  const handleDeleteRecipe = (recipeId: string) => {
    if (confirmDeleteRecipeId === recipeId) {
      onUpdateData((prev) => ({
        ...prev,
        recipes: prev.recipes.filter((r) => r.id !== recipeId),
      }));
      setConfirmDeleteRecipeId(null);
    } else {
      setConfirmDeleteRecipeId(recipeId);
      setTimeout(() => setConfirmDeleteRecipeId(null), 3500);
    }
  };

  const handleUpdateLalapanItem = (
    itemId: string,
    patch: Partial<LalapanItem>
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      lalapanItems: prev.lalapanItems.map((it) =>
        it.id === itemId ? { ...it, ...patch } : it
      ),
    }));
  };

  const handleApplyDaftarHarga = () => {
    const priceById = new Map<string, number>();
    const priceByName = new Map<string, number>();

    for (const item of daftarHargaItems) {
      const price =
        item.hargaOverride !== null && item.hargaOverride !== undefined
          ? item.hargaOverride
          : item.harga;
      if (price > 0) {
        if (item.linkedItemId) {
          priceById.set(item.linkedItemId, price);
        }
        const key = item.name.trim().toLowerCase();
        if (key) priceByName.set(key, price);
      }
    }

    let updatedCount = 0;
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((recipe) => ({
        ...recipe,
        ingredients: recipe.ingredients.map((row) => {
          const match =
            (row.linkedShoppingItemId
              ? priceById.get(row.linkedShoppingItemId)
              : undefined) ??
            priceByName.get(row.name.trim().toLowerCase());
          if (match !== undefined && match > 0 && match !== row.defaultPrice) {
            updatedCount += 1;
            return { ...row, defaultPrice: match, priceOverride: null };
          }
          return row;
        }),
      })),
      lalapanItems: prev.lalapanItems.map((it) => {
        const match =
          (it.linkedShoppingItemId
            ? priceById.get(it.linkedShoppingItemId)
            : undefined) ?? priceByName.get(it.name.trim().toLowerCase());
        if (match !== undefined && match > 0 && match !== it.defaultPrice) {
          updatedCount += 1;
          return { ...it, defaultPrice: match, priceOverride: null };
        }
        return it;
      }),
    }));

    setSyncNotice(
      updatedCount > 0
        ? `${updatedCount} harga bahan diperbarui dari Daftar Harga.`
        : 'Semua harga bahan sudah sesuai Daftar Harga.'
    );
    setTimeout(() => setSyncNotice(null), 4000);
  };

  const handleResetAll = () => {
    if (confirmReset) {
      onUpdateData(() => createInitialHppSambalData());
      setConfirmReset(false);
    } else {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              HPP Sambal, Lalapan &amp; Nasi Penyetan 234
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Perhitungan HPP per porsi / sdt untuk seluruh sambal, lalapan,
              biang tempe, dan aneka nasi ·{' '}
              <strong className="text-slate-800 font-semibold">
                {formatMonthLabel(monthKey)}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <input
                type="month"
                value={monthKey}
                onChange={(e) => e.target.value && onChangeMonth(e.target.value)}
                aria-label="Pilih bulan referensi harga"
                className="bg-transparent text-xs font-semibold text-slate-800 outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() => setSyncShoppingPrices((v) => !v)}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                syncShoppingPrices
                  ? 'bg-teal-50 border-teal-300 text-teal-800'
                  : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                Harga Terkini: {syncShoppingPrices ? 'Otomatis' : 'Standar'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleApplyDaftarHarga}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Sinkron Daftar Harga</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddRecipe((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Resep</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                confirmReset
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{confirmReset ? 'Klik Lagi untuk Reset' : 'Reset Standar'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportHppSambalToExcel(
                  data,
                  monthKey,
                  sheets,
                  monthlyStockStore,
                  syncShoppingPrices,
                  daftarHargaItems
                )
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-[#1e293b] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {syncNotice && (
          <div className="mt-3 px-3 py-2 bg-teal-50 border border-teal-200 rounded-lg text-xs font-medium text-teal-800 flex items-center justify-between gap-2">
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="text-teal-700 hover:text-teal-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {showAddRecipe && (
          <form
            onSubmit={handleCreateRecipe}
            className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nama Sambal / Nasi
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: SAMBAL MATAH"
                value={newRecipeName}
                onChange={(e) => setNewRecipeName(e.target.value)}
                className="w-full min-h-[36px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Kategori Menu
              </label>
              <select
                value={newRecipeGroup}
                onChange={(e) =>
                  setNewRecipeGroup(e.target.value as HppRecipeGroup)
                }
                className="w-full min-h-[36px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              >
                <option value="sambal_ulek">Sambal Ulek &amp; Penyet</option>
                <option value="sambal_padang_dadak">Padang &amp; Dadak</option>
                <option value="sambal_pelengkap">Pelengkap &amp; Biang</option>
                <option value="nasi">Aneka Nasi</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Hasil Porsi / Sdt
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={newRecipeYield}
                onChange={(e) => setNewRecipeYield(e.target.value)}
                className="w-full min-h-[36px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={() => setShowAddRecipe(false)}
                className="min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Batal
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 4 Summary KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-slate-700 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Total Kartu Resep
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalCards}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Sambal, lalapan, biang &amp; aneka nasi
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Rata-rata HPP Sambal
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
            {formatRupiah(stats.rata2Sambal)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Per porsi / sdt termasuk gas
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            HPP Lalapan + Sambal
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {formatRupiah(stats.lalapanPlusSambal)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Lalapan {formatRupiah(lalapanComputed.totalLalapanPerPorsi)} + Sambal
          </div>
        </div>

        <div
          className={`bg-white border border-slate-300/80 border-t-2 ${
            stats.recipesWithZeroPrice > 0
              ? 'border-t-rose-600'
              : 'border-t-emerald-600'
          } shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4`}
        >
          <div className="text-xs font-semibold text-slate-600">
            Menu Ada Harga Rp 0
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              stats.recipesWithZeroPrice > 0
                ? 'text-rose-600'
                : 'text-emerald-700'
            }`}
          >
            {stats.recipesWithZeroPrice}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Bahan belum terisi harga beli
          </div>
        </div>
      </section>

      {/* Search & Group Filter */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari sambal, nasi, atau bahan (mis. Terasi, Dadak, Nasi Liwet)..."
            className="w-full min-h-[36px] pl-9 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1e293b] border-[#1e293b] text-white'
                    : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Cards Grid */}
      {filteredRecipes.length === 0 && !showLalapanCard ? (
        <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Tidak ada resep sambal atau nasi yang cocok dengan filter saat ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilter('all');
            }}
            className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors"
          >
            Tampilkan Semua Resep
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          {filteredRecipes.map((comp) => {
            const { recipe } = comp;
            return (
              <article
                key={recipe.id}
                className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden flex flex-col"
              >
                {/* Card Header */}
                <div className="bg-[#1e293b] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold tracking-wide truncate">
                        {recipe.name}
                      </h2>
                      {comp.zeroPriceCount > 0 && (
                        <span className="text-[11px] font-medium text-rose-300 whitespace-nowrap">
                          · {comp.zeroPriceCount} bahan Rp 0
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {GROUP_LABELS[recipe.group] ?? recipe.group} ·{' '}
                      {comp.ingredients.length} bahan
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                      <span>Gas</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Persen gas ${recipe.name}`}
                        value={String(recipe.gasPct)}
                        onChange={(e) =>
                          handleUpdateRecipeMeta(recipe.id, {
                            gasPct: Math.max(
                              0,
                              parseDecimalInput(e.target.value)
                            ),
                          })
                        }
                        className="w-10 text-right font-mono text-xs text-white bg-slate-700/80 border border-slate-600 rounded px-1 py-0.5 focus:border-teal-400 outline-none"
                      />
                      <span>%</span>
                    </label>

                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                      <span>Hasil</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Jumlah hasil ${recipe.name}`}
                        value={String(recipe.yieldPortions)}
                        onChange={(e) =>
                          handleUpdateRecipeMeta(recipe.id, {
                            yieldPortions: Math.max(
                              1,
                              parseDecimalInput(e.target.value) || 1
                            ),
                          })
                        }
                        className="w-12 text-right font-mono text-xs text-white bg-slate-700/80 border border-slate-600 rounded px-1 py-0.5 focus:border-teal-400 outline-none"
                      />
                    </label>

                    {recipe.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRecipe(recipe.id)}
                        title="Hapus resep"
                        className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                          confirmDeleteRecipeId === recipe.id
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-300 hover:text-rose-300 hover:bg-slate-700'
                        }`}
                      >
                        {confirmDeleteRecipeId === recipe.id ? (
                          'Hapus?'
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Ingredients Table */}
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                        <th className="py-2 px-2.5 text-center w-9">No</th>
                        <th className="py-2 px-2.5 text-left">Bahan Baku</th>
                        <th className="py-2 px-2 text-center w-16">Satuan</th>
                        <th className="py-2 px-2 text-right w-20 bg-sky-100/50">Qty</th>
                        <th className="py-2 px-2 text-right w-24 bg-teal-100/50">Harga</th>
                        <th className="py-2 px-2.5 text-right w-24 bg-slate-200/50">Total</th>
                        <th className="py-2 px-1.5 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80">
                      {comp.ingredients.map((item, idx) => {
                        const isManual = item.sourceKind === 'manual';
                        return (
                          <tr
                            key={item.row.id}
                            className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                          >
                            <td className="py-1.5 px-2.5 text-center font-mono text-[11px] text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="text"
                                aria-label={`Nama bahan ${item.row.name}`}
                                value={item.row.name}
                                onChange={(e) =>
                                  handleUpdateIngredient(
                                    recipe.id,
                                    item.row.id,
                                    { name: e.target.value }
                                  )
                                }
                                className="w-full min-w-[110px] text-xs font-medium text-slate-800 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded px-1 py-0.5 outline-none"
                              />
                              {item.sourceKind === 'belanja' && (
                                <span className="block px-1 text-[10px] font-medium text-sky-700">
                                  Dari Belanja Harian
                                  {item.sourceDateLabel
                                    ? ` (${item.sourceDateLabel})`
                                    : ''}
                                </span>
                              )}
                              {item.sourceKind === 'daftar_harga' && (
                                <span className="block px-1 text-[10px] font-medium text-sky-700">
                                  Dari Daftar Harga Bahan Baku
                                </span>
                              )}
                              {item.sourceKind === 'monitoring' && (
                                <span className="block px-1 text-[10px] font-medium text-sky-700">
                                  Dari Monitoring Bulanan
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              <input
                                type="text"
                                aria-label={`Satuan ${item.row.name}`}
                                value={item.row.unit}
                                onChange={(e) =>
                                  handleUpdateIngredient(
                                    recipe.id,
                                    item.row.id,
                                    { unit: e.target.value }
                                  )
                                }
                                className="w-16 text-center text-[11px] text-slate-600 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded px-1 py-0.5 outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <RecipeDecimalInput
                                value={item.row.qty}
                                ariaLabel={`Qty ${item.row.name} pada ${recipe.name}`}
                                onCommit={(nextQty) =>
                                  handleUpdateIngredient(
                                    recipe.id,
                                    item.row.id,
                                    { qty: nextQty }
                                  )
                                }
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <RecipeRupiahInput
                                value={item.effectivePrice}
                                isManual={isManual}
                                isFromBelanja={
                                  item.sourceKind === 'belanja' ||
                                  item.sourceKind === 'daftar_harga' ||
                                  item.sourceKind === 'monitoring'
                                }
                                ariaLabel={`Harga ${item.row.name} pada ${recipe.name}`}
                                onCommit={(nextPrice) =>
                                  handleUpdateIngredient(
                                    recipe.id,
                                    item.row.id,
                                    { priceOverride: nextPrice }
                                  )
                                }
                              />
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                              {item.lineTotal > 0
                                ? formatRupiah(item.lineTotal, false)
                                : '-'}
                            </td>
                            <td className="py-1.5 px-1.5 text-center">
                              {isManual ? (
                                <button
                                  type="button"
                                  title="Kembalikan ke harga otomatis/standar"
                                  onClick={() =>
                                    handleUpdateIngredient(
                                      recipe.id,
                                      item.row.id,
                                      { priceOverride: null }
                                    )
                                  }
                                  className="p-1 text-amber-600 hover:text-amber-800 rounded"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Hapus baris bahan"
                                  onClick={() =>
                                    handleRemoveIngredientRow(
                                      recipe.id,
                                      item.row.id
                                    )
                                  }
                                  className="p-1 text-slate-300 hover:text-rose-600 rounded"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>

                    {/* Summary Footer */}
                    <tfoot className="text-xs border-t border-slate-200">
                      <tr className="bg-slate-50 font-semibold text-slate-700">
                        <td colSpan={5} className="py-1.5 px-3 text-right">
                          JUMLAH
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-900">
                          {formatRupiah(comp.subtotalIngredients, false)}
                        </td>
                        <td></td>
                      </tr>
                      <tr className="bg-slate-50/70 font-medium text-slate-600">
                        <td colSpan={5} className="py-1.5 px-3 text-right">
                          GAS + OPERASIONAL ({recipe.gasPct}%)
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                          {formatRupiah(comp.gasCost, false)}
                        </td>
                        <td></td>
                      </tr>
                      {recipe.yieldPortions > 1 && (
                        <tr className="bg-slate-100 font-semibold text-slate-800 border-t border-slate-200">
                          <td colSpan={5} className="py-1.5 px-3 text-right">
                            TOTAL HPP ({formatRecipeQty(recipe.yieldPortions)}{' '}
                            porsi/sdt)
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                            {formatRupiah(comp.totalHpp, false)}
                          </td>
                          <td></td>
                        </tr>
                      )}
                      <tr className="bg-slate-800 font-bold text-white border-t border-slate-700">
                        <td colSpan={5} className="py-2 px-3 text-right">
                          {recipe.resultLabel}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-sm text-emerald-300">
                          {formatRupiah(comp.hppPerPorsi)}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddIngredientRow(recipe.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Bahan</span>
                  </button>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Yield: {formatRecipeQty(recipe.yieldPortions)}
                  </span>
                </div>
              </article>
            );
          })}

          {/* Special Card: LALAPAN + RATA2 SAMBAL */}
          {showLalapanCard && (
            <article className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden flex flex-col">
              <div className="bg-[#1e293b] text-white px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold tracking-wide">LALAPAN</h2>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Perhitungan porsi lalapan &amp; kombinasi rata-rata sambal
                  </div>
                </div>
                <span className="text-[11px] text-teal-300 font-mono">
                  {lalapanComputed.lalapanRows.length} item
                </span>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                      <th className="py-2 px-2.5 text-center w-9">No</th>
                      <th className="py-2 px-2.5 text-left">Bahan / Porsi</th>
                      <th className="py-2 px-2 text-center w-14">Sat</th>
                      <th className="py-2 px-2 text-right w-16 bg-sky-100/50">Qty</th>
                      <th className="py-2 px-2 text-right w-24 bg-teal-100/50">Harga</th>
                      <th className="py-2 px-2.5 text-right w-24 bg-slate-200/50">Total / Porsi</th>
                      <th className="py-2 px-1.5 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {lalapanComputed.lalapanRows.map((row, idx) => {
                      const isManual = row.sourceKind === 'manual';
                      const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/85';
                      return (
                        <React.Fragment key={row.item.id}>
                          <tr className={`${rowBg} hover:bg-sky-50/55 transition-colors`}>
                            <td className="py-1.5 px-2.5 text-center font-mono text-[11px] text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-2.5 font-medium text-slate-800">
                              {row.item.name}
                              {row.sourceKind === 'belanja' && (
                                <span className="block text-[10px] font-medium text-sky-700">
                                  Dari Belanja Harian
                                  {row.sourceDateLabel
                                    ? ` (${row.sourceDateLabel})`
                                    : ''}
                                </span>
                              )}
                              {row.sourceKind === 'daftar_harga' && (
                                <span className="block text-[10px] font-medium text-sky-700">
                                  Dari Daftar Harga Bahan Baku
                                </span>
                              )}
                              {row.sourceKind === 'monitoring' && (
                                <span className="block text-[10px] font-medium text-sky-700">
                                  Dari Monitoring Bulanan
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-center text-[11px] text-slate-600">
                              {row.item.unit}
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <RecipeDecimalInput
                                value={row.item.qty}
                                ariaLabel={`Qty lalapan ${row.item.name}`}
                                onCommit={(nextQty) =>
                                  handleUpdateLalapanItem(row.item.id, {
                                    qty: nextQty,
                                  })
                                }
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <RecipeRupiahInput
                                value={row.effectivePrice}
                                isManual={isManual}
                                isFromBelanja={
                                  row.sourceKind === 'belanja' ||
                                  row.sourceKind === 'daftar_harga' ||
                                  row.sourceKind === 'monitoring'
                                }
                                ariaLabel={`Harga lalapan ${row.item.name}`}
                                onCommit={(nextPrice) =>
                                  handleUpdateLalapanItem(row.item.id, {
                                    priceOverride: nextPrice,
                                  })
                                }
                              />
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatRupiah(row.lineTotal, false)}
                            </td>
                            <td className="py-1.5 px-1.5 text-center">
                              {isManual && (
                                <button
                                  type="button"
                                  title="Kembalikan harga standar"
                                  onClick={() =>
                                    handleUpdateLalapanItem(row.item.id, {
                                      priceOverride: null,
                                    })
                                  }
                                  className="p-1 text-amber-600 hover:text-amber-800 rounded"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                            </td>
                          </tr>
                          <tr
                            className={`${
                              idx % 2 === 0 ? 'bg-slate-50/60' : 'bg-slate-100/70'
                            } border-b border-slate-300/80`}
                          >
                            <td></td>
                            <td
                              colSpan={4}
                              className="py-1 px-2.5 text-[11px] text-slate-600"
                            >
                              <div className="flex items-center gap-1.5">
                                <span>1 {row.item.unit} =</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  aria-label={`Porsi per satuan ${row.item.name}`}
                                  value={String(row.item.portionsPerUnit)}
                                  onChange={(e) =>
                                    handleUpdateLalapanItem(row.item.id, {
                                      portionsPerUnit: Math.max(
                                        1,
                                        parseDecimalInput(e.target.value) || 1
                                      ),
                                    })
                                  }
                                  className="w-12 text-center font-mono text-[11px] text-slate-800 bg-white border border-slate-300 rounded px-1 py-0.5 focus:border-teal-600 outline-none"
                                />
                                <span>porsi</span>
                              </div>
                            </td>
                            <td className="py-1 px-2.5 text-right font-mono tabular-nums text-xs font-semibold text-slate-800">
                              {formatRupiah(row.costPerPortion, false)}
                            </td>
                            <td></td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>

                  <tfoot className="text-xs border-t border-slate-200">
                    <tr className="bg-slate-50 font-semibold text-slate-800">
                      <td colSpan={5} className="py-1.5 px-3 text-right">
                        Lalapan (per porsi)
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                        {formatRupiah(lalapanComputed.totalLalapanPerPorsi, false)}
                      </td>
                      <td></td>
                    </tr>
                    <tr className="bg-slate-50/80 font-medium text-slate-700">
                      <td colSpan={4} className="py-1.5 px-3 text-right">
                        Rata2 Sambal{' '}
                        <span className="text-[10px] text-slate-500">
                          ({lalapanComputed.isRata2Manual ? 'Manual' : 'Otomatis'})
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <RecipeRupiahInput
                          value={lalapanComputed.rata2Sambal}
                          isManual={lalapanComputed.isRata2Manual}
                          ariaLabel="Rata-rata HPP Sambal"
                          onCommit={(nextVal) =>
                            onUpdateData((prev) => ({
                              ...prev,
                              rata2SambalOverride: nextVal,
                            }))
                          }
                        />
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatRupiah(lalapanComputed.rata2Sambal, false)}
                      </td>
                      <td className="py-1.5 px-1.5 text-center">
                        {lalapanComputed.isRata2Manual && (
                          <button
                            type="button"
                            title="Gunakan rata-rata otomatis dari seluruh sambal"
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                rata2SambalOverride: null,
                              }))
                            }
                            className="p-1 text-amber-600 hover:text-amber-800 rounded"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                    <tr className="bg-slate-800 font-bold text-white border-t border-slate-700">
                      <td colSpan={5} className="py-2 px-3 text-right">
                        Lalapan + Sambal
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-sm text-emerald-300">
                        {formatRupiah(lalapanComputed.totalLalapanDanSambal)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </article>
          )}
        </section>
      )}
    </div>
  );
};
