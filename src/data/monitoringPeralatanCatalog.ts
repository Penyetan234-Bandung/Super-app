import { MonitoringPeralatanMonthData } from '../types';

export interface PeralatanCatalogItem {
  id: string;
  name: string;
  group: 'gelas' | 'alat_makan' | 'piring' | 'aset_mesin';
  includeInDaily: boolean;
}

export const PERALATAN_GROUPS: Array<{
  id: PeralatanCatalogItem['group'];
  label: string;
}> = [
  { id: 'gelas', label: 'Gelas & Minuman' },
  { id: 'alat_makan', label: 'Sendok & Garpu' },
  { id: 'piring', label: 'Piring & Mangkok' },
  { id: 'aset_mesin', label: 'Aset & Peralatan Besar' },
];

export const PERALATAN_CATALOG: PeralatanCatalogItem[] = [
  // Daily Monitoring & Bulanan (14 items from sheet)
  { id: 'gelas_dingin', name: 'Gelas Dingin', group: 'gelas', includeInDaily: true },
  { id: 'gelas_panas', name: 'Gelas Panas', group: 'gelas', includeInDaily: true },
  { id: 'gelas_sogem', name: 'Gelas Sogem', group: 'gelas', includeInDaily: true },
  { id: 'gelas_oyen', name: 'Gelas Oyen', group: 'gelas', includeInDaily: true },
  { id: 'sendok_makan', name: 'Sendok Makan', group: 'alat_makan', includeInDaily: true },
  { id: 'sendok_teh', name: 'Sendok Teh', group: 'alat_makan', includeInDaily: true },
  { id: 'sendok_kopi', name: 'Sendok Kopi', group: 'alat_makan', includeInDaily: true },
  { id: 'sendok_bebek', name: 'Sendok Bebek', group: 'alat_makan', includeInDaily: true },
  { id: 'garpu_makan', name: 'Garpu Makan', group: 'alat_makan', includeInDaily: true },
  { id: 'piring_nasi', name: 'Piring Nasi', group: 'piring', includeInDaily: true },
  { id: 'piring_lauk', name: 'Piring Lauk', group: 'piring', includeInDaily: true },
  { id: 'piring_tumis', name: 'Piring Tumis', group: 'piring', includeInDaily: true },
  { id: 'mangkok_asem', name: 'Mangkok Asem', group: 'piring', includeInDaily: true },
  { id: 'lepek_asem', name: 'Lepek Asem', group: 'piring', includeInDaily: true },

  // Bulanan only (9 additional items from sheet)
  { id: 'meja', name: 'Meja', group: 'aset_mesin', includeInDaily: false },
  { id: 'kursi', name: 'Kursi', group: 'aset_mesin', includeInDaily: false },
  { id: 'water_boiler', name: 'Water Boiler', group: 'aset_mesin', includeInDaily: false },
  { id: 'presto_10_15', name: 'Presto 10-15lt', group: 'aset_mesin', includeInDaily: false },
  { id: 'presto_25', name: 'Presto 25', group: 'aset_mesin', includeInDaily: false },
  { id: 'presto_36', name: 'Presto 36', group: 'aset_mesin', includeInDaily: false },
  { id: 'presto_50', name: 'Presto 50', group: 'aset_mesin', includeInDaily: false },
  { id: 'chopper', name: 'Chopper', group: 'aset_mesin', includeInDaily: false },
  { id: 'blender', name: 'Blender', group: 'aset_mesin', includeInDaily: false },
];

export const PERALATAN_DAILY_ITEMS = PERALATAN_CATALOG.filter(
  (item) => item.includeInDaily
);

export function createEmptyPeralatanMonthData(
  monthKey: string
): MonitoringPeralatanMonthData {
  return {
    monthKey,
    daily: {},
    monthly: {},
  };
}

export function getDaysInMonth(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return 31;
  return new Date(y, m, 0).getDate();
}
