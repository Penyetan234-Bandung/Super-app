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
import { createInitialHppNaskotPackages } from '../data/hppNaskotCatalog';
import {
  DailyShoppingSheet,
  HppLaukData,
  HppRecipe,
  HppSambalData,
  MonthlyStockStore,
  NaskotCookMethod,
  NaskotItemRow,
  NaskotPackage,
  NaskotVariant,
  PriceListItem,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import { formatRupiah, parseDecimalInput } from '../utils/format';
import {
  LatestPriceSource,
  buildLatestIngredientPriceMap,
  lookupLatestPrice,
} from '../utils/latestPrices';
import { computeHppLauk } from './HppLauk';
import { computeLalapanAndRataSambal } from './HppSambal';
import {
  RecipeDecimalInput,
  RecipeRupiahInput,
  buildSayuranExternalSubRecipeMap,
  computeHppRecipes,
  formatRecipeQty,
} from './HppSayuran';

interface HppNaskotProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  daftarHargaItems: PriceListItem[];
  hppSambalData: HppSambalData;
  hppLaukData?: HppLaukData;
  hppSayuranRecipes?: HppRecipe[];
  packages: NaskotPackage[];
  onUpdatePackages: (
    updater: (prev: NaskotPackage[]) => NaskotPackage[]
  ) => void;
}

type NaskotFilter =
  | 'all'
  | 'reguler'
  | 'hemat'
  | 'goreng'
  | 'bakar'
  | 'high_foodcost';

type NaskotViewMode = 'cards' | 'comparison';

export interface ComputedNaskotRow {
  row: NaskotItemRow;
  effectivePrice: number;
  lineTotal: number;
  sourceKind:
    | 'manual'
    | 'hpp_sambal'
    | 'hpp_lauk'
    | 'hpp_sayuran'
    | 'lalapan'
    | LatestPriceSource
    | 'standar';
  sourceDateLabel?: string;
}

export interface ComputedNaskotPackage {
  pkg: NaskotPackage;
  items: ComputedNaskotRow[];
  subtotal: number;
  operationalCost: number;
  totalHpp: number;
  grossMargin: number;
  foodCostPct: number;
}

const FILTER_OPTIONS: Array<{ id: NaskotFilter; label: string }> = [
  { id: 'all', label: 'Semua (20)' },
  { id: 'reguler', label: 'Naskot Reguler' },
  { id: 'hemat', label: 'NK Hemat' },
  { id: 'goreng', label: 'Goreng' },
  { id: 'bakar', label: 'Bakar' },
  { id: 'high_foodcost', label: 'Food Cost > 65%' },
];

const VARIANT_LABELS: Record<NaskotVariant, string> = {
  reguler: 'Naskot Reguler',
  hemat: 'NK Hemat',
};

function formatFoodCostPct(pct: number): string {
  return `${pct.toFixed(2).replace('.', ',')}%`;
}

function getFoodCostStatus(pct: number): {
  label: string;
  toneClass: string;
} {
  if (pct <= 0) {
    return { label: 'Belum dihitung', toneClass: 'text-slate-500' };
  }
  if (pct > 100) {
    return { label: 'Rugi (>100%)', toneClass: 'text-rose-700' };
  }
  if (pct > 65) {
    return { label: 'Tinggi (>65%)', toneClass: 'text-amber-700' };
  }
  return { label: 'Sehat', toneClass: 'text-emerald-700' };
}

export function computeNaskotPackages(
  packages: NaskotPackage[],
  hppSambalData: HppSambalData,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncLiveSources: boolean,
  daftarHargaItems: PriceListItem[] = [],
  hppLaukData?: HppLaukData,
  hppSayuranRecipes?: HppRecipe[]
): ComputedNaskotPackage[] {
  const latestPrices = buildLatestIngredientPriceMap(
    monthKey,
    sheets,
    monthlyStockStore,
    daftarHargaItems
  );

  const { computed: computedSambal } = computeHppRecipes(
    hppSambalData.recipes,
    monthKey,
    sheets,
    monthlyStockStore,
    syncLiveSources,
    daftarHargaItems
  );

  const lalapan = computeLalapanAndRataSambal(
    hppSambalData,
    monthKey,
    sheets,
    monthlyStockStore,
    syncLiveSources,
    computedSambal,
    daftarHargaItems
  );

  const sambalById = new Map(computedSambal.map((c) => [c.recipe.id, c]));

  const laukComputed = hppLaukData
    ? computeHppLauk(
        hppLaukData,
        hppSambalData,
        monthKey,
        sheets,
        monthlyStockStore,
        syncLiveSources,
        daftarHargaItems
      )
    : null;
  const laukBatchById = new Map(
    (laukComputed?.batchSummaries ?? []).map((b) => [b.id, b])
  );
  const laukRecipeById = new Map(
    (laukComputed?.computed ?? []).map((c) => [c.recipe.id, c])
  );

  const externalSayuranSubMap = buildSayuranExternalSubRecipeMap(
    hppLaukData,
    hppSambalData,
    monthKey,
    sheets,
    monthlyStockStore,
    syncLiveSources,
    daftarHargaItems
  );
  const computedSayuran = hppSayuranRecipes
    ? computeHppRecipes(
        hppSayuranRecipes,
        monthKey,
        sheets,
        monthlyStockStore,
        syncLiveSources,
        daftarHargaItems,
        externalSayuranSubMap
      ).computed
    : [];
  const sayuranById = new Map(computedSayuran.map((c) => [c.recipe.id, c]));

  return packages.map((pkg) => {
    const items: ComputedNaskotRow[] = pkg.items.map((row) => {
      const isManual =
        row.priceOverride !== null && row.priceOverride !== undefined;
      let effectivePrice = row.defaultPrice;
      let sourceKind: ComputedNaskotRow['sourceKind'] = 'standar';
      let sourceDateLabel: string | undefined;

      if (isManual) {
        effectivePrice = row.priceOverride!;
        sourceKind = 'manual';
      } else if (syncLiveSources) {
        if (row.linkedLalapan) {
          if (lalapan.totalLalapanPerPorsi > 0) {
            effectivePrice = lalapan.totalLalapanPerPorsi;
            sourceKind = 'lalapan';
          }
        } else if (row.linkedHppSambalId) {
          const linked = sambalById.get(row.linkedHppSambalId);
          if (linked) {
            const yieldP =
              linked.recipe.yieldPortions > 0 ? linked.recipe.yieldPortions : 1;
            const liveUnitCost = row.linkedRawPreGas
              ? Math.round(linked.subtotalIngredients / yieldP)
              : linked.hppPerPorsi;
            if (liveUnitCost > 0) {
              effectivePrice = liveUnitCost;
              sourceKind = 'hpp_sambal';
            }
          }
        } else if (row.linkedHppBatchGroup && laukBatchById.has(row.linkedHppBatchGroup)) {
          const batch = laukBatchById.get(row.linkedHppBatchGroup)!;
          const baseVal = batch.avgRaw + batch.olesCost;
          const div =
            row.linkedScaleDivisor && row.linkedScaleDivisor > 0
              ? row.linkedScaleDivisor
              : row.linkedRawPreGas
                ? 1.3
                : 1;
          const liveCost = Math.round(baseVal / div);
          if (liveCost > 0) {
            effectivePrice = liveCost;
            sourceKind = 'hpp_lauk';
          }
        } else if (row.linkedHppLaukId && laukRecipeById.has(row.linkedHppLaukId)) {
          const linked = laukRecipeById.get(row.linkedHppLaukId)!;
          const div =
            row.linkedScaleDivisor && row.linkedScaleDivisor > 0
              ? row.linkedScaleDivisor
              : row.linkedRawPreGas
                ? 1.3
                : 1;
          const liveCost = Math.round(linked.finalPerPorsiRaw / div);
          if (liveCost > 0) {
            effectivePrice = liveCost;
            sourceKind = 'hpp_lauk';
          }
        } else if (
          row.linkedHppSayuranId &&
          sayuranById.has(row.linkedHppSayuranId)
        ) {
          const linked = sayuranById.get(row.linkedHppSayuranId)!;
          const div =
            row.linkedScaleDivisor && row.linkedScaleDivisor > 0
              ? row.linkedScaleDivisor
              : 1;
          const liveCost = Math.round(linked.hppPerPorsiRaw / div);
          if (liveCost > 0) {
            effectivePrice = liveCost;
            sourceKind = 'hpp_sayuran';
          }
        } else if (row.linkedShoppingItemId || pkg.isCustom) {
          const liveMatch = lookupLatestPrice(latestPrices, {
            linkedShoppingItemId: row.linkedShoppingItemId,
            name: row.name,
            unit: row.unit,
          });
          if (liveMatch) {
            effectivePrice = liveMatch.price;
            sourceKind = liveMatch.source;
            sourceDateLabel = liveMatch.dateLabel;
          }
        }
      }

      const lineTotal = (row.qty || 0) * effectivePrice;
      return {
        row,
        effectivePrice,
        lineTotal,
        sourceKind,
        sourceDateLabel,
      };
    });

    const subtotal = Math.round(items.reduce((s, i) => s + i.lineTotal, 0));
    const operationalCost = Math.round(subtotal * ((pkg.operationalPct || 0) / 100));
    const totalHpp = subtotal + operationalCost;
    const grossMargin = (pkg.sellingPrice || 0) - totalHpp;
    const foodCostPct =
      pkg.sellingPrice > 0 ? (totalHpp / pkg.sellingPrice) * 100 : 0;

    return {
      pkg,
      items,
      subtotal,
      operationalCost,
      totalHpp,
      grossMargin,
      foodCostPct,
    };
  });
}

export function exportHppNaskotToExcel(
  packages: NaskotPackage[],
  hppSambalData: HppSambalData,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncLiveSources = true,
  daftarHargaItems: PriceListItem[] = [],
  hppLaukData?: HppLaukData,
  hppSayuranRecipes?: HppRecipe[]
): void {
  const computed = computeNaskotPackages(
    packages,
    hppSambalData,
    monthKey,
    sheets,
    monthlyStockStore,
    syncLiveSources,
    daftarHargaItems,
    hppLaukData,
    hppSayuranRecipes
  );

  const rows: ExcelCell[][] = [
    ['HPP NASKOT PENYETAN 234'],
    ['Bulan Referensi', monthKey],
    [],
  ];

  for (const item of computed) {
    rows.push([item.pkg.name, VARIANT_LABELS[item.pkg.variant]]);
    rows.push(['No', 'Bahan Baku', 'Satuan', 'Qty', 'Harga', 'Total', 'Sumber']);

    item.items.forEach((it, idx) => {
      rows.push([
        idx + 1,
        it.row.name,
        it.row.unit,
        it.row.qty,
        Math.round(it.effectivePrice),
        Math.round(it.lineTotal),
        it.sourceKind,
      ]);
    });

    rows.push([null, 'JUMLAH', null, null, null, item.subtotal, null]);
    if (item.pkg.operationalPct > 0) {
      rows.push([
        null,
        `BY OPERASIONAL (${item.pkg.operationalPct}%)`,
        null,
        null,
        null,
        item.operationalCost,
        null,
      ]);
      rows.push([null, 'TOTAL HPP', null, null, null, item.totalHpp, null]);
    }
    rows.push([
      null,
      'HARGA JUAL',
      null,
      null,
      null,
      item.pkg.sellingPrice,
      null,
    ]);
    rows.push([
      null,
      'FOOD COST (%)',
      null,
      null,
      null,
      formatFoodCostPct(item.foodCostPct),
      null,
    ]);
    rows.push([]);
  }

  exportRowsToExcel(`hpp-naskot-penyetan-234-${monthKey}.xlsx`, [
    { name: 'HPP Naskot', rows },
  ]);
}

export const HppNaskot: React.FC<HppNaskotProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  daftarHargaItems,
  hppSambalData,
  hppLaukData,
  hppSayuranRecipes,
  packages,
  onUpdatePackages,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<NaskotFilter>('all');
  const [viewMode, setViewMode] = useState<NaskotViewMode>('cards');
  const [syncLiveSources, setSyncLiveSources] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [showAddPackage, setShowAddPackage] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVariant, setNewVariant] = useState<NaskotVariant>('reguler');
  const [newCookMethod, setNewCookMethod] = useState<NaskotCookMethod>('goreng');
  const [newSellingPrice, setNewSellingPrice] = useState('30000');

  const computedPackages = useMemo(
    () =>
      computeNaskotPackages(
        packages,
        hppSambalData,
        monthKey,
        sheets,
        monthlyStockStore,
        syncLiveSources,
        daftarHargaItems,
        hppLaukData,
        hppSayuranRecipes
      ),
    [
      packages,
      hppSambalData,
      monthKey,
      sheets,
      monthlyStockStore,
      syncLiveSources,
      daftarHargaItems,
      hppLaukData,
      hppSayuranRecipes,
    ]
  );

  const stats = useMemo(() => {
    const reguler = computedPackages.filter((c) => c.pkg.variant === 'reguler');
    const hemat = computedPackages.filter((c) => c.pkg.variant === 'hemat');

    const avgReguler =
      reguler.length > 0
        ? Math.round(
            reguler.reduce((s, c) => s + c.totalHpp, 0) / reguler.length
          )
        : 0;
    const avgHemat =
      hemat.length > 0
        ? Math.round(hemat.reduce((s, c) => s + c.totalHpp, 0) / hemat.length)
        : 0;

    const validFoodCost = computedPackages.filter((c) => c.foodCostPct > 0);
    const avgFoodCostPct =
      validFoodCost.length > 0
        ? validFoodCost.reduce((s, c) => s + c.foodCostPct, 0) /
          validFoodCost.length
        : 0;

    const overBudgetCount = computedPackages.filter(
      (c) => c.foodCostPct > 65
    ).length;
    const lossCount = computedPackages.filter(
      (c) => c.foodCostPct > 100
    ).length;

    return {
      totalCount: computedPackages.length,
      regulerCount: reguler.length,
      hematCount: hemat.length,
      avgReguler,
      avgHemat,
      avgFoodCostPct,
      overBudgetCount,
      lossCount,
    };
  }, [computedPackages]);

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return computedPackages.filter((comp) => {
      if (filter === 'reguler' && comp.pkg.variant !== 'reguler') return false;
      if (filter === 'hemat' && comp.pkg.variant !== 'hemat') return false;
      if (filter === 'goreng' && comp.pkg.cookMethod !== 'goreng') return false;
      if (filter === 'bakar' && comp.pkg.cookMethod !== 'bakar') return false;
      if (filter === 'high_foodcost' && comp.foodCostPct <= 65) return false;

      if (q) {
        const matchPkg = comp.pkg.name.toLowerCase().includes(q);
        const matchItem = comp.items.some((i) =>
          i.row.name.toLowerCase().includes(q)
        );
        return matchPkg || matchItem;
      }
      return true;
    });
  }, [computedPackages, filter, searchQuery]);

  const handleUpdatePackageMeta = (
    pkgId: string,
    patch: Partial<Pick<NaskotPackage, 'operationalPct' | 'sellingPrice'>>
  ) => {
    onUpdatePackages((prev) =>
      prev.map((p) => (p.id === pkgId ? { ...p, ...patch } : p))
    );
  };

  const handleUpdateItemRow = (
    pkgId: string,
    rowId: string,
    patch: Partial<NaskotItemRow>
  ) => {
    onUpdatePackages((prev) =>
      prev.map((pkg) =>
        pkg.id === pkgId
          ? {
              ...pkg,
              items: pkg.items.map((r) =>
                r.id === rowId ? { ...r, ...patch } : r
              ),
            }
          : pkg
      )
    );
  };

  const handleAddItemRow = (pkgId: string) => {
    const newRow: NaskotItemRow = {
      id: `nk_row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: 'Komponen Tambahan',
      unit: 'porsi',
      qty: 1,
      defaultPrice: 0,
      priceOverride: null,
    };
    onUpdatePackages((prev) =>
      prev.map((pkg) =>
        pkg.id === pkgId ? { ...pkg, items: [...pkg.items, newRow] } : pkg
      )
    );
  };

  const handleRemoveItemRow = (pkgId: string, rowId: string) => {
    onUpdatePackages((prev) =>
      prev.map((pkg) =>
        pkg.id === pkgId
          ? { ...pkg, items: pkg.items.filter((r) => r.id !== rowId) }
          : pkg
      )
    );
  };

  const handleCreatePackage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim().toUpperCase();
    if (!trimmed) return;
    const price = Math.max(0, parseDecimalInput(newSellingPrice));
    const opsPct = newVariant === 'hemat' ? 20 : 0;
    const id = `naskot_custom_${Date.now()}`;

    const baseItems: NaskotItemRow[] =
      newVariant === 'reguler'
        ? [
            {
              id: `${id}_1`,
              name: 'Nasi Putih',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 1576,
              priceOverride: null,
              linkedHppSambalId: 'hs_nasi_putih',
            },
            {
              id: `${id}_2`,
              name: 'Lauk Utama',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 10000,
              priceOverride: null,
            },
            {
              id: `${id}_3`,
              name: 'Sambel Bawang',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 640,
              priceOverride: null,
              linkedHppSambalId: 'hs_bawang_merah',
            },
            {
              id: `${id}_4`,
              name: 'Lalapan',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 817,
              priceOverride: null,
              linkedLalapan: true,
            },
            {
              id: `${id}_5`,
              name: 'Kotak Besar',
              unit: 'pcs',
              qty: 1,
              defaultPrice: 1600,
              priceOverride: null,
            },
          ]
        : [
            {
              id: `${id}_1`,
              name: 'Nasi Putih',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 1576,
              priceOverride: null,
              linkedHppSambalId: 'hs_nasi_putih',
            },
            {
              id: `${id}_2`,
              name: 'Lauk Utama',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 8000,
              priceOverride: null,
            },
            {
              id: `${id}_3`,
              name: 'Sambel Kecombrang',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 1075,
              priceOverride: null,
              linkedHppSambalId: 'hs_kecombrang',
              linkedRawPreGas: true,
            },
            {
              id: `${id}_4`,
              name: 'Lalapan',
              unit: 'porsi',
              qty: 1,
              defaultPrice: 817,
              priceOverride: null,
              linkedLalapan: true,
            },
            {
              id: `${id}_5`,
              name: 'Kotak Besar',
              unit: 'pcs',
              qty: 1,
              defaultPrice: 1300,
              priceOverride: null,
            },
          ];

    const created: NaskotPackage = {
      id,
      name: trimmed,
      variant: newVariant,
      protein: 'lainnya',
      cookMethod: newCookMethod,
      operationalPct: opsPct,
      sellingPrice: price,
      items: baseItems,
      isCustom: true,
    };

    onUpdatePackages((prev) => [created, ...prev]);
    setNewName('');
    setShowAddPackage(false);
  };

  const handleDeletePackage = (pkgId: string) => {
    if (confirmDeleteId === pkgId) {
      onUpdatePackages((prev) => prev.filter((p) => p.id !== pkgId));
      setConfirmDeleteId(null);
    } else {
      setConfirmDeleteId(pkgId);
      setTimeout(() => setConfirmDeleteId(null), 3500);
    }
  };

  const handleSyncPackagingFromShopping = () => {
    const latestPrices = buildLatestIngredientPriceMap(
      monthKey,
      sheets,
      monthlyStockStore,
      daftarHargaItems
    );

    let updated = 0;
    onUpdatePackages((prev) =>
      prev.map((pkg) => ({
        ...pkg,
        items: pkg.items.map((row) => {
          if (
            row.linkedHppSambalId ||
            row.linkedLalapan ||
            row.linkedHppLaukId ||
            row.linkedHppBatchGroup ||
            row.linkedHppSayuranId ||
            (!row.linkedShoppingItemId && !pkg.isCustom)
          ) {
            return row;
          }
          const match = lookupLatestPrice(latestPrices, {
            linkedShoppingItemId: row.linkedShoppingItemId,
            name: row.name,
            unit: row.unit,
          });

          if (match && match.price !== row.defaultPrice) {
            updated += 1;
            return { ...row, defaultPrice: match.price, priceOverride: null };
          }
          return row;
        }),
      }))
    );

    setSyncNotice(
      updated > 0
        ? `${updated} komponen kemasan diperbarui dari harga Belanja / Daftar Harga bulan ${formatMonthLabel(
            monthKey
          )}.`
        : 'Harga komponen kemasan sudah sesuai dengan harga terkini.'
    );
    setTimeout(() => setSyncNotice(null), 4500);
  };

  const handleResetAll = () => {
    if (confirmReset) {
      onUpdatePackages(() => createInitialHppNaskotPackages());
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
              HPP Naskot Penyetan 234
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Kalkulasi HPP paket Nasi Kotak Reguler &amp; NK Hemat, harga jual,
              dan persentase food cost ·{' '}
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
              onClick={() => setSyncLiveSources((v) => !v)}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                syncLiveSources
                  ? 'bg-teal-50 border-teal-300 text-teal-800'
                  : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                Harga Terkini: {syncLiveSources ? 'Otomatis' : 'Standar'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSyncPackagingFromShopping}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Sinkron Kemasan</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddPackage((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Paket</span>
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
              <span>
                {confirmReset ? 'Klik Lagi untuk Reset' : 'Reset Standar'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportHppNaskotToExcel(
                  packages,
                  hppSambalData,
                  monthKey,
                  sheets,
                  monthlyStockStore,
                  syncLiveSources,
                  daftarHargaItems,
                  hppLaukData,
                  hppSayuranRecipes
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

        {showAddPackage && (
          <form
            onSubmit={handleCreatePackage}
            className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nama Paket Naskot
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: NASKOT EMPAL GORENG"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full min-h-[36px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Varian
              </label>
              <select
                value={newVariant}
                onChange={(e) =>
                  setNewVariant(e.target.value as NaskotVariant)
                }
                className="w-full min-h-[36px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              >
                <option value="reguler">Naskot Reguler</option>
                <option value="hemat">NK Hemat (+20% Ops)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Masakan
              </label>
              <select
                value={newCookMethod}
                onChange={(e) =>
                  setNewCookMethod(e.target.value as NaskotCookMethod)
                }
                className="w-full min-h-[36px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              >
                <option value="goreng">Goreng</option>
                <option value="bakar">Bakar</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Harga Jual (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={newSellingPrice}
                onChange={(e) => setNewSellingPrice(e.target.value)}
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
                onClick={() => setShowAddPackage(false)}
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
            Total Paket Naskot
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {stats.regulerCount} Reguler · {stats.hematCount} NK Hemat
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Rata-rata HPP Reguler
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {formatRupiah(stats.avgReguler)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            13 komponen lengkap per box
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Rata-rata HPP NK Hemat
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
            {formatRupiah(stats.avgHemat)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            8 komponen + By Operasional 20%
          </div>
        </div>

        <div
          className={`bg-white border border-slate-300/80 border-t-2 ${
            stats.lossCount > 0
              ? 'border-t-rose-600'
              : stats.overBudgetCount > 0
                ? 'border-t-amber-500'
                : 'border-t-emerald-600'
          } shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4`}
        >
          <div className="text-xs font-semibold text-slate-600">
            Rata-rata Food Cost
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              stats.lossCount > 0
                ? 'text-rose-700'
                : stats.overBudgetCount > 0
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            {formatFoodCostPct(stats.avgFoodCostPct)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {stats.overBudgetCount} paket &gt; 65%
            {stats.lossCount > 0 ? ` · ${stats.lossCount} paket rugi` : ''}
          </div>
        </div>
      </section>

      {/* Search, Segmented Filter & View Mode */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari paket atau lauk (mis. Boiler, Pejantan, Bebek, Lele)..."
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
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

          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'cards'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kartu Resep
            </button>
            <button
              type="button"
              onClick={() => setViewMode('comparison')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'comparison'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tabel Ringkasan
            </button>
          </div>
        </div>
      </section>

      {/* Main Content */}
      {filteredPackages.length === 0 ? (
        <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Tidak ada paket naskot yang cocok dengan filter saat ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilter('all');
            }}
            className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors"
          >
            Tampilkan Semua Paket
          </button>
        </div>
      ) : viewMode === 'comparison' ? (
        <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Ringkasan HPP &amp; Margin Naskot
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Perbandingan biaya pokok, biaya operasional, harga jual, dan
                food cost setiap paket
              </p>
            </div>
            <span className="text-xs font-mono text-teal-300 tabular-nums">
              {filteredPackages.length} paket ditampilkan
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                  <th className="py-2.5 pl-5 pr-2 text-center w-10">No</th>
                  <th className="py-2.5 px-3 text-left">Nama Paket</th>
                  <th className="py-2.5 px-3 text-left">Varian</th>
                  <th className="py-2.5 px-3 text-right">Subtotal Bahan</th>
                  <th className="py-2.5 px-3 text-right">Ops</th>
                  <th className="py-2.5 px-3 text-right bg-slate-200/60">Total HPP</th>
                  <th className="py-2.5 px-3 text-right bg-sky-100/50">Harga Jual</th>
                  <th className="py-2.5 px-3 text-right bg-emerald-100/60">Margin Kotor</th>
                  <th className="py-2.5 pl-3 pr-5 text-right bg-amber-100/50">Food Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {filteredPackages.map((comp, idx) => {
                  const status = getFoodCostStatus(comp.foodCostPct);
                  return (
                    <tr
                      key={comp.pkg.id}
                      className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                    >
                      <td className="py-2.5 pl-5 pr-2 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {comp.pkg.name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {VARIANT_LABELS[comp.pkg.variant]}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatRupiah(comp.subtotal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {comp.pkg.operationalPct > 0
                          ? formatRupiah(comp.operationalCost)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 bg-slate-100/50">
                        {formatRupiah(comp.totalHpp)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {formatRupiah(comp.pkg.sellingPrice)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                          comp.grossMargin < 0
                            ? 'text-rose-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatRupiah(comp.grossMargin)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right">
                        <div className="font-mono font-bold tabular-nums text-slate-900">
                          {formatFoodCostPct(comp.foodCostPct)}
                        </div>
                        <div className={`text-[11px] font-medium ${status.toneClass}`}>
                          {status.label}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          {filteredPackages.map((comp) => {
            const { pkg } = comp;
            const status = getFoodCostStatus(comp.foodCostPct);
            return (
              <article
                key={pkg.id}
                className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden flex flex-col"
              >
                {/* Dark Slate Card Header */}
                <div className="bg-[#1e293b] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold tracking-wide truncate">
                      {pkg.name}
                    </h2>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {VARIANT_LABELS[pkg.variant]} · {comp.items.length} item
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                      <span>Ops</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Persen operasional ${pkg.name}`}
                        value={String(pkg.operationalPct)}
                        onChange={(e) =>
                          handleUpdatePackageMeta(pkg.id, {
                            operationalPct: Math.max(
                              0,
                              parseDecimalInput(e.target.value)
                            ),
                          })
                        }
                        className="w-10 text-right font-mono text-xs text-white bg-slate-700/80 border border-slate-600 rounded px-1 py-0.5 focus:border-teal-400 outline-none"
                      />
                      <span>%</span>
                    </label>

                    {pkg.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeletePackage(pkg.id)}
                        title="Hapus paket"
                        className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                          confirmDeleteId === pkg.id
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-300 hover:text-rose-300 hover:bg-slate-700'
                        }`}
                      >
                        {confirmDeleteId === pkg.id ? (
                          'Hapus?'
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Components Table */}
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                        <th className="py-2 px-2.5 text-center w-9">No</th>
                        <th className="py-2 px-2.5 text-left">Bahan Baku</th>
                        <th className="py-2 px-2 text-center w-16">Satuan</th>
                        <th className="py-2 px-2 text-right w-16 bg-sky-100/50">Qty</th>
                        <th className="py-2 px-2 text-right w-24 bg-teal-100/50">Harga</th>
                        <th className="py-2 px-2.5 text-right w-24 bg-slate-200/50">Total</th>
                        <th className="py-2 px-1.5 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80">
                      {comp.items.map((item, idx) => {
                        const isManual = item.sourceKind === 'manual';
                        const isFromRecipe =
                          item.sourceKind === 'hpp_sambal' ||
                          item.sourceKind === 'hpp_lauk' ||
                          item.sourceKind === 'hpp_sayuran' ||
                          item.sourceKind === 'lalapan';
                        const isFromExternal =
                          item.sourceKind === 'belanja' ||
                          item.sourceKind === 'daftar_harga' ||
                          item.sourceKind === 'monitoring';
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
                                aria-label={`Nama komponen ${item.row.name}`}
                                value={item.row.name}
                                onChange={(e) =>
                                  handleUpdateItemRow(pkg.id, item.row.id, {
                                    name: e.target.value,
                                  })
                                }
                                className="w-full min-w-[120px] text-xs font-medium text-slate-800 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded px-1 py-0.5 outline-none"
                              />
                              {item.sourceKind === 'hpp_sambal' && (
                                <span className="block px-1 text-[10px] font-medium text-teal-700">
                                  Terhubung HPP Sambal &amp; Nasi
                                </span>
                              )}
                              {item.sourceKind === 'hpp_lauk' && (
                                <span className="block px-1 text-[10px] font-medium text-teal-700">
                                  Terhubung HPP Lauk
                                </span>
                              )}
                              {item.sourceKind === 'hpp_sayuran' && (
                                <span className="block px-1 text-[10px] font-medium text-teal-700">
                                  Terhubung HPP Sayuran
                                </span>
                              )}
                              {item.sourceKind === 'lalapan' && (
                                <span className="block px-1 text-[10px] font-medium text-teal-700">
                                  Terhubung HPP Lalapan
                                </span>
                              )}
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
                                  handleUpdateItemRow(pkg.id, item.row.id, {
                                    unit: e.target.value,
                                  })
                                }
                                className="w-16 text-center text-[11px] text-slate-600 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded px-1 py-0.5 outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <RecipeDecimalInput
                                value={item.row.qty}
                                ariaLabel={`Qty ${item.row.name} pada ${pkg.name}`}
                                onCommit={(nextQty) =>
                                  handleUpdateItemRow(pkg.id, item.row.id, {
                                    qty: nextQty,
                                  })
                                }
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <RecipeRupiahInput
                                value={item.effectivePrice}
                                isManual={isManual}
                                isFromRecipe={isFromRecipe}
                                isFromBelanja={isFromExternal}
                                ariaLabel={`Harga ${item.row.name} pada ${pkg.name}`}
                                onCommit={(nextPrice) =>
                                  handleUpdateItemRow(pkg.id, item.row.id, {
                                    priceOverride: nextPrice,
                                  })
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
                                    handleUpdateItemRow(pkg.id, item.row.id, {
                                      priceOverride: null,
                                    })
                                  }
                                  className="p-1 text-amber-600 hover:text-amber-800 rounded"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Hapus baris"
                                  onClick={() =>
                                    handleRemoveItemRow(pkg.id, item.row.id)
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
                          {formatRupiah(comp.subtotal, false)}
                        </td>
                        <td></td>
                      </tr>

                      {pkg.operationalPct > 0 && (
                        <>
                          <tr className="bg-slate-50/70 font-medium text-slate-600">
                            <td colSpan={5} className="py-1.5 px-3 text-right">
                              BY OPERASIONAL ({formatRecipeQty(pkg.operationalPct)}%)
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                              {formatRupiah(comp.operationalCost, false)}
                            </td>
                            <td></td>
                          </tr>
                          <tr className="bg-slate-100 font-bold text-slate-900 border-t border-slate-200">
                            <td colSpan={5} className="py-1.5 px-3 text-right">
                              TOTAL HPP
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                              {formatRupiah(comp.totalHpp, false)}
                            </td>
                            <td></td>
                          </tr>
                        </>
                      )}

                      <tr className="bg-white border-t border-slate-200 font-semibold text-slate-800">
                        <td colSpan={5} className="py-1.5 px-3 text-right">
                          HARGA JUAL
                        </td>
                        <td className="py-1 px-2.5 text-right">
                          <RecipeRupiahInput
                            value={pkg.sellingPrice}
                            isManual={false}
                            isFromBelanja={false}
                            ariaLabel={`Harga jual ${pkg.name}`}
                            onCommit={(nextSelling) =>
                              handleUpdatePackageMeta(pkg.id, {
                                sellingPrice: nextSelling ?? 0,
                              })
                            }
                          />
                        </td>
                        <td></td>
                      </tr>

                      <tr
                        className={`border-t-2 font-bold ${
                          comp.foodCostPct > 100
                            ? 'bg-rose-950 text-white border-rose-800'
                            : comp.foodCostPct > 65
                            ? 'bg-amber-950 text-white border-amber-800'
                            : 'bg-slate-800 text-white border-slate-700'
                        }`}
                      >
                        <td colSpan={5} className="py-2 px-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-medium ${
                                comp.foodCostPct > 100
                                  ? 'text-rose-200'
                                  : comp.foodCostPct > 65
                                  ? 'text-amber-200'
                                  : 'text-slate-300'
                              }`}
                            >
                              Margin {formatRupiah(comp.grossMargin)} · {status.label}
                            </span>
                            <span className="whitespace-nowrap">FOOD COST (%)</span>
                          </div>
                        </td>
                        <td
                          className={`py-2 px-2.5 text-right font-mono text-sm tabular-nums ${
                            comp.foodCostPct > 100
                              ? 'text-rose-300'
                              : comp.foodCostPct > 65
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {formatFoodCostPct(comp.foodCostPct)}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Card Bottom Action */}
                <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddItemRow(pkg.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:text-teal-900 hover:bg-teal-50 rounded transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    Tambah Komponen
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Klik nominal Harga / Jual untuk simulasi
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
