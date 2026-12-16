import { useCallback, useMemo, useState } from 'react';
import { apiClient } from './api/client';
import { AppShell } from './components/AppShell';
import {
  createDefaultCookedStock,
  createDefaultMonthlyStockEnd,
  createDefaultStockMonitoring,
  createDefaultWasteStaff,
  createEmptyShoppingSheet,
  createSeedPimpinanState,
  createSeedWorkspaceState,
} from './data/seedData';
import { BelanjaHarianModule } from './modules/BelanjaHarianModule';
import { BerandaModule } from './modules/BerandaModule';
import {
  AkunTerpilihModule,
  CetakFormModule,
  RiwayatHarianModule,
} from './modules/CetakArchiveModules';
import { DaftarHargaModule } from './modules/DaftarHargaModule';
import {
  HppLaukModule,
  HppNaskotModule,
  HppSambalNasiModule,
  HppSayuranModule,
} from './modules/HppMenuModules';
import { LoginPage } from './modules/LoginPage';
import { MonitoringBulananModule } from './modules/MonitoringBulananModule';
import { MonitoringStokModule } from './modules/MonitoringStokModule';
import { RekapHarianModule } from './modules/RekapHarianModule';
import { RuangPimpinanModule } from './modules/RuangPimpinanModule';
import { RusakKaryawanModule } from './modules/RusakKaryawanModule';
import { StokAkhirModule } from './modules/StokAkhirModule';
import { StokMatangModule } from './modules/StokMatangModule';
import {
  AuthUser,
  DailyShoppingSheet,
  MenuId,
  PimpinanState,
  SHOPPING_CATEGORIES,
  WorkspaceState,
} from './types';
import {
  calculateNaskotHpp,
  calculateRecipeHpp,
  getCostGroupForCategory,
  getEffectivePrice,
  getSheetGrandTotal,
  getSheetRemainingCapital,
} from './utils/calculations';
import { exportToExcel } from './utils/exportExcel';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeMenu, setActiveMenu] = useState<MenuId>('beranda');
  const [activeDate, setActiveDate] = useState<string>(getTodayIso);
  const [workspace, setWorkspace] = useState<WorkspaceState>(createSeedWorkspaceState);
  const [pimpinanState, setPimpinanState] = useState<PimpinanState>(createSeedPimpinanState);
  const [loadingApp, setLoadingApp] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [savingText, setSavingText] = useState('');

  const showSaved = useCallback((label = 'Tersimpan ke server') => {
    setSavingText(label);
    setTimeout(() => setSavingText(''), 2500);
  }, []);

  const handleLoginSuccess = async (loggedUser: AuthUser) => {
    setUser(loggedUser);
    setActiveMenu('beranda');
    setLoadingApp(true);
    setErrorBanner('');
    try {
      const ws = await apiClient.fetchWorkspace();
      const seedWs = createSeedWorkspaceState();
      setWorkspace({
        ...seedWs,
        ...ws,
        masterPrices: ws.masterPrices?.length ? ws.masterPrices : seedWs.masterPrices,
        hppRecipes: ws.hppRecipes?.length ? ws.hppRecipes : seedWs.hppRecipes,
        naskotPackages: ws.naskotPackages?.length ? ws.naskotPackages : seedWs.naskotPackages,
        hppConfig: ws.hppConfig?.lalapan ? ws.hppConfig : seedWs.hppConfig,
      });
      if (loggedUser.role === 'pimpinan') {
        const pim = await apiClient.fetchPimpinan();
        const seedPim = createSeedPimpinanState();
        setPimpinanState(
          pim.payrollMonths?.length || pim.employees?.length ? pim : seedPim
        );
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal memuat data operasional.');
    } finally {
      setLoadingApp(false);
    }
  };

  const handleLogout = async () => {
    await apiClient.logout();
    setUser(null);
    setActiveMenu('beranda');
  };

  const handleSelectMenu = (menu: MenuId) => {
    if (!user) return;
    if (menu === 'ruang_pimpinan' && user.role !== 'pimpinan') return;
    if (menu === 'akun_terpilih' && user.role !== 'admin') return;
    setActiveMenu(menu);
  };

  const allShoppingDates = useMemo(
    () => Object.keys(workspace.shoppingSheets).sort((a, b) => b.localeCompare(a)),
    [workspace.shoppingSheets]
  );

  // Save Handlers
  const handleSaveShopping = async (sheet: DailyShoppingSheet) => {
    setErrorBanner('');
    await apiClient.saveShoppingSheet(sheet);
    setWorkspace((prev) => ({
      ...prev,
      shoppingSheets: { ...prev.shoppingSheets, [sheet.date]: sheet },
    }));
    showSaved(`Belanja ${sheet.date} tersimpan`);
  };

  const handleDeleteShopping = async (date: string) => {
    setErrorBanner('');
    await apiClient.deleteShoppingSheet(date);
    setWorkspace((prev) => {
      const copy = { ...prev.shoppingSheets };
      delete copy[date];
      return { ...prev, shoppingSheets: copy };
    });
    showSaved(`Arsip ${date} dihapus`);
  };

  const handleSaveMasterPrices = async (masterPrices: WorkspaceState['masterPrices']) => {
    setErrorBanner('');
    await apiClient.saveMasterPrices(masterPrices);
    setWorkspace((prev) => ({ ...prev, masterPrices }));
    showSaved('Daftar harga tersimpan');
  };

  const handleSaveMonthlyStock = async (
    monthKey: string,
    payload: WorkspaceState['monthlyStockEnd'][string]
  ) => {
    setErrorBanner('');
    await apiClient.saveMonthlyStock(monthKey, payload);
    setWorkspace((prev) => ({
      ...prev,
      monthlyStockEnd: { ...prev.monthlyStockEnd, [monthKey]: payload },
    }));
    showSaved(`Stok Akhir ${monthKey} tersimpan`);
  };

  const handleSaveCookedStock = async (
    monthKey: string,
    payload: WorkspaceState['cookedStock'][string]
  ) => {
    setErrorBanner('');
    await apiClient.saveCookedStock(monthKey, payload);
    setWorkspace((prev) => ({
      ...prev,
      cookedStock: { ...prev.cookedStock, [monthKey]: payload },
    }));
    showSaved(`Stok Matang ${monthKey} tersimpan`);
  };

  const handleSaveStockMonitoring = async (
    date: string,
    payload: WorkspaceState['stockMonitoring'][string]
  ) => {
    setErrorBanner('');
    await apiClient.saveStockMonitoring(date, payload);
    setWorkspace((prev) => ({
      ...prev,
      stockMonitoring: { ...prev.stockMonitoring, [date]: payload },
    }));
    showSaved(`Monitoring Stok ${date} tersimpan`);
  };

  const handleSaveWasteStaff = async (
    monthKey: string,
    payload: WorkspaceState['wasteStaff'][string]
  ) => {
    setErrorBanner('');
    await apiClient.saveWasteStaff(monthKey, payload);
    setWorkspace((prev) => ({
      ...prev,
      wasteStaff: { ...prev.wasteStaff, [monthKey]: payload },
    }));
    showSaved(`Rusak & Karyawan ${monthKey} tersimpan`);
  };

  const handleSaveHpp = async (data: {
    hppRecipes?: WorkspaceState['hppRecipes'];
    naskotPackages?: WorkspaceState['naskotPackages'];
    hppConfig?: WorkspaceState['hppConfig'];
  }) => {
    setErrorBanner('');
    await apiClient.saveHpp(data);
    setWorkspace((prev) => ({
      ...prev,
      ...(data.hppRecipes ? { hppRecipes: data.hppRecipes } : {}),
      ...(data.naskotPackages ? { naskotPackages: data.naskotPackages } : {}),
      ...(data.hppConfig ? { hppConfig: data.hppConfig } : {}),
    }));
    showSaved('Data HPP tersimpan');
  };

  const handleSavePimpinan = async (next: PimpinanState) => {
    setErrorBanner('');
    await apiClient.savePimpinan(next);
    setPimpinanState(next);
    showSaved('Data Ruang Pimpinan tersimpan');
  };

  // Global Contextual Excel Export per active menu
  const handleContextualExport = useMemo(() => {
    const activeMonth = activeDate.slice(0, 7);
    const activeSheet =
      workspace.shoppingSheets[activeDate] || createEmptyShoppingSheet(activeDate);

    if (activeMenu === 'belanja_harian' || activeMenu === 'beranda' || activeMenu === 'cetak_form') {
      return () =>
        exportToExcel(`Belanja_Harian_${activeDate}`, [
          {
            name: 'Belanja Harian',
            rows: activeSheet.items.map((it) => ({
              Kategori: it.category,
              'Nama Barang': it.itemName,
              Satuan: it.unit,
              Sisa: it.remainingQty,
              Beli: it.buyQty,
              'Nominal (Rp)': it.amountRp,
            })),
          },
        ]);
    }

    if (activeMenu === 'rekap_harian') {
      return () =>
        exportToExcel(`Rekap_Harian_${activeDate}`, [
          {
            name: '11 Kategori',
            rows: SHOPPING_CATEGORIES.map((c) => ({
              Kategori: c,
              'Grup Biaya': getCostGroupForCategory(c),
              Subtotal: activeSheet.items
                .filter((i) => i.category === c)
                .reduce((s, i) => s + i.amountRp, 0),
            })),
          },
        ]);
    }

    if (activeMenu === 'monitoring_bulanan') {
      return () => {
        const monthSheets = Object.values(workspace.shoppingSheets).filter((s) =>
          s.date.startsWith(activeMonth)
        );
        const rows = workspace.masterPrices.map((mp) => {
          const rec: Record<string, string | number> = {
            Kategori: mp.category,
            'Nama Bahan': mp.name,
            Satuan: mp.unit,
          };
          let totQty = 0;
          let totRp = 0;
          monthSheets.forEach((sh) => {
            const found = sh.items.find((i) => i.itemName === mp.name);
            if (found) {
              totQty += found.buyQty;
              totRp += found.amountRp;
              rec[sh.date] = found.amountRp;
            }
          });
          rec['Total Qty'] = totQty;
          rec['Total Rp'] = totRp;
          return rec;
        });
        exportToExcel(`Monitoring_Bulanan_${activeMonth}`, [{ name: 'Monitoring', rows }]);
      };
    }

    if (activeMenu === 'stok_akhir') {
      return () => {
        const state = workspace.monthlyStockEnd[activeMonth] || createDefaultMonthlyStockEnd();
        exportToExcel(`Stok_Akhir_${activeMonth}`, [
          {
            name: 'Stok Akhir',
            rows: state.items.map((it) => ({
              Nama: it.name,
              Kategori: it.category,
              Satuan: it.unit,
              'Stok Awal': it.initialStockOverride ?? 0,
              'Pakai Target': it.targetUsage,
              'Stok Akhir Override': it.endingStockOverride ?? '',
              'Harga Efektif': it.priceOverride ?? getEffectivePrice(it.name, workspace).price,
            })),
          },
        ]);
      };
    }

    if (activeMenu === 'stok_matang') {
      return () => {
        const state = workspace.cookedStock[activeMonth] || createDefaultCookedStock();
        exportToExcel(`Stok_Matang_${activeMonth}`, [
          {
            name: 'Stok Matang',
            rows: state.rows.map((r) => ({
              Seksi: r.section,
              Item: r.name,
              Satuan: r.unit,
              'Stok Awal': r.initialStockOverride ?? 0,
              Pakai: r.usedQty,
              'Stok Akhir': r.endingStock,
              Harga: r.unitPrice,
              'Nilai Rp': r.endingStock * r.unitPrice,
              Catatan: r.notes,
            })),
          },
        ]);
      };
    }

    if (activeMenu === 'monitoring_stok') {
      return () => {
        const mon =
          workspace.stockMonitoring[activeDate] || createDefaultStockMonitoring(activeDate);
        exportToExcel(`Monitoring_Stok_${activeDate}`, [
          {
            name: 'Monitoring Stok',
            rows: mon.rows.map((r) => {
              const terpakai = r.stokAwal + r.buatQty - r.stokAkhir;
              const selisih = terpakai - r.pluSold;
              return {
                Item: r.itemName,
                Satuan: r.unit,
                'Stok Awal': r.stokAwal,
                Buat: r.buatQty,
                'Stok Akhir': r.stokAkhir,
                Terpakai: terpakai,
                'PLU Terjual': r.pluSold,
                Selisih: selisih,
                Status: Math.abs(selisih) < 0.01 ? 'Cocok' : 'Selisih',
              };
            }),
          },
        ]);
      };
    }

    if (activeMenu === 'rusak_karyawan') {
      return () => {
        const ws = workspace.wasteStaff[activeMonth] || createDefaultWasteStaff();
        exportToExcel(`Rusak_Karyawan_${activeMonth}`, [
          {
            name: 'Test Food & Rusak',
            rows: ws.dynamicRows.map((r) => ({
              Kategori: r.section,
              Item: r.itemName,
              Satuan: r.unit,
              Qty: r.qty,
              Harga: r.unitPrice,
              'Total Rp': r.qty * r.unitPrice,
              Catatan: r.notes,
            })),
          },
          {
            name: 'Bumbu Karyawan',
            rows: ws.bumbuKaryawan.map((b) => ({
              Item: b.name,
              Satuan: b.unit,
              Qty: b.qty,
              Harga: b.unitPrice,
              'Total Rp': b.qty * b.unitPrice,
            })),
          },
        ]);
      };
    }

    if (activeMenu === 'daftar_harga') {
      return () =>
        exportToExcel('Daftar_Harga_Bahan_Penyetan234', [
          {
            name: 'Daftar Harga',
            rows: workspace.masterPrices.map((m) => ({
              Nama: m.name,
              Kategori: m.category,
              Satuan: m.unit,
              'Harga Master': m.basePrice,
              Override: m.overridePrice ?? '',
              'Harga Efektif': getEffectivePrice(m.name, workspace).price,
              Porsi: m.portionYield,
              Catatan: m.notes,
            })),
          },
        ]);
    }

    if (
      activeMenu === 'hpp_sayuran' ||
      activeMenu === 'hpp_sambal_nasi' ||
      activeMenu === 'hpp_lauk'
    ) {
      const mType =
        activeMenu === 'hpp_sayuran'
          ? 'sayuran'
          : activeMenu === 'hpp_sambal_nasi'
          ? 'sambal_nasi'
          : 'lauk';
      return () =>
        exportToExcel(`HPP_${mType}`, [
          {
            name: 'HPP Resep',
            rows: workspace.hppRecipes
              .filter((r) => r.moduleType === mType)
              .map((r) => {
                const c = calculateRecipeHpp(r, workspace);
                return {
                  Kelompok: r.groupName,
                  'Nama Menu': r.recipeName,
                  'Bahan Baku': Math.round(c.rawCost),
                  '% Gas': r.gasPct,
                  'Total Batch': Math.round(c.totalBatchCost),
                  'Yield Porsi': r.yieldPortion,
                  'HPP / Porsi': Math.round(c.hppPerPortion),
                  'Harga Jual': r.sellingPrice,
                  'Food Cost %': Number(c.foodCostPct.toFixed(1)),
                };
              }),
          },
        ]);
    }

    if (activeMenu === 'hpp_naskot') {
      return () =>
        exportToExcel('HPP_Naskot_Penyetan234', [
          {
            name: 'HPP Naskot',
            rows: workspace.naskotPackages.map((p) => {
              const c = calculateNaskotHpp(p, workspace);
              return {
                Tier: p.tier,
                Paket: p.packageName,
                Protein: p.proteinType,
                Masak: p.cookMethod,
                'Total HPP': Math.round(c.totalHpp),
                'Harga Jual': p.sellingPrice,
                'Food Cost %': Number(c.foodCostPct.toFixed(1)),
                'Margin Laba': Math.round(c.marginRp),
              };
            }),
          },
        ]);
    }

    if (activeMenu === 'riwayat_harian') {
      return () =>
        exportToExcel('Riwayat_Belanja_Harian', [
          {
            name: 'Riwayat',
            rows: Object.values(workspace.shoppingSheets).map((sh) => ({
              Tanggal: sh.date,
              Modal: sh.cashCapital,
              'Total Belanja': getSheetGrandTotal(sh),
              'Sisa Modal': getSheetRemainingCapital(sh),
              'Disusun Oleh': sh.disusunOleh,
            })),
          },
        ]);
    }

    return undefined;
  }, [activeMenu, activeDate, workspace]);

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <AppShell
      user={user}
      activeMenu={activeMenu}
      onSelectMenu={handleSelectMenu}
      activeDate={activeDate}
      onChangeDate={setActiveDate}
      onExportExcel={handleContextualExport}
      onPrint={() => window.print()}
      onLogout={handleLogout}
      savingIndicator={savingText}
    >
      {errorBanner && (
        <div className="no-print mb-4 px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
          {errorBanner}
        </div>
      )}

      {loadingApp ? (
        <div className="bg-white border border-slate-300/80 rounded-xl p-8 text-center text-sm text-slate-600">
          Memuat data Penyetan 234...
        </div>
      ) : (
        <>
          {activeMenu === 'ruang_pimpinan' && user.role === 'pimpinan' && (
            <RuangPimpinanModule
              pimpinanState={pimpinanState}
              onSavePimpinan={handleSavePimpinan}
            />
          )}

          {activeMenu === 'beranda' && (
            <BerandaModule
              workspace={workspace}
              activeDate={activeDate}
              onChangeDate={setActiveDate}
              onNavigate={handleSelectMenu}
            />
          )}

          {activeMenu === 'belanja_harian' && (
            <BelanjaHarianModule
              activeDate={activeDate}
              sheet={workspace.shoppingSheets[activeDate]}
              allDates={allShoppingDates}
              onSaveSheet={handleSaveShopping}
              onChangeDate={setActiveDate}
            />
          )}

          {activeMenu === 'rekap_harian' && (
            <RekapHarianModule
              activeDate={activeDate}
              sheet={workspace.shoppingSheets[activeDate]}
            />
          )}

          {activeMenu === 'monitoring_bulanan' && (
            <MonitoringBulananModule workspace={workspace} activeDate={activeDate} />
          )}

          {activeMenu === 'stok_akhir' && (
            <StokAkhirModule
              workspace={workspace}
              activeDate={activeDate}
              onSaveMonthlyStock={handleSaveMonthlyStock}
            />
          )}

          {activeMenu === 'stok_matang' && (
            <StokMatangModule
              workspace={workspace}
              activeDate={activeDate}
              onSaveCookedStock={handleSaveCookedStock}
            />
          )}

          {activeMenu === 'monitoring_stok' && (
            <MonitoringStokModule
              workspace={workspace}
              activeDate={activeDate}
              onSaveStockMonitoring={handleSaveStockMonitoring}
            />
          )}

          {activeMenu === 'rusak_karyawan' && (
            <RusakKaryawanModule
              workspace={workspace}
              activeDate={activeDate}
              onSaveWasteStaff={handleSaveWasteStaff}
            />
          )}

          {activeMenu === 'daftar_harga' && (
            <DaftarHargaModule
              workspace={workspace}
              onSaveMasterPrices={handleSaveMasterPrices}
            />
          )}

          {activeMenu === 'hpp_sayuran' && (
            <HppSayuranModule workspace={workspace} onSaveHpp={handleSaveHpp} />
          )}

          {activeMenu === 'hpp_sambal_nasi' && (
            <HppSambalNasiModule workspace={workspace} onSaveHpp={handleSaveHpp} />
          )}

          {activeMenu === 'hpp_lauk' && (
            <HppLaukModule workspace={workspace} onSaveHpp={handleSaveHpp} />
          )}

          {activeMenu === 'hpp_naskot' && (
            <HppNaskotModule workspace={workspace} onSaveHpp={handleSaveHpp} />
          )}

          {activeMenu === 'cetak_form' && (
            <CetakFormModule
              activeDate={activeDate}
              sheet={workspace.shoppingSheets[activeDate]}
            />
          )}

          {activeMenu === 'riwayat_harian' && (
            <RiwayatHarianModule
              sheets={workspace.shoppingSheets}
              onOpenDate={(dt) => {
                setActiveDate(dt);
                setActiveMenu('belanja_harian');
              }}
              onDuplicateToToday={async (sh) => {
                const today = getTodayIso();
                await handleSaveShopping({
                  ...sh,
                  date: today,
                  items: sh.items.map((i) => ({ ...i })),
                });
                setActiveDate(today);
                setActiveMenu('belanja_harian');
              }}
              onDeleteDate={handleDeleteShopping}
            />
          )}

          {activeMenu === 'akun_terpilih' && user.role === 'admin' && (
            <AkunTerpilihModule currentUser={user} />
          )}
        </>
      )}
    </AppShell>
  );
}
