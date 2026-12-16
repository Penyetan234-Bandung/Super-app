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
import { createInitialHppLaukData } from '../data/hppLaukCatalog';
import {
  DailyShoppingSheet,
  HppIngredientRow,
  HppLaukBatchGroup,
  HppLaukData,
  HppLaukGroup,
  HppLaukRecipe,
  HppSambalData,
  MonthlyStockStore,
  PriceListItem,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import {
  formatRupiah,
  parseDecimalInput,
} from '../utils/format';
import {
  LatestIngredientPriceMap,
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

interface HppLaukProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  daftarHargaItems: PriceListItem[];
  hppSambalData: HppSambalData;
  data: HppLaukData;
  onUpdateData: (updater: (prev: HppLaukData) => HppLaukData) => void;
}

type GroupFilter = 'all' | HppLaukGroup;
type LaukViewMode = 'cards' | 'summary';

const GROUP_LABELS: Record<HppLaukGroup, string> = {
  ayam_rebusan: 'Ayam Rebusan (I–III)',
  ayam_bebek: 'Ayam Spesial & Bebek',
  ikan_seafood: 'Ikan & Seafood',
  jeroan_daging: 'Jeroan & Daging',
  tahu_tempe_telur: 'Tahu, Tempe & Telur',
  bumbu_lauk: 'Bumbu & Celupan',
};

const GROUP_OPTIONS: Array<{ id: GroupFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'ayam_rebusan', label: 'Ayam Rebusan' },
  { id: 'ayam_bebek', label: 'Ayam & Bebek' },
  { id: 'ikan_seafood', label: 'Ikan & Seafood' },
  { id: 'jeroan_daging', label: 'Jeroan & Daging' },
  { id: 'tahu_tempe_telur', label: 'Tahu, Tempe & Telur' },
  { id: 'bumbu_lauk', label: 'Bumbu & Celupan' },
];

export interface ComputedLaukIngredientRow {
  row: HppIngredientRow;
  effectivePrice: number;
  lineTotal: number;
  sourceKind: 'manual' | 'recipe' | LatestPriceSource | 'standar';
  sourceDateLabel?: string;
}

export interface ComputedHppLaukRecipe {
  recipe: HppLaukRecipe;
  ingredients: ComputedLaukIngredientRow[];
  postPortionExtras: ComputedLaukIngredientRow[];
  subtotalIngredients: number;
  gasCost: number;
  totalAfterGas: number;
  basePerPorsiRaw: number;
  basePerPorsi: number;
  postExtrasTotal: number;
  finalPerPorsiRaw: number;
  finalPerPorsi: number;
  altOutcomes: Array<{
    id: string;
    label: string;
    extraPrice: number;
    totalPerPorsi: number;
  }>;
  secondaryYieldHpp: number | null;
  foodCostPct: number | null;
  zeroPriceCount: number;
}

export interface AyamBatchAverageSummary {
  id: HppLaukBatchGroup;
  title: string;
  olesLabel: string;
  olesKey: 'olesBakarPerPorsi' | 'olesGorengPerPorsi';
  olesCost: number;
  batches: Array<{ label: string; hppPerPtg: number }>;
  avgRaw: number;
  avgRounded: number;
  finalHpp: number;
}

function resolveLaukIngredientRow(
  row: HppIngredientRow,
  latestPrices: LatestIngredientPriceMap,
  syncShoppingPrices: boolean,
  recipePriceMap: Map<string, number>
): ComputedLaukIngredientRow {
  const isManual =
    row.priceOverride !== null && row.priceOverride !== undefined;

  let effectivePrice = row.defaultPrice;
  let sourceKind: ComputedLaukIngredientRow['sourceKind'] = 'standar';
  let sourceDateLabel: string | undefined;

  if (isManual) {
    effectivePrice = row.priceOverride!;
    sourceKind = 'manual';
  } else if (row.linkedRecipeId && recipePriceMap.has(row.linkedRecipeId)) {
    effectivePrice = recipePriceMap.get(row.linkedRecipeId)!;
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

  return {
    row,
    effectivePrice,
    lineTotal: (row.qty || 0) * effectivePrice,
    sourceKind,
    sourceDateLabel,
  };
}

function computeSingleLaukRecipe(
  recipe: HppLaukRecipe,
  latestPrices: LatestIngredientPriceMap,
  syncShoppingPrices: boolean,
  recipePriceMap: Map<string, number>
): ComputedHppLaukRecipe {
  const ingredients = recipe.ingredients.map((r) =>
    resolveLaukIngredientRow(r, latestPrices, syncShoppingPrices, recipePriceMap)
  );
  const postPortionExtras = (recipe.postPortionExtras ?? []).map((r) =>
    resolveLaukIngredientRow(r, latestPrices, syncShoppingPrices, recipePriceMap)
  );

  const subtotalIngredients = ingredients.reduce(
    (sum, item) => sum + item.lineTotal,
    0
  );
  const gasCost = subtotalIngredients * ((recipe.gasPct || 0) / 100);
  const totalAfterGas = subtotalIngredients + gasCost;
  const yieldVal = recipe.yieldPortions > 0 ? recipe.yieldPortions : 1;
  const basePerPorsiRaw = totalAfterGas / yieldVal;
  const basePerPorsi = Math.round(basePerPorsiRaw);

  const postExtrasTotal = postPortionExtras.reduce(
    (sum, item) => sum + item.lineTotal,
    0
  );
  const finalPerPorsiRaw = basePerPorsiRaw + postExtrasTotal;
  const finalPerPorsi = Math.round(finalPerPorsiRaw);

  const altOutcomes = (recipe.altPostPortionExtras ?? []).map((opt) => {
    const hasManual =
      opt.priceOverride !== null && opt.priceOverride !== undefined;
    const linkedPrice =
      !hasManual && opt.linkedRecipeId && recipePriceMap.has(opt.linkedRecipeId)
        ? recipePriceMap.get(opt.linkedRecipeId)!
        : null;
    const extraPrice = hasManual
      ? opt.priceOverride!
      : linkedPrice !== null
        ? linkedPrice
        : opt.defaultPrice;
    return {
      id: opt.id,
      label: opt.label,
      extraPrice,
      totalPerPorsi: Math.round(basePerPorsiRaw + extraPrice),
    };
  });

  const secondaryYieldHpp = recipe.secondaryYield
    ? Math.round(totalAfterGas / Math.max(1, recipe.secondaryYield.divisor))
    : null;

  const foodCostPct =
    recipe.sellingPrice && recipe.sellingPrice > 0
      ? (finalPerPorsi / recipe.sellingPrice) * 100
      : null;

  const zeroPriceCount = [...ingredients, ...postPortionExtras].filter(
    (r) => r.row.qty > 0 && r.effectivePrice <= 0
  ).length;

  return {
    recipe,
    ingredients,
    postPortionExtras,
    subtotalIngredients,
    gasCost,
    totalAfterGas,
    basePerPorsiRaw,
    basePerPorsi,
    postExtrasTotal,
    finalPerPorsiRaw,
    finalPerPorsi,
    altOutcomes,
    secondaryYieldHpp,
    foodCostPct,
    zeroPriceCount,
  };
}

export function computeHppLauk(
  data: HppLaukData,
  hppSambalData: HppSambalData,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncShoppingPrices: boolean,
  daftarHargaItems: PriceListItem[] = []
): {
  computed: ComputedHppLaukRecipe[];
  batchSummaries: AyamBatchAverageSummary[];
  celupanPerSdm: number;
  rendamanIkanPerPorsi: number;
} {
  const latestPrices = buildLatestIngredientPriceMap(
    monthKey,
    sheets,
    monthlyStockStore,
    daftarHargaItems
  );

  // Seed map with HPP Sambal recipes (e.g. hs_biang_rendaman_tempe)
  const { computed: computedSambal } = computeHppRecipes(
    hppSambalData.recipes,
    monthKey,
    sheets,
    monthlyStockStore,
    syncShoppingPrices,
    daftarHargaItems
  );
  const recipePriceMap = new Map<string, number>();
  for (const c of computedSambal) {
    recipePriceMap.set(c.recipe.id, c.hppPerPorsi);
  }

  // Pass 1: Compute base sub-recipes without linkedRecipeId dependencies
  for (const recipe of data.recipes) {
    const hasLink =
      recipe.ingredients.some((i) => Boolean(i.linkedRecipeId)) ||
      (recipe.postPortionExtras ?? []).some((i) => Boolean(i.linkedRecipeId));
    if (!hasLink) {
      const res = computeSingleLaukRecipe(
        recipe,
        latestPrices,
        syncShoppingPrices,
        recipePriceMap
      );
      if (recipe.id === 'hl_oles_ayam_goreng' && res.secondaryYieldHpp !== null) {
        recipePriceMap.set(recipe.id, res.secondaryYieldHpp);
      } else {
        recipePriceMap.set(recipe.id, res.finalPerPorsiRaw);
      }
    }
  }

  // Pass 2: Compute all lauk recipes with resolved sub-recipes
  const computed = data.recipes.map((recipe) =>
    computeSingleLaukRecipe(
      recipe,
      latestPrices,
      syncShoppingPrices,
      recipePriceMap
    )
  );

  const byGroup = (groupKey: HppLaukBatchGroup) =>
    computed.filter((c) => c.recipe.batchAverageGroup === groupKey);

  const buildBatchSummary = (
    id: HppLaukBatchGroup,
    title: string,
    olesLabel: string,
    olesKey: 'olesBakarPerPorsi' | 'olesGorengPerPorsi',
    olesCost: number
  ): AyamBatchAverageSummary => {
    const list = byGroup(id);
    const avgRaw =
      list.length > 0
        ? list.reduce((s, c) => s + c.basePerPorsiRaw, 0) / list.length
        : 0;
    const avgRounded = Math.round(avgRaw);
    return {
      id,
      title,
      olesLabel,
      olesKey,
      olesCost,
      batches: list.map((c, idx) => ({
        label: `Batch ${['I', 'II', 'III'][idx] ?? idx + 1}`,
        hppPerPtg: c.basePerPorsi,
      })),
      avgRaw,
      avgRounded,
      finalHpp: Math.round(avgRaw + olesCost),
    };
  };

  const batchSummaries: AyamBatchAverageSummary[] = [
    buildBatchSummary(
      'pejantan_bakar',
      'Ayam Bakar Pejantan',
      'OLES BAKAR',
      'olesBakarPerPorsi',
      data.olesBakarPerPorsi
    ),
    buildBatchSummary(
      'pejantan_goreng',
      'Ayam Goreng Pejantan',
      'OLES GORENG',
      'olesGorengPerPorsi',
      data.olesGorengPerPorsi
    ),
    buildBatchSummary(
      'boiler_bakar',
      'Ayam Bakar Boiler',
      'OLES BAKAR',
      'olesBakarPerPorsi',
      data.olesBakarPerPorsi
    ),
    buildBatchSummary(
      'boiler_goreng',
      'Ayam Goreng Boiler',
      'OLES GORENG',
      'olesGorengPerPorsi',
      data.olesGorengPerPorsi
    ),
  ];

  const olesCard = computed.find((c) => c.recipe.id === 'hl_oles_ayam_goreng');
  const rendamanCard = computed.find((c) => c.recipe.id === 'hl_rendaman_ikan');

  return {
    computed,
    batchSummaries,
    celupanPerSdm: olesCard?.secondaryYieldHpp ?? 329,
    rendamanIkanPerPorsi: rendamanCard?.finalPerPorsi ?? 824,
  };
}

export function exportHppLaukToExcel(
  data: HppLaukData,
  hppSambalData: HppSambalData,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  syncShoppingPrices = true,
  daftarHargaItems: PriceListItem[] = []
): void {
  const { computed, batchSummaries } = computeHppLauk(
    data,
    hppSambalData,
    monthKey,
    sheets,
    monthlyStockStore,
    syncShoppingPrices,
    daftarHargaItems
  );

  const summaryRows: ExcelCell[][] = [
    ['RINGKASAN RATA-RATA AYAM REBUSAN — PENYETAN 234'],
    ['Bulan Referensi', monthKey],
    [],
    ['Menu Ayam', 'Rata-Rata Rebusan', 'Oles', 'HPP Final / Ptg'],
    ...batchSummaries.map((b) => [
      b.title,
      b.avgRounded,
      b.olesCost,
      b.finalHpp,
    ]),
  ];

  const rows: ExcelCell[][] = [
    ['HPP LAUK PENYETAN 234'],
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
      'JUMLAH BAHAN',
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
      `TOTAL HPP (${formatRecipeQty(item.recipe.yieldPortions)} porsi)`,
      null,
      null,
      null,
      Math.round(item.totalAfterGas),
      null,
    ]);

    if (item.postPortionExtras.length > 0) {
      rows.push([
        null,
        'HPP PER PORSI (SEBELUM TAMBAHAN)',
        null,
        null,
        null,
        item.basePerPorsi,
        null,
      ]);
      item.postPortionExtras.forEach((ext) => {
        rows.push([
          '+',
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
      item.recipe.resultLabel,
      null,
      null,
      null,
      item.finalPerPorsi,
      null,
    ]);

    if (item.secondaryYieldHpp !== null && item.recipe.secondaryYield) {
      rows.push([
        null,
        item.recipe.secondaryYield.label,
        null,
        null,
        null,
        item.secondaryYieldHpp,
        null,
      ]);
    }

    if (item.recipe.sellingPrice && item.foodCostPct !== null) {
      rows.push([null, 'HARGA JUAL', null, null, null, item.recipe.sellingPrice, null]);
      rows.push([
        null,
        'FOOD COST (%)',
        null,
        null,
        null,
        `${item.foodCostPct.toFixed(2).replace('.', ',')}%`,
        null,
      ]);
    }

    rows.push([]);
  }

  exportRowsToExcel(`hpp-lauk-penyetan-234-${monthKey}.xlsx`, [
    { name: 'Ringkasan Ayam', rows: summaryRows },
    { name: 'Detail HPP Lauk', rows },
  ]);
}

export const HppLauk: React.FC<HppLaukProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  daftarHargaItems,
  hppSambalData,
  data,
  onUpdateData,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [viewMode, setViewMode] = useState<LaukViewMode>('cards');
  const [syncShoppingPrices, setSyncShoppingPrices] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [showAddRecipe, setShowAddRecipe] = useState(false);
  const [newRecipeName, setNewRecipeName] = useState('');
  const [newRecipeGroup, setNewRecipeGroup] =
    useState<HppLaukGroup>('ayam_bebek');
  const [newRecipeYield, setNewRecipeYield] = useState('10');
  const [newRecipeGas, setNewRecipeGas] = useState('20');

  const { computed, batchSummaries, celupanPerSdm, rendamanIkanPerPorsi } =
    useMemo(
      () =>
        computeHppLauk(
          data,
          hppSambalData,
          monthKey,
          sheets,
          monthlyStockStore,
          syncShoppingPrices,
          daftarHargaItems
        ),
      [
        data,
        hppSambalData,
        monthKey,
        sheets,
        monthlyStockStore,
        syncShoppingPrices,
        daftarHargaItems,
      ]
    );

  const stats = useMemo(() => {
    const totalCount = computed.length;
    const zeroCount = computed.filter((c) => c.zeroPriceCount > 0).length;
    const pejantanBakar =
      batchSummaries.find((b) => b.id === 'pejantan_bakar')?.finalHpp ?? 0;
    const boilerGoreng =
      batchSummaries.find((b) => b.id === 'boiler_goreng')?.finalHpp ?? 0;
    return {
      totalCount,
      zeroCount,
      pejantanBakar,
      boilerGoreng,
    };
  }, [computed, batchSummaries]);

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
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((recipe) => {
        if (recipe.id !== recipeId) return recipe;
        if (isExtra) {
          return {
            ...recipe,
            postPortionExtras: (recipe.postPortionExtras ?? []).map((r) =>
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
      }),
    }));
  };

  const handleAddIngredientRow = (recipeId: string) => {
    const newRow: HppIngredientRow = {
      id: `hl_ing_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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

  const handleRemoveIngredientRow = (
    recipeId: string,
    isExtra: boolean,
    rowId: string
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((recipe) => {
        if (recipe.id !== recipeId) return recipe;
        if (isExtra) {
          return {
            ...recipe,
            postPortionExtras: (recipe.postPortionExtras ?? []).filter(
              (r) => r.id !== rowId
            ),
          };
        }
        return {
          ...recipe,
          ingredients: recipe.ingredients.filter((r) => r.id !== rowId),
        };
      }),
    }));
  };

  const handleUpdateRecipeMeta = (
    recipeId: string,
    patch: Partial<
      Pick<HppLaukRecipe, 'gasPct' | 'yieldPortions' | 'sellingPrice'>
    >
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
    const gasVal = Math.max(0, parseDecimalInput(newRecipeGas) || 0);
    const id = `hl_custom_${Date.now()}`;
    const created: HppLaukRecipe = {
      id,
      name: trimmed,
      group: newRecipeGroup,
      gasPct: gasVal,
      yieldPortions: yieldVal,
      resultLabel: yieldVal > 1 ? 'HPP PER PORSI' : 'TOTAL HPP 1 PORSI',
      isCustom: true,
      ingredients: [
        {
          id: `${id}_1`,
          name: 'Bahan Lauk Utama',
          unit: 'kg',
          qty: 1,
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
    setNewRecipeYield('10');
    setShowAddRecipe(false);
  };

  const handleDeleteRecipe = (recipeId: string) => {
    if (confirmDeleteId === recipeId) {
      onUpdateData((prev) => ({
        ...prev,
        recipes: prev.recipes.filter((r) => r.id !== recipeId),
      }));
      setConfirmDeleteId(null);
    } else {
      setConfirmDeleteId(recipeId);
      setTimeout(() => setConfirmDeleteId(null), 3500);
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
    onUpdateData((prev) => ({
      ...prev,
      recipes: prev.recipes.map((recipe) => ({
        ...recipe,
        ingredients: recipe.ingredients.map((row) => {
          if (row.linkedRecipeId) return row;
          const match =
            (row.linkedShoppingItemId
              ? priceById.get(row.linkedShoppingItemId)
              : undefined) ?? priceByName.get(row.name.trim().toLowerCase());
          if (match !== undefined && match > 0 && match !== row.defaultPrice) {
            updatedCount += 1;
            return { ...row, defaultPrice: match, priceOverride: null };
          }
          return row;
        }),
      })),
    }));

    setSyncNotice(
      updatedCount > 0
        ? `${updatedCount} harga bahan lauk diperbarui dari Daftar Harga.`
        : 'Semua harga bahan lauk sudah sesuai Daftar Harga.'
    );
    setTimeout(() => setSyncNotice(null), 4000);
  };

  const handleResetAll = () => {
    if (confirmReset) {
      onUpdateData(() => createInitialHppLaukData());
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
              HPP Lauk Penyetan 234
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Kalkulasi HPP ayam rebusan I–III, bebek, ikan, jeroan, daging,
              tahu/tempe/telur, serta bumbu celupan &amp; rendaman ·{' '}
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
              <span>
                {confirmReset ? 'Klik Lagi untuk Reset' : 'Reset Standar'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportHppLaukToExcel(
                  data,
                  hppSambalData,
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
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nama Menu Lauk
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: AYAM PENYET KREMES"
                value={newRecipeName}
                onChange={(e) => setNewRecipeName(e.target.value)}
                className="w-full min-h-[36px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Kelompok Lauk
              </label>
              <select
                value={newRecipeGroup}
                onChange={(e) =>
                  setNewRecipeGroup(e.target.value as HppLaukGroup)
                }
                className="w-full min-h-[36px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              >
                <option value="ayam_bebek">Ayam Spesial &amp; Bebek</option>
                <option value="ikan_seafood">Ikan &amp; Seafood</option>
                <option value="jeroan_daging">Jeroan &amp; Daging</option>
                <option value="tahu_tempe_telur">Tahu, Tempe &amp; Telur</option>
                <option value="bumbu_lauk">Bumbu &amp; Celupan</option>
              </select>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Gas %
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={newRecipeGas}
                onChange={(e) => setNewRecipeGas(e.target.value)}
                className="w-full min-h-[36px] px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 outline-none"
              />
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
            Total Resep Lauk
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Ayam, bebek, ikan, jeroan &amp; bumbu
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Ayam Boiler / Pejantan
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
            {formatRupiah(stats.boilerGoreng)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Boiler Goreng · Pejantan Bakar{' '}
            <strong className="font-mono text-slate-700">
              {formatRupiah(stats.pejantanBakar)}
            </strong>
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Celupan &amp; Rendaman Ikan
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {formatRupiah(celupanPerSdm)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Per sdm · Rendaman Ikan{' '}
            <strong className="font-mono text-slate-700">
              {formatRupiah(rendamanIkanPerPorsi)}
            </strong>
          </div>
        </div>

        <div
          className={`bg-white border border-slate-300/80 border-t-2 ${
            stats.zeroCount > 0 ? 'border-t-rose-600' : 'border-t-emerald-600'
          } shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4`}
        >
          <div className="text-xs font-semibold text-slate-600">
            Resep Ada Harga Rp 0
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              stats.zeroCount > 0 ? 'text-rose-600' : 'text-emerald-700'
            }`}
          >
            {stats.zeroCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Bahan belum terisi harga beli
          </div>
        </div>
      </section>

      {/* 3-Batch Ayam Rebusan Averaging Summary Strip */}
      {(groupFilter === 'all' || groupFilter === 'ayam_rebusan') && (
        <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Ringkasan Rata-Rata Rebusan Ayam (Batch I–III + Oles)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Otomatis menghitung rata-rata 3 rebusan ditambah biaya oles per
                potong
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {batchSummaries.map((b) => (
              <div
                key={b.id}
                className="border border-slate-300/80 border-t-2 border-t-teal-600 rounded-xl p-3.5 bg-slate-50/80 space-y-2"
              >
                <div className="text-xs font-bold text-slate-900">
                  {b.title}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                  {b.batches.map((bt) => (
                    <span key={bt.label}>
                      {bt.label}: {formatRupiah(bt.hppPerPtg, false)}
                    </span>
                  ))}
                </div>
                <div className="pt-1.5 border-t border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Rata-rata Rebusan</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatRupiah(b.avgRounded)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">{b.olesLabel}</span>
                    <RecipeRupiahInput
                      value={b.olesCost}
                      isManual={false}
                      ariaLabel={`${b.olesLabel} ${b.title}`}
                      onCommit={(nextVal) =>
                        onUpdateData((prev) => ({
                          ...prev,
                          [b.olesKey]: nextVal,
                        }))
                      }
                    />
                  </div>
                  <div className="pt-1 border-t border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      HPP Final / Ptg
                    </span>
                    <span className="font-mono text-sm font-bold tabular-nums text-teal-700">
                      {formatRupiah(b.finalHpp)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search, Group Filter & View Mode */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] xl:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari menu atau bahan (mis. Kalasan, Bebek, Lele, Babat, Tahu)..."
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

        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {GROUP_OPTIONS.map((opt) => {
              const active = groupFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGroupFilter(opt.id)}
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
              onClick={() => setViewMode('summary')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'summary'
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
      {filteredRecipes.length === 0 ? (
        <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Tidak ada resep lauk yang cocok dengan filter saat ini.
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
      ) : viewMode === 'summary' ? (
        <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Daftar Ringkasan HPP Lauk
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Perbandingan subtotal bahan, biaya gas/operasional, hasil porsi,
                dan HPP final per porsi
              </p>
            </div>
            <span className="text-xs font-mono text-teal-300 tabular-nums">
              {filteredRecipes.length} menu
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                  <th className="py-2.5 pl-5 pr-2 text-center w-10">No</th>
                  <th className="py-2.5 px-3 text-left">Menu Lauk</th>
                  <th className="py-2.5 px-3 text-left">Kelompok</th>
                  <th className="py-2.5 px-3 text-right">Subtotal Bahan</th>
                  <th className="py-2.5 px-3 text-right">Gas/Ops</th>
                  <th className="py-2.5 px-3 text-right">Porsi</th>
                  <th className="py-2.5 px-3 text-right">Celupan/Oles</th>
                  <th className="py-2.5 pl-3 pr-5 text-right bg-teal-100/60">HPP / Porsi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {filteredRecipes.map((comp, idx) => (
                  <tr
                    key={comp.recipe.id}
                    className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                  >
                    <td className="py-2.5 pl-5 pr-2 text-center font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {comp.recipe.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {GROUP_LABELS[comp.recipe.group]}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatRupiah(comp.subtotalIngredients)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {comp.recipe.gasPct}% ({formatRupiah(comp.gasCost, false)})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatRecipeQty(comp.recipe.yieldPortions)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {comp.postExtrasTotal > 0
                        ? `+${formatRupiah(comp.postExtrasTotal, false)}`
                        : '—'}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono font-bold tabular-nums text-teal-800 bg-teal-50/40">
                      {formatRupiah(comp.finalPerPorsi)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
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
                        className="w-12 text-right font-mono text-xs text-white bg-slate-700/80 border border-slate-600 rounded px-1 py-0.5 focus:border-teal-400 outline-none"
                      />
                    </label>

                    {recipe.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRecipe(recipe.id)}
                        title="Hapus resep"
                        className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                          confirmDeleteId === recipe.id
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-300 hover:text-rose-300 hover:bg-slate-700'
                        }`}
                      >
                        {confirmDeleteId === recipe.id ? (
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
                                  Terhubung Sub-Resep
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

                    {/* Summary, Gas & Post-Portion Extras */}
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

                      {recipe.yieldPortions > 1 && (
                        <tr className="bg-slate-100/80 font-semibold text-slate-700 border-t border-slate-200">
                          <td colSpan={5} className="py-1.5 px-3 text-right">
                            TOTAL HPP ({formatRecipeQty(recipe.yieldPortions)}{' '}
                            porsi)
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-900">
                            {formatRupiah(comp.totalAfterGas, false)}
                          </td>
                          <td></td>
                        </tr>
                      )}

                      {comp.postPortionExtras.length > 0 && (
                        <>
                          {recipe.yieldPortions > 1 && (
                            <tr className="bg-slate-50 font-semibold text-slate-700 border-t border-slate-200">
                              <td colSpan={5} className="py-1.5 px-3 text-right">
                                HPP PER PORSI (DASAR)
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-900">
                                {formatRupiah(comp.basePerPorsi, false)}
                              </td>
                              <td></td>
                            </tr>
                          )}

                          {comp.postPortionExtras.map((ext) => {
                            const isExtManual = ext.sourceKind === 'manual';
                            return (
                              <tr
                                key={ext.row.id}
                                className="bg-amber-50/40 border-t border-slate-200"
                              >
                                <td className="py-1.5 px-2.5 text-center font-mono text-[11px] text-amber-700">
                                  +
                                </td>
                                <td className="py-1.5 px-2.5 font-medium text-slate-800">
                                  {ext.row.name}
                                  {ext.sourceKind === 'recipe' && (
                                    <span className="block text-[10px] font-medium text-teal-700">
                                      Otomatis dari Oles Ayam Goreng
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
                                <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                                  {formatRupiah(ext.lineTotal, false)}
                                </td>
                                <td className="py-1.5 px-1.5 text-center">
                                  {isExtManual ? (
                                    <button
                                      type="button"
                                      title="Kembalikan ke standar"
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
                                  ) : (
                                    <button
                                      type="button"
                                      title="Hapus baris"
                                      onClick={() =>
                                        handleRemoveIngredientRow(
                                          recipe.id,
                                          true,
                                          ext.row.id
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
                        </>
                      )}

                      <tr className="bg-slate-800 text-white border-t border-slate-700">
                        <td
                          colSpan={5}
                          className="py-2.5 px-3 text-right font-bold"
                        >
                          {recipe.resultLabel}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono text-sm font-bold tabular-nums text-emerald-300">
                          {formatRupiah(comp.finalPerPorsi)}
                        </td>
                        <td></td>
                      </tr>

                      {comp.secondaryYieldHpp !== null &&
                        recipe.secondaryYield && (
                          <tr className="bg-teal-50/40 border-t border-teal-100">
                            <td
                              colSpan={5}
                              className="py-2 px-3 text-right font-bold text-slate-800"
                            >
                              {recipe.secondaryYield.label}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono text-sm font-bold tabular-nums text-teal-700">
                              {formatRupiah(comp.secondaryYieldHpp)}
                            </td>
                            <td></td>
                          </tr>
                        )}

                      {comp.altOutcomes.map((alt) => (
                        <tr
                          key={alt.id}
                          className="bg-amber-50/50 border-t border-amber-100"
                        >
                          <td
                            colSpan={5}
                            className="py-2 px-3 text-right font-semibold text-slate-800"
                          >
                            {alt.label} (+{formatRupiah(alt.extraPrice, false)})
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-sm font-bold tabular-nums text-slate-900">
                            {formatRupiah(alt.totalPerPorsi)}
                          </td>
                          <td></td>
                        </tr>
                      ))}

                      {recipe.sellingPrice !== undefined &&
                        recipe.sellingPrice !== null && (
                          <>
                            <tr className="bg-white border-t border-slate-200">
                              <td
                                colSpan={5}
                                className="py-2 px-3 text-right font-semibold text-slate-700"
                              >
                                HARGA JUAL
                              </td>
                              <td className="py-1.5 px-2.5 text-right">
                                <RecipeRupiahInput
                                  value={recipe.sellingPrice}
                                  isManual={false}
                                  ariaLabel={`Harga jual ${recipe.name}`}
                                  onCommit={(nextVal) =>
                                    handleUpdateRecipeMeta(recipe.id, {
                                      sellingPrice: nextVal,
                                    })
                                  }
                                />
                              </td>
                              <td></td>
                            </tr>
                            <tr className="bg-slate-50 border-t border-slate-100">
                              <td
                                colSpan={5}
                                className="py-2 px-3 text-right font-semibold text-slate-700"
                              >
                                FOOD COST (%)
                              </td>
                              <td
                                className={`py-2 px-2.5 text-right font-mono font-bold tabular-nums ${
                                  (comp.foodCostPct ?? 0) > 65
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {comp.foodCostPct !== null
                                  ? `${comp.foodCostPct
                                      .toFixed(2)
                                      .replace('.', ',')}%`
                                  : '—'}
                              </td>
                              <td></td>
                            </tr>
                          </>
                        )}
                    </tfoot>
                  </table>
                </div>

                {/* Card Bottom Action */}
                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddIngredientRow(recipe.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Baris Bahan</span>
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Klik harga untuk ubah manual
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
