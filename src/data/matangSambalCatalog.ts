import {
  MatangSambalMonthData,
  MatangSambalRow,
  MatangSambalSectionId,
} from '../types';

export interface MatangSambalDefaultEntry {
  id: string;
  section: MatangSambalSectionId;
  name: string;
  unit: string;
  defaultPrice: number;
  note?: string;
}

export const DEFAULT_MATANG_ITEMS: MatangSambalDefaultEntry[] = [
  { id: 'mt_1', section: 'matang', name: 'Ayam Bakar Broiler', unit: 'porsi', defaultPrice: 15675 },
  { id: 'mt_2', section: 'matang', name: 'Ayam Goreng Broiler', unit: 'porsi', defaultPrice: 12192 },
  { id: 'mt_3', section: 'matang', name: 'Ayam Goreng Pejantan', unit: 'porsi', defaultPrice: 15387 },
  { id: 'mt_4', section: 'matang', name: 'Ayam Bakar Pejantan', unit: 'porsi', defaultPrice: 18455 },
  { id: 'mt_5', section: 'matang', name: 'Kepala Ayam', unit: 'porsi', defaultPrice: 2462 },
  { id: 'mt_6', section: 'matang', name: 'Bebek', unit: 'porsi', defaultPrice: 28183 },
  { id: 'mt_7', section: 'matang', name: 'Tahu Bacem', unit: 'porsi', defaultPrice: 2880 },
  { id: 'mt_8', section: 'matang', name: 'Tahu Kuning', unit: 'porsi', defaultPrice: 1217 },
  { id: 'mt_9', section: 'matang', name: 'Tempe Bacem', unit: 'porsi', defaultPrice: 4143 },
  { id: 'mt_10', section: 'matang', name: 'Tempe Goreng', unit: 'porsi', defaultPrice: 1805 },
  { id: 'mt_11', section: 'matang', name: 'Sate Paru', unit: 'porsi', defaultPrice: 3485 },
  { id: 'mt_12', section: 'matang', name: 'Sate Ampela', unit: 'porsi', defaultPrice: 2221 },
  { id: 'mt_13', section: 'matang', name: 'Sate Usus', unit: 'porsi', defaultPrice: 2421 },
  { id: 'mt_14', section: 'matang', name: 'Sate Kulit', unit: 'porsi', defaultPrice: 2751 },
  { id: 'mt_15', section: 'matang', name: 'Sate Udang', unit: 'porsi', defaultPrice: 13134 },
  { id: 'mt_16', section: 'matang', name: 'Sate Cumi', unit: 'porsi', defaultPrice: 11934 },
  { id: 'mt_17', section: 'matang', name: 'Pepes Tahu', unit: 'porsi', defaultPrice: 4162 },
  { id: 'mt_18', section: 'matang', name: 'Pepes Ayam', unit: 'porsi', defaultPrice: 14624 },
  { id: 'mt_19', section: 'matang', name: 'Babat', unit: 'porsi', defaultPrice: 4600 },
  { id: 'mt_20', section: 'matang', name: 'Pepes Teri', unit: 'porsi', defaultPrice: 6899 },
  { id: 'mt_21', section: 'matang', name: 'Pepes Usus', unit: 'porsi', defaultPrice: 3230 },
];

export const DEFAULT_SAMBAL_ITEMS: MatangSambalDefaultEntry[] = [
  { id: 'sb_1', section: 'sambal', name: 'Sambal Bawang Merah', unit: 'Kg', defaultPrice: 103627 },
  { id: 'sb_2', section: 'sambal', name: 'Sambal Lamongan', unit: 'Kg', defaultPrice: 83392 },
  { id: 'sb_3', section: 'sambal', name: 'Sambal Tempe', unit: 'Kg', defaultPrice: 54100 },
  { id: 'sb_4', section: 'sambal', name: 'Sambal Padang Merah', unit: 'Kg', defaultPrice: 63575 },
  { id: 'sb_5', section: 'sambal', name: 'Sambal Padang Ijo', unit: 'Kg', defaultPrice: 61875 },
  { id: 'sb_6', section: 'sambal', name: 'Sambal Terasi', unit: 'Kg', defaultPrice: 113011 },
  { id: 'sb_7', section: 'sambal', name: 'Sambal Solo', unit: 'Kg', defaultPrice: 54938 },
  { id: 'sb_8', section: 'sambal', name: 'Sambal Cibiuk', unit: 'Kg', defaultPrice: 0 },
];

export const DEFAULT_CELUPAN_ITEMS: MatangSambalDefaultEntry[] = [
  {
    id: 'cl_1',
    section: 'celupan',
    name: 'Celupan',
    unit: 'kg',
    defaultPrice: 3267,
    note: 'harga per 100 gram',
  },
];

export const MATANG_SAMBAL_SECTIONS: Array<{
  id: MatangSambalSectionId;
  title: string;
  subtitle?: string;
}> = [
  { id: 'matang', title: 'STOK AKHIR MATANG' },
  { id: 'sambal', title: 'STOK AKHIR SAMBAL' },
  {
    id: 'celupan',
    title: 'STOK AKHIR CELUPAN',
    subtitle: 'harga per 100 gram',
  },
];

export function createDefaultMatangSambalMonthData(
  prevMonthData?: MatangSambalMonthData
): MatangSambalMonthData {
  const prevById = new Map((prevMonthData?.rows ?? []).map((r) => [r.id, r]));
  const allDefaults = [
    ...DEFAULT_MATANG_ITEMS,
    ...DEFAULT_SAMBAL_ITEMS,
    ...DEFAULT_CELUPAN_ITEMS,
  ];

  const rows: MatangSambalRow[] = allDefaults.map((entry) => {
    const prev = prevById.get(entry.id);
    return {
      id: entry.id,
      section: entry.section,
      name: entry.name,
      unit: entry.unit,
      stokAwalOverride: null,
      pakai: null,
      stokAkhir: null,
      price: prev && prev.price > 0 ? prev.price : entry.defaultPrice,
      note: entry.note,
    };
  });

  // Preserve any custom rows created in previous month
  if (prevMonthData) {
    const defaultIds = new Set(allDefaults.map((d) => d.id));
    for (const prevRow of prevMonthData.rows) {
      if (!defaultIds.has(prevRow.id) && prevRow.name.trim() !== '') {
        rows.push({
          ...prevRow,
          stokAwalOverride: null,
          pakai: null,
          stokAkhir: null,
        });
      }
    }
  }

  return { rows };
}
