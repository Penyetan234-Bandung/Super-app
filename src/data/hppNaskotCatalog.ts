import {
  HppLaukBatchGroup,
  NaskotCookMethod,
  NaskotItemRow,
  NaskotPackage,
  NaskotProtein,
} from '../types';

function itemRow(
  id: string,
  name: string,
  unit: string,
  qty: number,
  defaultPrice: number,
  opts?: {
    linkedHppSambalId?: string;
    linkedRawPreGas?: boolean;
    linkedLalapan?: boolean;
    linkedShoppingItemId?: string;
    linkedHppLaukId?: string;
    linkedHppBatchGroup?: HppLaukBatchGroup;
    linkedHppSayuranId?: string;
    linkedScaleDivisor?: number;
  }
): NaskotItemRow {
  return {
    id,
    name,
    unit,
    qty,
    defaultPrice,
    priceOverride: null,
    linkedHppSambalId: opts?.linkedHppSambalId,
    linkedRawPreGas: opts?.linkedRawPreGas,
    linkedLalapan: opts?.linkedLalapan,
    linkedShoppingItemId: opts?.linkedShoppingItemId,
    linkedHppLaukId: opts?.linkedHppLaukId,
    linkedHppBatchGroup: opts?.linkedHppBatchGroup,
    linkedHppSayuranId: opts?.linkedHppSayuranId,
    linkedScaleDivisor: opts?.linkedScaleDivisor,
  };
}

function createRegulerPackage(params: {
  id: string;
  name: string;
  protein: NaskotProtein;
  cookMethod: NaskotCookMethod;
  laukName: string;
  laukPrice: number;
  sellingPrice: number;
  linkedHppLaukId?: string;
  linkedHppBatchGroup?: HppLaukBatchGroup;
}): NaskotPackage {
  const {
    id,
    name,
    protein,
    cookMethod,
    laukName,
    laukPrice,
    sellingPrice,
    linkedHppLaukId,
    linkedHppBatchGroup,
  } = params;
  return {
    id,
    name,
    variant: 'reguler',
    protein,
    cookMethod,
    operationalPct: 0,
    sellingPrice,
    items: [
      itemRow(`${id}_1`, 'Nasi Putih', 'porsi', 1, 1576, {
        linkedHppSambalId: 'hs_nasi_putih',
      }),
      itemRow(`${id}_2`, laukName, 'porsi', 1, laukPrice, {
        linkedHppLaukId,
        linkedHppBatchGroup,
      }),
      itemRow(`${id}_3`, 'Tahu Goreng', 'porsi', 1, 609, {
        linkedHppLaukId: 'hl_tahu_kuning_goreng',
        linkedScaleDivisor: 2,
      }),
      itemRow(`${id}_4`, 'Terong Goreng', 'porsi', 1, 388, {
        linkedHppSayuranId: 'hpp_terong_goreng',
        linkedScaleDivisor: 8,
      }),
      itemRow(`${id}_5`, 'Jukut Goreng', 'porsi', 1, 319, {
        linkedHppSayuranId: 'hpp_jungkut_goreng',
        linkedScaleDivisor: 4,
      }),
      itemRow(`${id}_6`, 'Sambel Bawang', 'porsi', 1, 640, {
        linkedHppSambalId: 'hs_bawang_merah',
      }),
      itemRow(`${id}_7`, 'Sambel Kecombrang', 'porsi', 1, 1290, {
        linkedHppSambalId: 'hs_kecombrang',
      }),
      itemRow(`${id}_8`, 'Lalapan', 'porsi', 1, 817, {
        linkedLalapan: true,
      }),
      itemRow(`${id}_9`, 'Kotak Besar', 'pcs', 1, 1600, {
        linkedShoppingItemId: 'supplies_55',
      }),
      itemRow(`${id}_10`, 'Mika Naskot', 'pcs', 1, 258, {
        linkedShoppingItemId: 'supplies_20',
      }),
      itemRow(`${id}_11`, 'Cup Sambel', 'pcs', 1, 136, {
        linkedShoppingItemId: 'supplies_2',
      }),
      itemRow(`${id}_12`, 'Sendok Plastik', 'pcs', 1, 85, {
        linkedShoppingItemId: 'supplies_40',
      }),
      itemRow(`${id}_13`, 'Kertas Nasi', 'pcs', 1, 160, {
        linkedShoppingItemId: 'supplies_57',
      }),
    ],
  };
}

function createHematPackage(params: {
  id: string;
  name: string;
  protein: NaskotProtein;
  cookMethod: NaskotCookMethod;
  laukName: string;
  laukPrice: number;
  sellingPrice: number;
  nasiPrice?: number;
  nasiRawPreGas?: boolean;
  linkedHppLaukId?: string;
  linkedHppBatchGroup?: HppLaukBatchGroup;
  laukRawPreGas?: boolean;
}): NaskotPackage {
  const {
    id,
    name,
    protein,
    cookMethod,
    laukName,
    laukPrice,
    sellingPrice,
    nasiPrice = 1576,
    nasiRawPreGas = false,
    linkedHppLaukId,
    linkedHppBatchGroup,
    laukRawPreGas = false,
  } = params;
  return {
    id,
    name,
    variant: 'hemat',
    protein,
    cookMethod,
    operationalPct: 20,
    sellingPrice,
    items: [
      itemRow(`${id}_1`, 'Nasi Putih', 'porsi', 1, nasiPrice, {
        linkedHppSambalId: 'hs_nasi_putih',
        linkedRawPreGas: nasiRawPreGas,
      }),
      itemRow(`${id}_2`, laukName, 'porsi', 1, laukPrice, {
        linkedHppLaukId,
        linkedHppBatchGroup,
        linkedRawPreGas: laukRawPreGas,
      }),
      itemRow(`${id}_3`, 'Sambel Kecombrang', 'porsi', 1, 1075, {
        linkedHppSambalId: 'hs_kecombrang',
        linkedRawPreGas: true,
      }),
      itemRow(`${id}_4`, 'Lalapan', 'porsi', 1, 817, {
        linkedLalapan: true,
      }),
      itemRow(`${id}_5`, 'Kotak Besar', 'pcs', 1, 1300),
      itemRow(`${id}_6`, 'Cup Sambel', 'pcs', 1, 136, {
        linkedShoppingItemId: 'supplies_2',
      }),
      itemRow(`${id}_7`, 'Sendok Plastik', 'pcs', 1, 85, {
        linkedShoppingItemId: 'supplies_40',
      }),
      itemRow(`${id}_8`, 'Kertas Nasi', 'pcs', 1, 160, {
        linkedShoppingItemId: 'supplies_57',
      }),
    ],
  };
}

export const DEFAULT_HPP_NASKOT_PACKAGES: NaskotPackage[] = [
  // NASKOT REGULER (10 Paket)
  createRegulerPackage({
    id: 'naskot_boiler_goreng',
    name: 'NASKOT AYAM BOILER GORENG',
    protein: 'ayam_boiler',
    cookMethod: 'goreng',
    laukName: 'Ayam Boiler Goreng',
    laukPrice: 10201,
    sellingPrice: 30000,
    linkedHppBatchGroup: 'boiler_goreng',
  }),
  createRegulerPackage({
    id: 'naskot_boiler_bakar',
    name: 'NASKOT AYAM BOILER BAKAR',
    protein: 'ayam_boiler',
    cookMethod: 'bakar',
    laukName: 'Ayam Boiler Bakar',
    laukPrice: 13684,
    sellingPrice: 31000,
    linkedHppBatchGroup: 'boiler_bakar',
  }),
  createRegulerPackage({
    id: 'naskot_pejantan_goreng',
    name: 'NASKOT AYAM PEJANTAN GORENG',
    protein: 'ayam_pejantan',
    cookMethod: 'goreng',
    laukName: 'Ayam Pejantan Goreng',
    laukPrice: 13395,
    sellingPrice: 34000,
    linkedHppBatchGroup: 'pejantan_goreng',
  }),
  createRegulerPackage({
    id: 'naskot_pejantan_bakar',
    name: 'NASKOT AYAM PEJANTAN BAKAR',
    protein: 'ayam_pejantan',
    cookMethod: 'bakar',
    laukName: 'Ayam Pejantan Bakar',
    laukPrice: 16464,
    sellingPrice: 35000,
    linkedHppBatchGroup: 'pejantan_bakar',
  }),
  createRegulerPackage({
    id: 'naskot_lele_goreng',
    name: 'NASKOT LELE GORENG',
    protein: 'lele',
    cookMethod: 'goreng',
    laukName: 'Lele Goreng',
    laukPrice: 2518,
    sellingPrice: 28000,
    linkedHppLaukId: 'hl_lele_goreng',
  }),
  createRegulerPackage({
    id: 'naskot_lele_bakar',
    name: 'NASKOT LELE BAKAR',
    protein: 'lele',
    cookMethod: 'bakar',
    laukName: 'Lele Bakar',
    laukPrice: 3869,
    sellingPrice: 29000,
    linkedHppLaukId: 'hl_lele_bakar',
  }),
  createRegulerPackage({
    id: 'naskot_nila_goreng',
    name: 'NASKOT NILA GORENG',
    protein: 'nila',
    cookMethod: 'goreng',
    laukName: 'Nila Goreng',
    laukPrice: 3433,
    sellingPrice: 31000,
    linkedHppLaukId: 'hl_nila_goreng',
  }),
  createRegulerPackage({
    id: 'naskot_nila_bakar',
    name: 'NASKOT NILA BAKAR',
    protein: 'nila',
    cookMethod: 'bakar',
    laukName: 'Nila Bakar',
    laukPrice: 4784,
    sellingPrice: 32000,
    linkedHppLaukId: 'hl_nila_bakar',
  }),
  createRegulerPackage({
    id: 'naskot_bebek_goreng',
    name: 'NASKOT BEBEK GORENG',
    protein: 'bebek',
    cookMethod: 'goreng',
    laukName: 'Bebek Goreng',
    laukPrice: 19421,
    sellingPrice: 43000,
    linkedHppLaukId: 'hl_rebus_goreng_bebek',
  }),
  createRegulerPackage({
    id: 'naskot_bebek_bakar',
    name: 'NASKOT BEBEK BAKAR',
    protein: 'bebek',
    cookMethod: 'bakar',
    laukName: 'Bebek Bakar',
    laukPrice: 40494,
    sellingPrice: 44000,
    linkedHppLaukId: 'hl_rebus_bakar_bebek',
  }),

  // NK HEMAT (10 Paket)
  createHematPackage({
    id: 'nk_hemat_boiler_goreng',
    name: 'NK HEMAT AYAM BOILER GORENG',
    protein: 'ayam_boiler',
    cookMethod: 'goreng',
    laukName: 'Ayam Boiler Goreng',
    laukPrice: 7847,
    sellingPrice: 25000,
    nasiPrice: 1313,
    nasiRawPreGas: true,
    linkedHppBatchGroup: 'boiler_goreng',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_boiler_bakar',
    name: 'NK HEMAT AYAM BOILER BAKAR',
    protein: 'ayam_boiler',
    cookMethod: 'bakar',
    laukName: 'Ayam Boiler Bakar',
    laukPrice: 10526,
    sellingPrice: 26000,
    linkedHppBatchGroup: 'boiler_bakar',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_pejantan_goreng',
    name: 'NK HEMAT AYAM PEJANTAN GORENG',
    protein: 'ayam_pejantan',
    cookMethod: 'goreng',
    laukName: 'Ayam Pejantan Goreng',
    laukPrice: 10304,
    sellingPrice: 30000,
    linkedHppBatchGroup: 'pejantan_goreng',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_pejantan_bakar',
    name: 'NK HEMAT AYAM PEJANTAN BAKAR',
    protein: 'ayam_pejantan',
    cookMethod: 'bakar',
    laukName: 'Ayam Pejantan Bakar',
    laukPrice: 12665,
    sellingPrice: 31000,
    linkedHppBatchGroup: 'pejantan_bakar',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_lele_goreng',
    name: 'NK HEMAT LELE GORENG',
    protein: 'lele',
    cookMethod: 'goreng',
    laukName: 'Lele Goreng',
    laukPrice: 1937,
    sellingPrice: 20000,
    linkedHppLaukId: 'hl_lele_goreng',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_lele_bakar',
    name: 'NK HEMAT LELE BAKAR',
    protein: 'lele',
    cookMethod: 'bakar',
    laukName: 'Lele Bakar',
    laukPrice: 2976,
    sellingPrice: 21000,
    linkedHppLaukId: 'hl_lele_bakar',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_nila_goreng',
    name: 'NK HEMAT NILA GORENG',
    protein: 'nila',
    cookMethod: 'goreng',
    laukName: 'Nila Goreng',
    laukPrice: 2641,
    sellingPrice: 25000,
    linkedHppLaukId: 'hl_nila_goreng',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_nila_bakar',
    name: 'NK HEMAT NILA BAKAR',
    protein: 'nila',
    cookMethod: 'bakar',
    laukName: 'Nila Bakar',
    laukPrice: 3680,
    sellingPrice: 26000,
    linkedHppLaukId: 'hl_nila_bakar',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_bebek_goreng',
    name: 'NK HEMAT BEBEK GORENG',
    protein: 'bebek',
    cookMethod: 'goreng',
    laukName: 'Bebek Goreng',
    laukPrice: 14939,
    sellingPrice: 39000,
    linkedHppLaukId: 'hl_rebus_goreng_bebek',
    laukRawPreGas: true,
  }),
  createHematPackage({
    id: 'nk_hemat_bebek_bakar',
    name: 'NK HEMAT BEBEK BAKAR',
    protein: 'bebek',
    cookMethod: 'bakar',
    laukName: 'Bebek Bakar',
    laukPrice: 16124,
    sellingPrice: 40000,
  }),
];

export function createInitialHppNaskotPackages(): NaskotPackage[] {
  return DEFAULT_HPP_NASKOT_PACKAGES.map((pkg) => ({
    ...pkg,
    items: pkg.items.map((row) => ({ ...row })),
  }));
}

export function hydrateHppNaskotPackages(
  packages: NaskotPackage[]
): NaskotPackage[] {
  const defaultMap = new Map(DEFAULT_HPP_NASKOT_PACKAGES.map((p) => [p.id, p]));
  return packages.map((pkg) => {
    const defPkg = defaultMap.get(pkg.id);
    if (!defPkg) return pkg;
    const defRowMap = new Map(defPkg.items.map((r) => [r.id, r]));
    return {
      ...pkg,
      items: pkg.items.map((row) => {
        if (row.hasCustomSource) return row;
        const dRow = defRowMap.get(row.id);
        if (!dRow) return row;
        return {
          ...row,
          linkedHppSambalId: dRow.linkedHppSambalId,
          linkedRawPreGas: dRow.linkedRawPreGas,
          linkedLalapan: dRow.linkedLalapan,
          linkedShoppingItemId: dRow.linkedShoppingItemId,
          linkedHppLaukId: dRow.linkedHppLaukId,
          linkedHppBatchGroup: dRow.linkedHppBatchGroup,
          linkedHppSayuranId: dRow.linkedHppSayuranId,
          linkedScaleDivisor: dRow.linkedScaleDivisor,
        };
      }),
    };
  });
}
