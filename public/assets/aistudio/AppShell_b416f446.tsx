import React, { useState } from 'react';
import {
  Archive,
  BarChart3,
  Boxes,
  Calculator,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crown,
  FileSpreadsheet,
  Flame,
  Home,
  LogOut,
  Menu,
  PackageCheck,
  Printer,
  ShoppingCart,
  Soup,
  Tag,
  UserCog,
  Utensils,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { AuthUser, MenuId } from '../types';

export interface NavGroup {
  label: string;
  items: {
    id: MenuId;
    label: string;
    icon: React.FC<{ className?: string }>;
    roles?: AuthUser['role'][];
  }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Khusus Pimpinan',
    items: [
      { id: 'ruang_pimpinan', label: 'Ruang Pimpinan', icon: Crown, roles: ['pimpinan'] },
    ],
  },
  {
    label: 'Harian',
    items: [
      { id: 'beranda', label: 'Beranda', icon: Home },
      { id: 'belanja_harian', label: 'Belanja Harian', icon: ShoppingCart },
      { id: 'rekap_harian', label: 'Rekap Harian', icon: BarChart3 },
    ],
  },
  {
    label: 'Stok & Harga',
    items: [
      { id: 'monitoring_bulanan', label: 'Monitoring Bulanan', icon: CalendarDays },
      { id: 'stok_akhir', label: 'Stok Akhir', icon: Boxes },
      { id: 'stok_matang', label: 'Stok Matang', icon: Flame },
      { id: 'monitoring_stok', label: 'Monitoring Stok', icon: ClipboardCheck },
      { id: 'rusak_karyawan', label: 'Rusak & Karyawan', icon: Utensils },
      { id: 'daftar_harga', label: 'Daftar Harga', icon: Tag },
    ],
  },
  {
    label: 'HPP Menu',
    items: [
      { id: 'hpp_sayuran', label: 'HPP Sayuran', icon: Soup },
      { id: 'hpp_sambal_nasi', label: 'HPP Sambal & Nasi', icon: Calculator },
      { id: 'hpp_lauk', label: 'HPP Lauk', icon: UtensilsCrossed },
      { id: 'hpp_naskot', label: 'HPP Naskot', icon: PackageCheck },
    ],
  },
  {
    label: 'Cetak & Arsip',
    items: [
      { id: 'cetak_form', label: 'Cetak Form', icon: Printer },
      { id: 'riwayat_harian', label: 'Riwayat Harian', icon: Archive },
      { id: 'akun_terpilih', label: 'Akun Terpilih', icon: UserCog, roles: ['admin'] },
    ],
  },
];

interface AppShellProps {
  user: AuthUser;
  activeMenu: MenuId;
  onSelectMenu: (menu: MenuId) => void;
  activeDate: string;
  onChangeDate: (date: string) => void;
  onExportExcel?: () => void;
  onPrint: () => void;
  onLogout: () => void;
  savingIndicator?: string;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  user,
  activeMenu,
  onSelectMenu,
  activeDate,
  onChangeDate,
  onExportExcel,
  onPrint,
  onLogout,
  savingIndicator,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((it) => !it.roles || it.roles.includes(user.role)),
  })).filter((g) => g.items.length > 0);

  let activeGroupName = 'Harian';
  let activeMenuName = 'Beranda';
  for (const g of visibleGroups) {
    const found = g.items.find((i) => i.id === activeMenu);
    if (found) {
      activeGroupName = g.label;
      activeMenuName = found.label;
      break;
    }
  }

  const roleLabel =
    user.role === 'pimpinan' ? 'Pimpinan' : user.role === 'admin' ? 'Admin' : 'Operator';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0f172a] text-slate-200 select-none">
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-800 shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
              <UtensilsCrossed className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">Penyetan 234</div>
              <div className="text-[11px] text-slate-400 truncate">Super App Restoran</div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? 'Buka Sidebar' : 'Lipat Sidebar'}
          className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {visibleGroups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-slate-400">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeMenu;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectMenu(item.id);
                      setMobileOpen(false);
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    } ${collapsed ? 'justify-center' : ''}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800 shrink-0">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {roleLabel} · {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar"
              className="p-2 rounded-lg text-slate-400 hover:text-red-300 hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onLogout}
            title="Keluar"
            className="w-full flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-red-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#e8eef5] text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-300/80 px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka Menu"
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
                <span className="truncate">{activeGroupName}</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-slate-900 truncate">{activeMenuName}</span>
              </div>
              {savingIndicator && (
                <div className="text-[11px] text-emerald-700 font-medium truncate">
                  {savingIndicator}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-300/80 rounded-lg px-2.5 py-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-slate-600 hidden sm:block" />
              <input
                type="date"
                aria-label="Tanggal Aktif"
                value={activeDate}
                onChange={(e) => e.target.value && onChangeDate(e.target.value)}
                className="bg-transparent text-xs font-num font-semibold text-slate-800 focus:outline-none"
              />
            </div>

            {onExportExcel && (
              <button
                type="button"
                onClick={onExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export Excel</span>
              </button>
            )}

            <button
              type="button"
              onClick={onPrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cetak</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 print-only-full">{children}</main>
      </div>
    </div>
  );
};
