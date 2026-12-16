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
import { createInitialHppSayuranRecipes } from '../data/hppSayuranCatalog';
import {
  DailyShoppingSheet,
  HppIngredientRow,
  HppLaukData,
  HppRecipe,
  HppRecipeGroup,
  HppSambalData,
  MonthlyStockStore,
  PriceListItem,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import {
  formatRupiah,
  parseDecimalInput,
  parseRupiahInput,
} from '../utils/format';
import {
  LatestIngredientPriceMap,
  LatestPriceSource,
  buildLatestIngredientPriceMap,
  lookupLatestPrice,
} from '../utils/latestPrices';

interface HppSayuranProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  daftarHargaItems: PriceListItem[];
  hppLaukData?: HppLaukData;
  hppSambalData?: HppSambalData;
  recipes: HppRecipe[];
  onUpdateRecipes: (updater: (prev: HppRecipe[]) => HppRecipe[]) => void;
}

type GroupFilter = 'all' | HppRecipeGroup;

const GROUP_LABELS: Record<HppRecipeGroup, string> = {
  sayur_tumis: 'Sayur & Tumis',
  pepes_bumbu: 'Pepes & Bumbu',
  balado_capcay: 'Balado & Capcay',
  goreng_bakar: 'Goreng & Bakar',
  sambal_ulek: 'Sambal Ulek & Penyet',
  sambal_padang_dadak: 'Padang & Dadak',
  sambal_pelengkap: 'Pelengkap & Biang',
  nasi: 'Aneka Nasi',
};

const GROUP_OPTIONS: Array<{ id: GroupFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'sayur_tumis', label: 'Sayur & Tumis' },
  { id: 'pepes_bumbu', label: 'Pepes & Bumbu' },
  { id: 'balado_capcay', label: 'Balado & Capcay' },
  { id: 'goreng_bakar', label: 'Goreng & Bakar' },
];

export function formatRecipeQty(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(value);
}

export type HppPriceSourceKind =
  | 'manual'
  | 'recipe'
  | LatestPriceSource
  | 'standar';

export interface ComputedIngredientRow {
  row: HppIngredientRow;
  effectivePrice: number;
  lineTotal: number;
  sourceKind: HppPriceSourceKind;
  sourceDateLabel?: string;
}

export interface ComputedHppRecipe {
  recipe: HppRecipe;
  ingredients: ComputedIngredientRow[];
  extraAfterGasRows: ComputedIngredientRow[];
  subtotalIngredients: number;
  gasCost: number;
  totalAfterGas: number;
  extraTotal: number;
  totalHpp: number;
  hppPerPorsiRaw: number;
  hppPerPorsi: number;
  zeroPriceCount: number;
}

function resolveIngredientRow(
  row: HppIngredientRow,
  latestPrices: LatestIngredientPriceMap,
  syncShoppingPrices: boolean,
  recipeHppById?: Map<string, number>
): ComputedIngredientRow {
  const isManual =
    row.priceOverride !== null && row.priceOverride !== undefined;

  let effectivePrice = row.defaultPrice;
  let sourceKind: HppPriceSourceKind = 'standar';
  let sourceDateLabel: string | undefined;

  if (isManual) {
    effectivePrice = row.priceOverride!;
    sourceKind = 'manual';
  } else if (
    row.linkedRecipeId &&
    recipeHppById &&
    recipeHppById.has(row.linkedRecipeId)
  ) {
    effectivePrice = recipeHppById.get(row.linkedRecipeId)!;
    sourceKind = 'recipe';
  } else if (syncShoppingPrices) {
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

  const lineTotal = (row.qty || 0) * effectivePrice;
  return {
    row,
    effectivePrice,
    lineTotal,
    sourceKind,
    sourceDateLabel,
  };
}

function computeSingleRecipe(
  recipe: HppRecipe,
  latestPrices: LatestIngredientPriceMap,
  syncShoppingPrices: boolean,
  recipeHppById?: Map<string, number>
): ComputedHppRecipe {
  const ingredients = recipe.ingredients.map((r) =>
    resolveIngredientRow(r, latestPrices, syncShoppingPrices, recipeHppById)
  );
  const extraAfterGasRows = (recipe.extraAfterGasRows ?? []).map((r) =>
    resolveIngredientRow(r, latestPrices, syncShoppingPrices, recipeHppById)
  );

  const subtotalIngredients = ingredients.reduce(
    (sum, item) => sum + item.lineTotal,
    0
  );
  const gasCost = subtotalIngredients * ((recipe.gasPct || 0) / 100);
  const totalAfterGas = subtotalIngredients + gasCost;
  const extraTotal = extraAfterGasRows.reduce(
    (sum, item) => sum + item.lineTotal,
    0
  );
  const totalHpp = totalAfterGas + extraTotal;
  const yieldVal = recipe.yieldPortions > 0 ? recipe.yieldPortions : 1;
  const hppPerPorsiRaw = totalHpp / yieldVal;
  const hppPerPorsi = Math.round(hppPerPorsiRaw);
  const zeroPriceCount = [...ingredients, ...extraAfterGasRows].filter(
    (r) => r.row.qty > 0 && r.effectivePrice <= 0
  ).length;

  return {
    recipe,
    ingredients,
    extraAfterGasRows,
    subtotalIngredients,
    gasCost,
    totalAfterGas,
    extraTotal,
    totalHpp,
    hppPerPorsiRaw,
    hppPerPorsi,
    zeroPriceCount,
  };
}

export function buildSayuranExternalSubRecipeMap(
  hppLaukData: HppLaukData | undefined,
  hppSambalData: HppSambalData | undefined,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncLivePrices: boolean,
  daftarHargaItems: PriceListItem[] = []
): Map<string, number> {
  const map = new Map<string, number>();
  if (!syncLivePrices) return map;

  const latestPrices = buildLatestIngredientPriceMap(
    monthKey,
    sheets,
    monthlyStockStore,
    daftarHargaItems
  );

  if (hppSambalData) {
    for (const r of hppSambalData.recipes) {
      if (r.id === 'hs_merah_padang') {
        const res = computeSingleRecipe(r, latestPrices, true);
        if (res.hppPerPorsi > 0) {
          map.set(r.id, res.hppPerPorsi);
        }
      }
    }
  }

  if (hppLaukData) {
    for (const r of hppLaukData.recipes) {
      if (r.id === 'hl_oles_ayam_goreng' || r.id === 'hl_rendaman_ikan') {
        const baseCost = r.ingredients.reduce((sum, row) => {
          const resolved = resolveIngredientRow(row, latestPrices, true);
          return sum + resolved.lineTotal;
        }, 0);
        const totalWithGas = baseCost * (1 + (r.gasPct || 0) / 100);
        if (r.id === 'hl_oles_ayam_goreng' && r.secondaryYield) {
          const perSdm = Math.round(
            totalWithGas / Math.max(1, r.secondaryYield.divisor)
          );
          if (perSdm > 0) map.set(r.id, perSdm);
        } else {
          const yieldP = r.yieldPortions > 0 ? r.yieldPortions : 1;
          const postExtras = (r.postPortionExtras ?? []).reduce((sum, row) => {
            const resolved = resolveIngredientRow(row, latestPrices, true);
            return sum + resolved.lineTotal;
          }, 0);
          const perPorsi = Math.round(totalWithGas / yieldP + postExtras);
          if (perPorsi > 0) map.set(r.id, perPorsi);
        }
      }
    }
  }

  return map;
}

export function computeHppRecipes(
  recipes: HppRecipe[],
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncShoppingPrices: boolean,
  daftarHargaItems: PriceListItem[] = [],
  externalRecipePrices?: Map<string, number>
): {
  computed: ComputedHppRecipe[];
  bumbuPepesPerPorsi: number;
} {
  const latestPrices = buildLatestIngredientPriceMap(
    monthKey,
    sheets,
    monthlyStockStore,
    daftarHargaItems
  );

  // Pass 1: Seed external sub-recipe prices + compute internal base recipes (e.g. BUMBU PEPES)
  const recipeHppById = new Map<string, number>(
    externalRecipePrices ? externalRecipePrices.entries() : []
  );
  for (const recipe of recipes) {
    const hasRecipeLink =
      recipe.ingredients.some((i) => Boolean(i.linkedRecipeId)) ||
      (recipe.extraAfterGasRows ?? []).some((i) => Boolean(i.linkedRecipeId));
    if (!hasRecipeLink) {
      const res = computeSingleRecipe(
        recipe,
        latestPrices,
        syncShoppingPrices
      );
      recipeHppById.set(recipe.id, res.hppPerPorsiRaw);
    }
  }

  // Pass 2: Compute all recipes with resolved sub-recipe HPP
  const computed = recipes.map((recipe) =>
    computeSingleRecipe(
      recipe,
      latestPrices,
      syncShoppingPrices,
      recipeHppById
    )
  );

  const bumbuPepes = computed.find((c) => c.recipe.id === 'hpp_bumbu_pepes');
  return {
    computed,
    bumbuPepesPerPorsi: bumbuPepes ? bumbuPepes.hppPerPorsi : 0,
  };
}

export function exportHppSayuranToExcel(
  recipes: HppRecipe[],
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncShoppingPrices = true,
  daftarHargaItems: PriceListItem[] = [],
  hppLaukData?: HppLaukData,
  hppSambalData?: HppSambalData
): void {
  const externalRecipePrices = buildSayuranExternalSubRecipeMap(
    hppLaukData,
    hppSambalData,
    monthKey,
    sheets,
    monthlyStockStore,
    syncShoppingPrices,
    daftarHargaItems
  );
  const { computed } = computeHppRecipes(
    recipes,
    monthKey,
    sheets,
    monthlyStockStore,
    syncShoppingPrices,
    daftarHargaItems,
    externalRecipePrices
  );

  const rows: ExcelCell[][] = [
    ['HPP SAYURAN PENYETAN 234'],
    ['Bulan Referensi', monthKey],
    [],
  ];

  for (const item of computed) {
    rows.push([item.recipe.name, GROUP_LABELS[item.recipe.group]]);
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

    if (item.extraAfterGasRows.length > 0) {
      rows.push([
        null,
        'TOTAL HPP (SEBELUM TAMBAHAN)',
        null,
        null,
        null,
        Math.round(item.totalAfterGas),
        null,
      ]);
      item.extraAfterGasRows.forEach((ext, idx) => {
        rows.push([
          idx + 2,
          ext.row.name,
          ext.row.unit,
          ext.row.qty,
          Math.round(ext.effectivePrice),
          Math.round(ext.lineTotal),
          ext.sourceKind,
        ]);
      });
    }

    rows.push([
      null,
      item.recipe.yieldPortions > 1
        ? `TOTAL HPP (${item.recipe.yieldPortions} porsi)`
        : item.recipe.resultLabel,
      null,
      null,
      null,
      Math.round(item.totalHpp),
      null,
    ]);

    if (item.recipe.yieldPortions > 1) {
      rows.push([
        null,
        item.recipe.resultLabel,
        null,
        null,
        null,
        item.hppPerPorsi,
        null,
      ]);
    }
    rows.push([]);
  }

  exportRowsToExcel(`hpp-sayuran-penyetan-234-${monthKey}.xlsx`, [
    { name: 'HPP Sayuran', rows },
  ]);
}

export const RecipeDecimalInput: React.FC<{
  value: number;
  onCommit: (next: number) => void;
  ariaLabel: string;
}> = ({ value, onCommit, ariaLabel }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue =
    draft !== null ? draft : value === 0 ? '0' : formatRecipeQty(value);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={displayValue}
      onFocus={(e) => {
        setDraft(value === 0 ? '' : String(value).replace('.', ','));
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null) {
          onCommit(parseDecimalInput(draft));
          setDraft(null);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(null);
        }
      }}
      className="w-[74px] text-right font-mono tabular-nums text-xs px-1.5 py-1 bg-white border border-slate-300 rounded focus:border-teal-600 focus:outline-none"
    />
  );
};

export const RecipeRupiahInput: React.FC<{
  value: number;
  isManual: boolean;
  isFromRecipe?: boolean;
  isFromBelanja?: boolean;
  onCommit: (next: number) => void;
  ariaLabel: string;
}> = ({
  value,
  isManual,
  isFromRecipe,
  isFromBelanja,
  onCommit,
  ariaLabel,
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const rounded = Math.round(value);
  const displayValue =
    draft !== null ? draft : rounded > 0 ? formatRupiah(rounded, false) : '0';

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      value={displayValue}
      onFocus={(e) => {
        setDraft(rounded > 0 ? String(rounded) : '');
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null) {
          onCommit(parseRupiahInput(draft));
          setDraft(null);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(null);
        }
      }}
      className={`w-[86px] text-right font-mono tabular-nums text-xs px-1.5 py-1 border rounded focus:border-teal-600 focus:outline-none ${
        isManual
          ? 'bg-amber-50/80 border-amber-300 text-amber-900 font-semibold'
          : isFromRecipe
            ? 'bg-teal-50/80 border-teal-300 text-teal-900 font-semibold'
            : isFromBelanja
              ? 'bg-sky-50/80 border-sky-300 text-sky-900 font-medium'
              : rounded <= 0
                ? 'bg-rose-50/80 border-rose-300 text-rose-700'
                : 'bg-white border-slate-300 text-slate-900'
      }`}
    />
  );
};

export const HppSayuran: React.FC<HppSayuranProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  daftarHargaItems,
  hppLaukData,
  hppSambalData,
  recipes,
  onUpdateRecipes,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [syncShoppingPrices, setSyncShoppingPrices] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteRecipeId, setConfirmDeleteRecipeId] = useState<
    string | null
  >(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [showAddRecipe, setShowAddRecipe] = useState(false);
  const [newRecipeName, setNewRecipeName] = useState('');
  const [newRecipeGroup, setNewRecipeGroup] =
    useState<HppRecipeGroup>('sayur_tumis');
  const [newRecipeYield, setNewRecipeYield] = useState('1');

  const externalRecipePrices = useMemo(
    () =>
      buildSayuranExternalSubRecipeMap(
        hppLaukData,
        hppSambalData,
        monthKey,
        sheets,
        monthlyStockStore,
        syncShoppingPrices,
        daftarHargaItems
      ),
    [
      hppLaukData,
      hppSambalData,
      monthKey,
      sheets,
      monthlyStockStore,
      syncShoppingPrices,
      daftarHargaItems,
    ]
  );

  const { computed, bumbuPepesPerPorsi } = useMemo(
    () =>
      computeHppRecipes(
        recipes,
        monthKey,
        sheets,
        monthlyStockStore,
        syncShoppingPrices,
        daftarHargaItems,
        externalRecipePrices
      ),
    [
      recipes,
      monthKey,
      sheets,
      monthlyStockStore,
      syncShoppingPrices,
      daftarHargaItems,
      externalRecipePrices,
    ]
  );

  const stats = useMemo(() => {
    const count = computed.length;
    const avgHppPerPorsi =
      count > 0
        ? Math.round(
            computed.reduce((s, c) => s + c.hppPerPorsi, 0) / count
          )
        : 0;
    const recipesWithZeroPrice = computed.filter(
      (c) => c.zeroPriceCount > 0
    ).length;
    return {
      count,
      avgHppPerPorsi,
      bumbuPepesPerPorsi,
      recipesWithZeroPrice,
    };
  }, [computed, bumbuPepesPerPorsi]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return computed.filter((item) => {
      if (groupFilter !== 'all' && item.recipe.group !== groupFilter) {
        return false;
      }
      if (!q) return true;
      if (item.recipe.name.toLowerCase().includes(q)) return true;
      return item.ingredients.some((i) =>
        i.row.name.toLowerCase().includes(q)
      );
    });
  }, [computed, groupFilter, searchQuery]);

  const handleUpdateIngredient = (
    recipeId: string,
    isExtra: boolean,
    rowId: string,
    patch: Partial<HppIngredientRow>
  ) => {
    onUpdateRecipes((prev) =>
      prev.map((recipe) => {
        if (recipe.id !== recipeId) return recipe;
        if (isExtra) {
          return {
            ...recipe,
            extraAfterGasRows: (recipe.extraAfterGasRows ?? []).map((r) =>
              r.id === rowId ? { ...r, ...patch } : r
            ),
          };
        }
        return {
          ...recipe,
          ingredients: recipe.ingredients.map((r) =>
            r.id === rowId ? { ...r, ...patch } : r
          ),
        };
      })
    );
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
    onUpdateRecipes((prev) =>
      prev.map((recipe) =>
        recipe.id === recipeId
          ? { ...recipe, ingredients: [...recipe.ingredients, newRow] }
          : recipe
      )
    );
  };

  const handleRemoveIngredientRow = (
    recipeId: string,
    isExtra: boolean,
    rowId: string
  ) => {
    onUpdateRecipes((prev) =>
      prev.map((recipe) => {
        if (recipe.id !== recipeId) return recipe;
        if (isExtra) {
          return {
            ...recipe,
            extraAfterGasRows: (recipe.extraAfterGasRows ?? []).filter(
              (r) => r.id !== rowId
            ),
          };
        }
        return {
          ...recipe,
          ingredients: recipe.ingredients.filter((r) => r.id !== rowId),
        };
      })
    );
  };

  const handleUpdateRecipeMeta = (
    recipeId: string,
    patch: Partial<Pick<HppRecipe, 'name' | 'gasPct' | 'yieldPortions'>>
  ) => {
    onUpdateRecipes((prev) =>
      prev.map((r) => (r.id === recipeId ? { ...r, ...patch } : r))
    );
  };

  const handleCreateRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRecipeName.trim().toUpperCase();
    if (!trimmed) return;
    const yieldVal = Math.max(1, parseDecimalInput(newRecipeYield) || 1);
    const created: HppRecipe = {
      id: `hpp_custom_${Date.now()}`,
      name: trimmed,
      group: newRecipeGroup,
      gasPct: 20,
      yieldPortions: yieldVal,
      resultLabel: yieldVal > 1 ? 'HPP 1 PORSI' : 'TOTAL HPP',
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
    onUpdateRecipes((prev) => [created, ...prev]);
    setNewRecipeName('');
    setNewRecipeYield('1');
    setShowAddRecipe(false);
  };

  const handleDeleteRecipe = (recipeId: string) => {
    if (confirmDeleteRecipeId === recipeId) {
      onUpdateRecipes((prev) => prev.filter((r) => r.id !== recipeId));
      setConfirmDeleteRecipeId(null);
    } else {
      setConfirmDeleteRecipeId(recipeId);
      setTimeout(() => setConfirmDeleteRecipeId(null), 3500);
    }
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
    onUpdateRecipes((prev) =>
      prev.map((recipe) => ({
        ...recipe,
        ingredients: recipe.ingredients.map((row) => {
          if (row.linkedRecipeId) return row;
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
      }))
    );

    setSyncNotice(
      updatedCount > 0
        ? `${updatedCount} harga bahan diperbarui dari Daftar Harga.`
        : 'Semua harga bahan sudah sesuai Daftar Harga.'
    );
    setTimeout(() => setSyncNotice(null), 4000);
  };

  const handleResetAll = () => {
    if (confirmReset) {
      onUpdateRecipes(() => createInitialHppSayuranRecipes());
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
              HPP Sayuran Penyetan 234
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Perhitungan harga pokok produksi per menu &amp; porsi ·{' '}
              <strong className="text-slate-800 font-semibold">
                {formatMonthLabel(monthKey)}
              </strong>
              {' · '}Bumbu Pepes otomatis terhubung ke menu Pepes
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
                exportHppSayuranToExcel(
                  recipes,
                  monthKey,
                  sheets,
                  monthlyStockStore,
                  syncShoppingPrices,
                  daftarHargaItems,
                  hppLaukData,
                  hppSambalData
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
                Nama Menu Resep
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: TUMIS GENJER"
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
                <option value="sayur_tumis">Sayur &amp; Tumis</option>
                <option value="pepes_bumbu">Pepes &amp; Bumbu</option>
                <option value="balado_capcay">Balado &amp; Capcay</option>
                <option value="goreng_bakar">Goreng &amp; Bakar</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Hasil Porsi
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
            Total Menu HPP
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.count}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Resep sayur, pepes &amp; gorengan
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Rata-rata HPP / Porsi
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
            {formatRupiah(stats.avgHppPerPorsi)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Sudah termasuk Gas + Ops
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            HPP Bumbu Pepes / Porsi
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {formatRupiah(stats.bumbuPepesPerPorsi)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Otomatis dipakai 4 menu Pepes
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
            placeholder="Cari menu atau nama bahan (mis. Brokoli, Pepes, Terong)..."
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
          {GROUP_OPTIONS.map((opt) => {
            const active = groupFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGroupFilter(opt.id)}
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

      {/* Recipe Cards 2-Column Grid */}
      {filteredRecipes.length === 0 ? (
        <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Tidak ada resep HPP yang cocok dengan filter saat ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setGroupFilter('all');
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
                {/* Dark Slate Card Header */}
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
                      {GROUP_LABELS[recipe.group]} · {comp.ingredients.length}{' '}
                      bahan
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
                      <span>Porsi</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Jumlah porsi ${recipe.name}`}
                        value={String(recipe.yieldPortions)}
                        onChange={(e) =>
                          handleUpdateRecipeMeta(recipe.id, {
                            yieldPortions: Math.max(
                              1,
                              parseDecimalInput(e.target.value) || 1
                            ),
                          })
                        }
                        className="w-10 text-right font-mono text-xs text-white bg-slate-700/80 border border-slate-600 rounded px-1 py-0.5 focus:border-teal-400 outline-none"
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
                                    false,
                                    item.row.id,
                                    { name: e.target.value }
                                  )
                                }
                                className="w-full min-w-[110px] text-xs font-medium text-slate-800 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded px-1 py-0.5 outline-none"
                              />
                              {item.sourceKind === 'recipe' && (
                                <span className="block px-1 text-[10px] font-medium text-teal-700">
                                  {item.row.linkedRecipeId === 'hl_oles_ayam_goreng'
                                    ? 'Otomatis dari HPP Lauk (Celupan)'
                                    : item.row.linkedRecipeId === 'hl_rendaman_ikan'
                                      ? 'Otomatis dari HPP Lauk (Rendaman Ikan)'
                                      : item.row.linkedRecipeId === 'hs_merah_padang'
                                        ? 'Otomatis dari HPP Sambal Padang'
                                        : 'Otomatis dari HPP Bumbu Pepes'}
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
                                  handleUpdateIngredient(
                                    recipe.id,
                                    false,
                                    item.row.id,
                                    { unit: e.target.value }
                                  )
                                }
                                className="w-14 text-center text-[11px] text-slate-600 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded px-1 py-0.5 outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <RecipeDecimalInput
                                value={item.row.qty}
                                ariaLabel={`Qty ${item.row.name} pada ${recipe.name}`}
                                onCommit={(nextQty) =>
                                  handleUpdateIngredient(
                                    recipe.id,
                                    false,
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
                                isFromRecipe={item.sourceKind === 'recipe'}
                                isFromBelanja={
                                  item.sourceKind === 'belanja' ||
                                  item.sourceKind === 'daftar_harga' ||
                                  item.sourceKind === 'monitoring'
                                }
                                ariaLabel={`Harga ${item.row.name} pada ${recipe.name}`}
                                onCommit={(nextPrice) =>
                                  handleUpdateIngredient(
                                    recipe.id,
                                    false,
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
                                      false,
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
                                      false,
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

                    {/* Summary & Gas Rows */}
                    <tfoot className="text-xs border-t border-slate-200">
                      <tr className="bg-slate-50 font-semibold text-slate-700">
                        <td colSpan={5} className="py-1.5 px-3 text-right">
                          JUMLAH BAHAN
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

                      {comp.extraAfterGasRows.length > 0 && (
                        <>
                          <tr className="bg-slate-100/80 font-semibold text-slate-800 border-t border-slate-200">
                            <td colSpan={5} className="py-1.5 px-3 text-right">
                              TOTAL HPP SEBELUM TAMBAHAN
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                              {formatRupiah(comp.totalAfterGas, false)}
                            </td>
                            <td></td>
                          </tr>
                          {comp.extraAfterGasRows.map((ext, eIdx) => {
                            const isExtManual = ext.sourceKind === 'manual';
                            return (
                              <tr
                                key={ext.row.id}
                                className="bg-amber-50/40 border-t border-slate-200"
                              >
                                <td className="py-1.5 px-2.5 text-center font-mono text-[11px] text-slate-500">
                                  {eIdx + 2}
                                </td>
                                <td className="py-1.5 px-2.5 font-semibold text-slate-800">
                                  {ext.row.name}
                                  {ext.sourceKind === 'recipe' && (
                                    <span className="block text-[10px] font-medium text-teal-700">
                                      Otomatis dari HPP Lauk (Celupan)
                                    </span>
                                  )}
                                  {ext.sourceKind === 'belanja' && (
                                    <span className="block text-[10px] font-medium text-sky-700">
                                      Dari Belanja Harian
                                      {ext.sourceDateLabel
                                        ? ` (${ext.sourceDateLabel})`
                                        : ''}
                                    </span>
                                  )}
                                  {ext.sourceKind === 'daftar_harga' && (
                                    <span className="block text-[10px] font-medium text-sky-700">
                                      Dari Daftar Harga Bahan Baku
                                    </span>
                                  )}
                                  {ext.sourceKind === 'monitoring' && (
                                    <span className="block text-[10px] font-medium text-sky-700">
                                      Dari Monitoring Bulanan
                                    </span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 text-center text-[11px] text-slate-600">
                                  {ext.row.unit}
                                </td>
                                <td className="py-1.5 px-2 text-right">
                                  <RecipeDecimalInput
                                    value={ext.row.qty}
                                    ariaLabel={`Qty ${ext.row.name} pada ${recipe.name}`}
                                    onCommit={(nextQty) =>
                                      handleUpdateIngredient(
                                        recipe.id,
                                        true,
                                        ext.row.id,
                                        { qty: nextQty }
                                      )
                                    }
                                  />
                                </td>
                                <td className="py-1.5 px-2 text-right">
                                  <RecipeRupiahInput
                                    value={ext.effectivePrice}
                                    isManual={isExtManual}
                                    isFromRecipe={ext.sourceKind === 'recipe'}
                                    isFromBelanja={
                                      ext.sourceKind === 'belanja' ||
                                      ext.sourceKind === 'daftar_harga' ||
                                      ext.sourceKind === 'monitoring'
                                    }
                                    ariaLabel={`Harga ${ext.row.name} pada ${recipe.name}`}
                                    onCommit={(nextPrice) =>
                                      handleUpdateIngredient(
                                        recipe.id,
                                        true,
                                        ext.row.id,
                                        { priceOverride: nextPrice }
                                      )
                                    }
                                  />
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatRupiah(ext.lineTotal, false)}
                                </td>
                                <td className="py-1.5 px-1.5 text-center">
                                  {isExtManual && (
                                    <button
                                      type="button"
                                      title="Kembalikan harga standar"
                                      onClick={() =>
                                        handleUpdateIngredient(
                                          recipe.id,
                                          true,
                                          ext.row.id,
                                          { priceOverride: null }
                                        )
                                      }
                                      className="p-1 text-amber-600 hover:text-amber-800 rounded"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </>
                      )}

                      {recipe.yieldPortions > 1 && (
                        <tr className="bg-slate-100 font-semibold text-slate-800 border-t border-slate-200">
                          <td colSpan={5} className="py-1.5 px-3 text-right">
                            TOTAL HPP ({formatRecipeQty(recipe.yieldPortions)}{' '}
                            porsi)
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

                {/* Card Footer Add Ingredient */}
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
                    Yield: {formatRecipeQty(recipe.yieldPortions)} porsi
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
