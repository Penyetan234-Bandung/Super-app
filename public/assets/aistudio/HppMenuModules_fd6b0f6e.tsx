import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Save, Trash2 } from 'lucide-react';
import {
  HppConfig,
  HppNaskotPackage,
  HppRecipe,
  WorkspaceState,
} from '../types';
import {
  calculateAvgSambalHpp,
  calculateLalapanTotalPerPortion,
  calculateNaskotHpp,
  calculateRecipeHpp,
  formatNumber,
  formatRp,
  getEffectivePrice,
} from '../utils/calculations';

interface HppSharedProps {
  workspace: WorkspaceState;
  onSaveHpp: (data: {
    hppRecipes?: HppRecipe[];
    naskotPackages?: HppNaskotPackage[];
    hppConfig?: HppConfig;
  }) => Promise<void>;
}

const RecipeGroupTable: React.FC<{
  moduleType: HppRecipe['moduleType'];
  groups: string[];
  title: string;
  subtitle: string;
  workspace: WorkspaceState;
  recipes: HppRecipe[];
  onChangeRecipes: (next: HppRecipe[]) => void;
  onSave: () => Promise<void>;
  saving: boolean;
}> = ({
  moduleType,
  groups,
  title,
  subtitle,
  workspace,
  recipes,
  onChangeRecipes,
  onSave,
  saving,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newGroup, setNewGroup] = useState(groups[0]);
  const [newName, setNewName] = useState('');
  const [newYield, setNewYield] = useState(4);
  const [newGas, setNewGas] = useState(5);
  const [newSellPrice, setNewSellPrice] = useState(12000);

  const moduleRecipes = recipes.filter((r) => r.moduleType === moduleType);

  const updateRecipe = (id: string, patch: Partial<HppRecipe>) => {
    onChangeRecipes(recipes.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleAddRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const firstMaster = workspace.masterPrices[0];
    const created: HppRecipe = {
      id: `${moduleType}_${Date.now()}`,
      moduleType,
      groupName: newGroup,
      recipeName: newName.trim(),
      gasPct: newGas,
      yieldPortion: Math.max(newYield, 1),
      sellingPrice: newSellPrice,
      isCustom: true,
      ingredients: firstMaster
        ? [{ itemName: firstMaster.name, qty: 1, unit: firstMaster.unit }]
        : [],
    };
    onChangeRecipes([...recipes, created]);
    setExpandedId(created.id);
    setNewName('');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-300/80 rounded-xl shadow-xs p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">{title}</h1>
          <p className="text-xs text-slate-600">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Resep HPP'}</span>
        </button>
      </div>

      {groups.map((grp) => {
        const grpRecipes = moduleRecipes.filter((r) => r.groupName === grp);
        return (
          <div
            key={grp}
            className="bg-white border border-slate-300/80 rounded-xl shadow-xs overflow-hidden"
          >
            <div className="bg-[#1e293b] text-white px-4 py-2.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold">{grp}</h2>
              <span className="text-xs text-slate-300">{grpRecipes.length} menu</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="sticky left-0 z-10 bg-slate-100 text-left px-3 py-2 font-semibold min-w-[210px] border-r border-slate-200">
                      Nama Resep Menu
                    </th>
                    <th className="text-right px-2.5 py-2 font-semibold">Bahan Baku</th>
                    <th className="text-right px-2.5 py-2 font-semibold">% Gas</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Total Batch</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Yield Porsi</th>
                    <th className="text-right px-2.5 py-2 font-semibold">HPP / Porsi</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Harga Jual</th>
                    <th className="text-right px-3 py-2 font-semibold">Food Cost %</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {grpRecipes.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-4 text-center text-slate-500">
                        Belum ada resep di kelompok {grp}.
                      </td>
                    </tr>
                  ) : (
                    grpRecipes.map((rec, idx) => {
                      const calc = calculateRecipeHpp(rec, workspace);
                      const isExpanded = expandedId === rec.id;
                      return (
                        <React.Fragment key={rec.id}>
                          <tr
                            className={`border-b border-slate-100 hover:bg-blue-50/50 ${
                              idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                            }`}
                          >
                            <td
                              className={`sticky left-0 z-10 px-3 py-2 font-medium text-slate-900 border-r border-slate-200 ${
                                idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                                className="inline-flex items-center gap-1.5 text-left font-semibold hover:text-blue-700 cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{rec.recipeName}</span>
                              </button>
                            </td>
                            <td className="px-2.5 py-2 text-right font-num text-slate-700">
                              {formatRp(calc.rawCost)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right">
                              <input
                                type="number"
                                step="0.5"
                                value={rec.gasPct}
                                onChange={(e) =>
                                  updateRecipe(rec.id, { gasPct: parseFloat(e.target.value) || 0 })
                                }
                                className="w-16 px-1.5 py-1 text-right font-num border border-slate-200 rounded bg-white"
                              />
                            </td>
                            <td className="px-2.5 py-2 text-right font-num text-slate-800">
                              {formatRp(calc.totalBatchCost)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right">
                              <input
                                type="number"
                                step="0.5"
                                min="0.5"
                                value={rec.yieldPortion}
                                onChange={(e) =>
                                  updateRecipe(rec.id, {
                                    yieldPortion: Math.max(parseFloat(e.target.value) || 1, 0.5),
                                  })
                                }
                                className="w-16 px-1.5 py-1 text-right font-num border border-slate-200 rounded bg-white"
                              />
                            </td>
                            <td className="px-2.5 py-2 text-right font-num font-bold text-slate-900">
                              {formatRp(calc.hppPerPortion)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right">
                              <input
                                type="number"
                                step="500"
                                value={rec.sellingPrice}
                                onChange={(e) =>
                                  updateRecipe(rec.id, {
                                    sellingPrice: parseFloat(e.target.value) || 0,
                                  })
                                }
                                className="w-24 px-2 py-1 text-right font-num border border-slate-200 rounded bg-white"
                              />
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-num font-bold ${
                                calc.foodCostPct > 45
                                  ? 'text-red-700'
                                  : calc.foodCostPct > 35
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {rec.sellingPrice > 0 ? `${formatNumber(calc.foodCostPct, 1)}%` : '-'}
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              {rec.isCustom && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeRecipes(recipes.filter((r) => r.id !== rec.id))
                                  }
                                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/90 border-b border-slate-200">
                              <td colSpan={9} className="p-3">
                                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-800">
                                      Komposisi Bahan — {rec.recipeName}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const def = workspace.masterPrices[0];
                                        updateRecipe(rec.id, {
                                          ingredients: [
                                            ...rec.ingredients,
                                            {
                                              itemName: def ? def.name : 'Cabai Rawit Merah',
                                              qty: 0.1,
                                              unit: def ? def.unit : 'kg',
                                            },
                                          ],
                                        });
                                      }}
                                      className="text-xs px-2.5 py-1 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                                    >
                                      + Tambah Bahan
                                    </button>
                                  </div>
                                  <table className="w-full text-xs">
                                    <thead className="bg-slate-100 text-slate-600">
                                      <tr>
                                        <th className="text-left px-2 py-1.5">Bahan (Dari Daftar Harga)</th>
                                        <th className="text-right px-2 py-1.5">Qty</th>
                                        <th className="text-left px-2 py-1.5">Sat</th>
                                        <th className="text-right px-2 py-1.5">Harga Satuan</th>
                                        <th className="text-right px-2 py-1.5">Subtotal</th>
                                        <th className="w-8" />
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {rec.ingredients.map((ing, iIdx) => {
                                        const eff = getEffectivePrice(ing.itemName, workspace);
                                        const unitPrice = ing.priceOverride ?? eff.price;
                                        return (
                                          <tr key={iIdx} className="border-t border-slate-100">
                                            <td className="px-2 py-1.5">
                                              <select
                                                value={ing.itemName}
                                                onChange={(e) => {
                                                  const chosen = workspace.masterPrices.find(
                                                    (m) => m.name === e.target.value
                                                  );
                                                  const nextIngs = [...rec.ingredients];
                                                  nextIngs[iIdx] = {
                                                    ...ing,
                                                    itemName: e.target.value,
                                                    unit: chosen ? chosen.unit : ing.unit,
                                                  };
                                                  updateRecipe(rec.id, { ingredients: nextIngs });
                                                }}
                                                className="w-full px-2 py-1 border border-slate-200 rounded bg-white"
                                              >
                                                {workspace.masterPrices.map((m) => (
                                                  <option key={m.itemKey} value={m.name}>
                                                    {m.name}
                                                  </option>
                                                ))}
                                              </select>
                                            </td>
                                            <td className="px-2 py-1.5 text-right">
                                              <input
                                                type="number"
                                                step="0.01"
                                                value={ing.qty}
                                                onChange={(e) => {
                                                  const nextIngs = [...rec.ingredients];
                                                  nextIngs[iIdx] = {
                                                    ...ing,
                                                    qty: parseFloat(e.target.value) || 0,
                                                  };
                                                  updateRecipe(rec.id, { ingredients: nextIngs });
                                                }}
                                                className="w-20 px-2 py-1 text-right font-num border border-slate-200 rounded"
                                              />
                                            </td>
                                            <td className="px-2 py-1.5 text-slate-600">{ing.unit}</td>
                                            <td className="px-2 py-1.5 text-right font-num text-slate-700">
                                              {formatRp(unitPrice)}
                                            </td>
                                            <td className="px-2 py-1.5 text-right font-num font-semibold text-slate-900">
                                              {formatRp(unitPrice * ing.qty)}
                                            </td>
                                            <td className="px-2 py-1.5 text-center">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateRecipe(rec.id, {
                                                    ingredients: rec.ingredients.filter(
                                                      (_, x) => x !== iIdx
                                                    ),
                                                  })
                                                }
                                                className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {/* Tambah Resep Custom */}
      <form
        onSubmit={handleAddRecipe}
        className="bg-white border border-slate-300/80 rounded-xl shadow-xs p-4 flex flex-wrap items-end gap-3"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Kelompok</label>
          <select
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
          >
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Resep Custom
          </label>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Mis. Tumis Toge Teri"
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="w-24">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Yield Porsi</label>
          <input
            type="number"
            step="0.5"
            value={newYield}
            onChange={(e) => setNewYield(parseFloat(e.target.value) || 1)}
            className="w-full px-2.5 py-2 text-xs font-num bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="w-20">
          <label className="block text-xs font-semibold text-slate-700 mb-1">% Gas</label>
          <input
            type="number"
            step="0.5"
            value={newGas}
            onChange={(e) => setNewGas(parseFloat(e.target.value) || 0)}
            className="w-full px-2.5 py-2 text-xs font-num bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="w-28">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Harga Jual</label>
          <input
            type="number"
            step="500"
            value={newSellPrice}
            onChange={(e) => setNewSellPrice(parseFloat(e.target.value) || 0)}
            className="w-full px-2.5 py-2 text-xs font-num bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Resep</span>
        </button>
      </form>
    </div>
  );
};

// 11. HPP SAYURAN
export const HppSayuranModule: React.FC<HppSharedProps> = ({ workspace, onSaveHpp }) => {
  const [recipes, setRecipes] = useState(workspace.hppRecipes);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => setRecipes(workspace.hppRecipes), [workspace.hppRecipes]);

  return (
    <RecipeGroupTable
      moduleType="sayuran"
      groups={['Sayur & Tumis', 'Pepes & Bumbu', 'Goreng & Bakar', 'Balado & Capcay']}
      title="HPP Sayuran"
      subtitle="Klik nama resep untuk mengedit komposisi bahan. Harga ditarik otomatis dari Daftar Harga / Belanja Terbaru."
      workspace={{ ...workspace, hppRecipes: recipes }}
      recipes={recipes}
      onChangeRecipes={setRecipes}
      saving={saving}
      onSave={async () => {
        setSaving(true);
        try {
          await onSaveHpp({ hppRecipes: recipes });
        } finally {
          setSaving(false);
        }
      }}
    />
  );
};

// 12. HPP SAMBAL & NASI
export const HppSambalNasiModule: React.FC<HppSharedProps> = ({ workspace, onSaveHpp }) => {
  const [recipes, setRecipes] = useState(workspace.hppRecipes);
  const [config, setConfig] = useState(workspace.hppConfig);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    setRecipes(workspace.hppRecipes);
    setConfig(workspace.hppConfig);
  }, [workspace.hppRecipes, workspace.hppConfig]);

  const tempWorkspace: WorkspaceState = {
    ...workspace,
    hppRecipes: recipes,
    hppConfig: config,
  };

  const lalapanTotal = calculateLalapanTotalPerPortion(config, tempWorkspace);
  const avgSambalHpp = calculateAvgSambalHpp(tempWorkspace);

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await onSaveHpp({ hppRecipes: recipes, hppConfig: config });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <RecipeGroupTable
        moduleType="sambal_nasi"
        groups={['Sambal Ulek', 'Sambal Padang & Dadak', 'Sambal Pelengkap', 'Nasi']}
        title="HPP Sambal & Nasi"
        subtitle="Termasuk kalkulasi komponen Lalapan dan rata-rata HPP Sambal untuk paket Nasi Kotak."
        workspace={tempWorkspace}
        recipes={recipes}
        onChangeRecipes={setRecipes}
        saving={saving}
        onSave={handleSaveAll}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-300/80 rounded-xl shadow-xs overflow-hidden">
          <div className="bg-[#1e293b] text-white px-4 py-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Komponen Lalapan (Per Porsi)</h2>
            <span className="text-xs font-num font-bold text-amber-300">
              {formatRp(lalapanTotal)} / porsi
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Komponen</th>
                  <th className="text-right px-2.5 py-2 font-semibold">Harga / Unit</th>
                  <th className="text-right px-2.5 py-2 font-semibold">1 Unit = X Porsi</th>
                  <th className="text-right px-3 py-2 font-semibold">HPP / Porsi</th>
                </tr>
              </thead>
              <tbody>
                {config.lalapan.map((item, idx) => {
                  const unitPrice = getEffectivePrice(item.itemName, tempWorkspace).price;
                  const perPortion =
                    item.portionsPerUnit > 0 ? unitPrice / item.portionsPerUnit : 0;
                  return (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-900">{item.name}</td>
                      <td className="px-2.5 py-2 text-right font-num text-slate-700">
                        {formatRp(unitPrice)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        <input
                          type="number"
                          step="1"
                          min="1"
                          value={item.portionsPerUnit}
                          onChange={(e) => {
                            const nextL = [...config.lalapan];
                            nextL[idx] = {
                              ...item,
                              portionsPerUnit: Math.max(parseFloat(e.target.value) || 1, 1),
                            };
                            setConfig({ ...config, lalapan: nextL });
                          }}
                          className="w-20 px-2 py-1 text-right font-num border border-slate-200 rounded"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-num font-semibold text-slate-900">
                        {formatRp(perPortion)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-800 text-white font-semibold">
                  <td colSpan={3} className="px-3 py-2 text-right">
                    Total HPP Lalapan / Porsi
                  </td>
                  <td className="px-3 py-2 text-right font-num text-amber-300">
                    {formatRp(lalapanTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 rounded-xl shadow-xs overflow-hidden">
          <div className="bg-[#1e293b] text-white px-4 py-3">
            <h2 className="text-sm font-semibold">Rata-rata HPP Sambal (Acuan Naskot)</h2>
          </div>
          <div className="p-4 space-y-4 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-200">
              <span className="text-slate-600">Rata-rata Otomatis Resep Sambal</span>
              <span className="font-num font-bold text-sm text-slate-900">
                {formatRp(
                  calculateAvgSambalHpp({
                    ...tempWorkspace,
                    hppConfig: { ...config, avgSambalOverride: null },
                  })
                )}
              </span>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Override Rata-rata HPP Sambal (Opsional)
              </label>
              <input
                type="number"
                step="50"
                placeholder="Kosongkan untuk hitung otomatis"
                value={config.avgSambalOverride ?? ''}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    avgSambalOverride:
                      e.target.value === '' ? null : parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full px-3 py-2 font-num bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="p-3 rounded-lg bg-slate-900 text-white flex items-center justify-between">
              <span className="font-semibold">Rata-rata HPP Sambal Aktif</span>
              <span className="font-num font-bold text-base text-amber-300">
                {formatRp(avgSambalHpp)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="w-full py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan Sambal & Lalapan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 13. HPP LAUK
export const HppLaukModule: React.FC<HppSharedProps> = ({ workspace, onSaveHpp }) => {
  const [recipes, setRecipes] = useState(workspace.hppRecipes);
  const [config, setConfig] = useState(workspace.hppConfig);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    setRecipes(workspace.hppRecipes);
    setConfig(workspace.hppConfig);
  }, [workspace.hppRecipes, workspace.hppConfig]);

  const tempWorkspace: WorkspaceState = {
    ...workspace,
    hppRecipes: recipes,
    hppConfig: config,
  };

  const batchSummaryIds = [
    'lauk_pejantan_bakar',
    'lauk_pejantan_goreng',
    'lauk_boiler_bakar',
    'lauk_boiler_goreng',
  ];

  const batchRows = useMemo(() => {
    return batchSummaryIds
      .map((id) => recipes.find((r) => r.id === id))
      .filter((r): r is HppRecipe => Boolean(r))
      .map((r) => {
        const calc = calculateRecipeHpp(r, tempWorkspace);
        const isBakar = r.recipeName.toLowerCase().includes('bakar');
        const olesCost = isBakar ? config.olesBakarCostPerPortion : config.olesGorengCostPerPortion;
        const totalWithOles = calc.hppPerPortion + olesCost;
        const fcPct = r.sellingPrice > 0 ? (totalWithOles / r.sellingPrice) * 100 : 0;
        return { r, calc, olesCost, totalWithOles, fcPct };
      });
  }, [recipes, tempWorkspace, config]);

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await onSaveHpp({ hppRecipes: recipes, hppConfig: config });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <RecipeGroupTable
        moduleType="lauk"
        groups={[
          'Ayam Rebusan',
          'Ayam & Bebek',
          'Ikan & Seafood',
          'Jeroan & Daging',
          'Tahu Tempe Telur',
          'Bumbu Lauk',
        ]}
        title="HPP Lauk & Bumbu"
        subtitle="Analisis biaya pokok lauk utama, biaya oles bakar/goreng per porsi, dan perbandingan batch Ayam Pejantan vs Boiler."
        workspace={tempWorkspace}
        recipes={recipes}
        onChangeRecipes={setRecipes}
        saving={saving}
        onSave={handleSaveAll}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-300/80 rounded-xl shadow-xs overflow-hidden">
          <div className="bg-[#1e293b] text-white px-4 py-3">
            <h2 className="text-sm font-semibold">Biaya Oles Bakar / Goreng per Porsi</h2>
          </div>
          <div className="p-4 space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Biaya Oles Bakar / Porsi (Rp)
              </label>
              <input
                type="number"
                step="50"
                value={config.olesBakarCostPerPortion}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    olesBakarCostPerPortion: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full px-3 py-2 font-num bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Biaya Bumbu Goreng / Porsi (Rp)
              </label>
              <input
                type="number"
                step="50"
                value={config.olesGorengCostPerPortion}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    olesGorengCostPerPortion: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full px-3 py-2 font-num bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="w-full py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white font-semibold cursor-pointer"
            >
              Simpan Biaya Oles
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-300/80 rounded-xl shadow-xs overflow-hidden">
          <div className="bg-[#1e293b] text-white px-4 py-3">
            <h2 className="text-sm font-semibold">
              Ringkasan Perbandingan Batch Ayam (Pejantan vs Boiler · Bakar vs Goreng)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2.5 font-semibold">Varian Batch</th>
                  <th className="text-right px-2.5 py-2.5 font-semibold">HPP Resep</th>
                  <th className="text-right px-2.5 py-2.5 font-semibold">Oles/Goreng</th>
                  <th className="text-right px-2.5 py-2.5 font-semibold">Total HPP</th>
                  <th className="text-right px-2.5 py-2.5 font-semibold">Harga Jual</th>
                  <th className="text-right px-3 py-2.5 font-semibold">Food Cost %</th>
                </tr>
              </thead>
              <tbody>
                {batchRows.map(({ r, calc, olesCost, totalWithOles, fcPct }, idx) => (
                  <tr
                    key={r.id}
                    className={`border-b border-slate-100 ${
                      idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                    }`}
                  >
                    <td className="px-3 py-2 font-semibold text-slate-900">{r.recipeName}</td>
                    <td className="px-2.5 py-2 text-right font-num">{formatRp(calc.hppPerPortion)}</td>
                    <td className="px-2.5 py-2 text-right font-num">{formatRp(olesCost)}</td>
                    <td className="px-2.5 py-2 text-right font-num font-bold text-slate-900">
                      {formatRp(totalWithOles)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-num">{formatRp(r.sellingPrice)}</td>
                    <td
                      className={`px-3 py-2 text-right font-num font-bold ${
                        fcPct > 45 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatNumber(fcPct, 1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

// 14. HPP NASKOT
export const HppNaskotModule: React.FC<HppSharedProps> = ({ workspace, onSaveHpp }) => {
  const [packages, setPackages] = useState<HppNaskotPackage[]>(workspace.naskotPackages);
  const [newName, setNewName] = useState('');
  const [newTier, setNewTier] = useState<'reguler' | 'hemat'>('reguler');
  const [newProtein, setNewProtein] = useState('Ayam Pejantan');
  const [newMethod, setNewMethod] = useState('Bakar');
  const [newSellPrice, setNewSellPrice] = useState(30000);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => setPackages(workspace.naskotPackages), [workspace.naskotPackages]);

  const sayurOptions = workspace.hppRecipes.filter((r) => r.moduleType === 'sayuran');
  const laukOptions = workspace.hppRecipes.filter((r) => r.moduleType === 'lauk');

  const updatePkg = (id: string, patch: Partial<HppNaskotPackage>) => {
    setPackages(packages.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSave = async (next: HppNaskotPackage[] = packages) => {
    setSaving(true);
    try {
      await onSaveHpp({ naskotPackages: next });
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created: HppNaskotPackage = {
      id: `naskot_${Date.now()}`,
      tier: newTier,
      packageName: newName.trim(),
      proteinType: newProtein,
      cookMethod: newMethod,
      sayurRecipeId: sayurOptions[0]?.id || null,
      laukRecipeId: laukOptions[0]?.id || null,
      sambalOverride: null,
      lalapanOverride: null,
      operationalPct: 10,
      sellingPrice: newSellPrice,
      extraCost: newTier === 'reguler' ? 1800 : 1200,
      notes: '',
    };
    const next = [...packages, created];
    setPackages(next);
    setNewName('');
    await handleSave(next);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-300/80 rounded-xl shadow-xs p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">HPP Naskot (Nasi Kotak Reguler & Hemat)</h1>
          <p className="text-xs text-slate-600">
            Menarik otomatis komponen HPP Sayuran, HPP Lauk, HPP Sambal, HPP Nasi, dan Lalapan + % Operasional.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Paket Naskot'}</span>
        </button>
      </div>

      {(['reguler', 'hemat'] as const).map((tier) => {
        const tierPackages = packages.filter((p) => p.tier === tier);
        return (
          <div
            key={tier}
            className="bg-white border border-slate-300/80 rounded-xl shadow-xs overflow-hidden"
          >
            <div className="bg-[#1e293b] text-white px-4 py-2.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {tier === 'reguler' ? 'Paket Naskot Reguler' : 'Paket Naskot Hemat'}
              </h2>
              <span className="text-xs text-slate-300">{tierPackages.length} paket</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="sticky left-0 z-10 bg-slate-100 text-left px-3 py-2.5 font-semibold min-w-[200px] border-r border-slate-200">
                      Nama Paket
                    </th>
                    <th className="text-left px-2 py-2.5 font-semibold">Sayur</th>
                    <th className="text-left px-2 py-2.5 font-semibold">Lauk</th>
                    <th className="text-right px-2 py-2.5 font-semibold">Nasi+Sbl+Llp</th>
                    <th className="text-right px-2 py-2.5 font-semibold">Dus/Extra</th>
                    <th className="text-right px-2 py-2.5 font-semibold">% Ops</th>
                    <th className="text-right px-2 py-2.5 font-semibold">Total HPP</th>
                    <th className="text-right px-2 py-2.5 font-semibold">Harga Jual</th>
                    <th className="text-right px-2 py-2.5 font-semibold">Food Cost</th>
                    <th className="text-right px-3 py-2.5 font-semibold">Margin Laba</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {tierPackages.map((pkg, idx) => {
                    const calc = calculateNaskotHpp(pkg, workspace);
                    return (
                      <tr
                        key={pkg.id}
                        className={`border-b border-slate-100 hover:bg-blue-50/50 ${
                          idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                        }`}
                      >
                        <td
                          className={`sticky left-0 z-10 px-3 py-2 font-semibold text-slate-900 border-r border-slate-200 ${
                            idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                          }`}
                        >
                          <div>{pkg.packageName}</div>
                          <div className="text-[11px] font-normal text-slate-500">
                            {pkg.proteinType} · {pkg.cookMethod}
                          </div>
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={pkg.sayurRecipeId || ''}
                            onChange={(e) =>
                              updatePkg(pkg.id, { sayurRecipeId: e.target.value || null })
                            }
                            className="w-36 px-1.5 py-1 border border-slate-200 rounded bg-white"
                          >
                            {sayurOptions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.recipeName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={pkg.laukRecipeId || ''}
                            onChange={(e) =>
                              updatePkg(pkg.id, { laukRecipeId: e.target.value || null })
                            }
                            className="w-40 px-1.5 py-1 border border-slate-200 rounded bg-white"
                          >
                            {laukOptions.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.recipeName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2 text-right font-num text-slate-700">
                          {formatRp(calc.nasiHpp + calc.sambalHpp + calc.lalapanHpp)}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            step="100"
                            value={pkg.extraCost}
                            onChange={(e) =>
                              updatePkg(pkg.id, { extraCost: parseFloat(e.target.value) || 0 })
                            }
                            className="w-20 px-1.5 py-1 text-right font-num border border-slate-200 rounded bg-white"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            step="0.5"
                            value={pkg.operationalPct}
                            onChange={(e) =>
                              updatePkg(pkg.id, {
                                operationalPct: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="w-16 px-1.5 py-1 text-right font-num border border-slate-200 rounded bg-white"
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-num font-bold text-slate-900">
                          {formatRp(calc.totalHpp)}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            step="500"
                            value={pkg.sellingPrice}
                            onChange={(e) =>
                              updatePkg(pkg.id, { sellingPrice: parseFloat(e.target.value) || 0 })
                            }
                            className="w-24 px-2 py-1 text-right font-num font-semibold border border-slate-200 rounded bg-white"
                          />
                        </td>
                        <td
                          className={`px-2 py-2 text-right font-num font-bold ${
                            calc.foodCostPct > 45 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatNumber(calc.foodCostPct, 1)}%
                        </td>
                        <td className="px-3 py-2 text-right font-num font-bold text-blue-700">
                          {formatRp(calc.marginRp)}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => setPackages(packages.filter((p) => p.id !== pkg.id))}
                            className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      <form
        onSubmit={handleAdd}
        className="bg-white border border-slate-300/80 rounded-xl shadow-xs p-4 flex flex-wrap items-end gap-3"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tier</label>
          <select
            value={newTier}
            onChange={(e) => setNewTier(e.target.value as 'reguler' | 'hemat')}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
          >
            <option value="reguler">Reguler</option>
            <option value="hemat">Hemat</option>
          </select>
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Paket Naskot</label>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Mis. Naskot Reguler Bebek Bakar"
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="w-36">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Protein</label>
          <input
            type="text"
            value={newProtein}
            onChange={(e) => setNewProtein(e.target.value)}
            className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="w-28">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Cara Masak</label>
          <input
            type="text"
            value={newMethod}
            onChange={(e) => setNewMethod(e.target.value)}
            className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="w-28">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Harga Jual</label>
          <input
            type="number"
            step="500"
            value={newSellPrice}
            onChange={(e) => setNewSellPrice(parseFloat(e.target.value) || 0)}
            className="w-full px-2.5 py-2 text-xs font-num bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Paket</span>
        </button>
      </form>
    </div>
  );
};
