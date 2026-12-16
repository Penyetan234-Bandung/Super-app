import { StockMonitoringItemRow, StockMonitoringMonthData } from '../types';

export const DEFAULT_MONITORING_STOK_ITEMS: Array<{ id: string; name: string }> = [
  { id: 'ms_ayam_broiler_goreng', name: 'Ayam Broiler Goreng' },
  { id: 'ms_ayam_broiler_bakar', name: 'Ayam Broiler Bakar' },
  { id: 'ms_ayam_pejantan_goreng', name: 'Ayam Pejantan Goreng' },
  { id: 'ms_ayam_pejantan_bakar', name: 'Ayam Pejantan Bakar' },
  { id: 'ms_bebek', name: 'Bebek' },
  { id: 'ms_nila', name: 'Nila' },
  { id: 'ms_lele', name: 'Lele' },
  { id: 'ms_gurame', name: 'Gurame' },
];

export function createStockMonitoringDayItems(
  templates: Array<{ id: string; name: string }> = DEFAULT_MONITORING_STOK_ITEMS
): StockMonitoringItemRow[] {
  return templates.map((t) => ({
    id: t.id,
    name: t.name,
    stokAwal: null,
    buat: null,
    stokAkhir: null,
    plu: null,
  }));
}

export function createDefaultStockMonitoringMonthData(
  prevMonthData?: StockMonitoringMonthData
): StockMonitoringMonthData {
  const templates =
    prevMonthData && prevMonthData.itemTemplates.length > 0
      ? prevMonthData.itemTemplates.map((t) => ({ ...t }))
      : DEFAULT_MONITORING_STOK_ITEMS.map((t) => ({ ...t }));

  return {
    itemTemplates: templates,
    days: {},
  };
}
