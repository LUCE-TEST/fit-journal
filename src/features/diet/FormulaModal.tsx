import React, { useEffect, useMemo, useState } from 'react';
import { Check, Edit3, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  calculateMacroTargets,
  extractSimpleMultiplier,
  validateFormulaExpression,
} from '../../lib/formula/evaluator';
import { useApp } from '../../store/AppContext';
import type { DietFormula, FormulaMode } from '../../types/domain';

interface FormulaModalProps {
  open: boolean;
  onClose: () => void;
}

export const FormulaModal: React.FC<FormulaModalProps> = ({ open, onClose }) => {
  const {
    formulas,
    profile,
    setActiveFormula,
    saveFormula,
    deleteFormula,
    showToast,
  } = useApp();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<FormulaMode>('multiplier');

  // 快捷系数输入
  const [carbsMult, setCarbsMult] = useState('2.0');
  const [proteinMult, setProteinMult] = useState('1.8');
  const [fatMult, setFatMult] = useState('0.7');

  // 自由表达式输入
  const [carbsExpr, setCarbsExpr] = useState('weight * 2.0');
  const [proteinExpr, setProteinExpr] = useState('weight * 1.8');
  const [fatExpr, setFatExpr] = useState('weight * 0.7');
  const [riceWaterRatio, setRiceWaterRatio] = useState('1.5');
  const [focusedField, setFocusedField] = useState<'carbs' | 'protein' | 'fat'>(
    'carbs'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setShowEditor(false);
      setEditingId(null);
    }
  }, [open]);

  const startCreate = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setMode('multiplier');
    setCarbsMult('2.0');
    setProteinMult('1.8');
    setFatMult('0.7');
    setCarbsExpr('weight * 2.0');
    setProteinExpr('weight * 1.8');
    setFatExpr('weight * 0.7');
    setRiceWaterRatio('1.5');
    setShowEditor(true);
  };

  const startEdit = (f: DietFormula) => {
    setEditingId(f.id);
    setName(f.name);
    setDescription(f.description);
    const cM = extractSimpleMultiplier(f.carbsExpr);
    const pM = extractSimpleMultiplier(f.proteinExpr);
    const fM = extractSimpleMultiplier(f.fatExpr);

    if (f.mode === 'multiplier' && cM !== null && pM !== null && fM !== null) {
      setMode('multiplier');
      setCarbsMult(String(cM));
      setProteinMult(String(pM));
      setFatMult(String(fM));
    } else {
      setMode('expression');
    }
    setCarbsExpr(f.carbsExpr);
    setProteinExpr(f.proteinExpr);
    setFatExpr(f.fatExpr);
    setRiceWaterRatio(String(f.riceWaterRatio ?? 1.5));
    setShowEditor(true);
  };

  const effectiveCarbsExpr =
    mode === 'multiplier' ? `weight * ${carbsMult || '0'}` : carbsExpr;
  const effectiveProteinExpr =
    mode === 'multiplier' ? `weight * ${proteinMult || '0'}` : proteinExpr;
  const effectiveFatExpr =
    mode === 'multiplier' ? `weight * ${fatMult || '0'}` : fatExpr;

  const validation = useMemo(() => {
    const w = profile.currentWeightKg;
    const c = validateFormulaExpression(effectiveCarbsExpr, w);
    const p = validateFormulaExpression(effectiveProteinExpr, w);
    const f = validateFormulaExpression(effectiveFatExpr, w);
    let preview = null;
    if (c.valid && p.valid && f.valid) {
      preview = calculateMacroTargets(
        {
          carbsExpr: effectiveCarbsExpr,
          proteinExpr: effectiveProteinExpr,
          fatExpr: effectiveFatExpr,
        },
        w
      );
    }
    return { c, p, f, preview };
  }, [
    effectiveCarbsExpr,
    effectiveFatExpr,
    effectiveProteinExpr,
    profile.currentWeightKg,
  ]);

  const insertToken = (token: string) => {
    if (focusedField === 'carbs') setCarbsExpr((prev) => `${prev}${token}`);
    if (focusedField === 'protein') setProteinExpr((prev) => `${prev}${token}`);
    if (focusedField === 'fat') setFatExpr((prev) => `${prev}${token}`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('请填写公式名称', 'error');
      return;
    }
    if (!validation.c.valid || !validation.p.valid || !validation.f.valid) {
      showToast('请先修正公式中的语法或计算错误', 'error');
      return;
    }
    setSaving(true);
    try {
      const parsedRiceRatio = Number(riceWaterRatio);
      await saveFormula(
        {
          name: name.trim(),
          description: description.trim(),
          mode,
          carbsExpr: effectiveCarbsExpr.trim(),
          proteinExpr: effectiveProteinExpr.trim(),
          fatExpr: effectiveFatExpr.trim(),
          riceWaterRatio:
            Number.isFinite(parsedRiceRatio) && parsedRiceRatio > 0
              ? Math.round(parsedRiceRatio * 100) / 100
              : 1.5,
          isPreset: false,
        },
        editingId ?? undefined
      );
      setShowEditor(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={showEditor ? (editingId ? '编辑饮食公式' : '新建饮食计算公式') : '管理饮食计算公式'}
      subtitle={`当前参考体重 ${profile.currentWeightKg} kg，支持自定义公式实时切换`}
      maxWidthClass="max-w-xl"
    >
      {!showEditor ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={startCreate}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-accent bg-accent/8 py-3 text-sm font-medium text-accent transition hover:bg-accent/15"
          >
            <Plus className="h-4 w-4" />
            创建新公式（支持自由数学公式）
          </button>

          <div className="space-y-2.5">
            {formulas.map((f) => {
              const active = f.id === profile.activeFormulaId;
              let previewText = '';
              try {
                const t = calculateMacroTargets(f, profile.currentWeightKg);
                previewText = `碳水 ${t.carbsG}g · 蛋白 ${t.proteinG}g · 脂肪 ${t.fatG}g（${t.caloriesKcal} kcal）`;
              } catch {
                previewText = '公式格式有误';
              }

              return (
                <div
                  key={f.id}
                  className={`rounded-2xl border p-4 transition ${
                    active
                      ? 'border-accent bg-accent/6'
                      : 'border-line bg-canvas/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className="flex-1 cursor-pointer"
                      onClick={() => void setActiveFormula(f.id)}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">
                          {f.name}
                        </span>
                        {active && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-white">
                            <Check className="h-3 w-3" />
                            使用中
                          </span>
                        )}
                      </div>
                      {f.description && (
                        <p className="mt-1 text-xs text-muted">
                          {f.description}
                        </p>
                      )}
                      <div className="mt-2 text-xs font-medium text-ink">
                        {previewText}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-muted">
                        <span>碳水: {f.carbsExpr}</span>
                        <span>· 蛋白: {f.proteinExpr}</span>
                        <span>· 脂肪: {f.fatExpr}</span>
                        <span className="text-carbs-strong">
                          · 蒸生米: ×{f.riceWaterRatio ?? 1.5}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {!active && (
                        <button
                          type="button"
                          onClick={() => void setActiveFormula(f.id)}
                          className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-medium text-accent ring-1 ring-line hover:bg-sunken"
                        >
                          启用
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(f)}
                        title="编辑公式"
                        className="rounded-xl p-1.5 text-muted hover:bg-white hover:text-ink"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {formulas.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void deleteFormula(f.id)}
                          title="删除公式"
                          className="rounded-xl p-1.5 text-muted hover:bg-white hover:text-protein"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                公式名称 *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：我的碳循环低脂日"
                className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                备注说明（可选）
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="例如：周中爬楼梯日适用"
                className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* 快捷系数 vs 自由数学公式切换 */}
          <div className="segmented grid w-full grid-cols-2">
            <button
              type="button"
              aria-pressed={mode === 'multiplier'}
              onClick={() => setMode('multiplier')}
            >
              每公斤体重对应克数（快捷）
            </button>
            <button
              type="button"
              aria-pressed={mode === 'expression'}
              onClick={() => {
                setMode('expression');
                if (!editingId) {
                  setCarbsExpr(`weight * ${carbsMult || '2.0'}`);
                  setProteinExpr(`weight * ${proteinMult || '1.8'}`);
                  setFatExpr(`weight * ${fatMult || '0.7'}`);
                }
              }}
            >
              自定义数学公式（进阶）
            </button>
          </div>

          {mode === 'multiplier' ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-line bg-canvas p-3">
                <label className="block text-xs font-medium text-carbs-strong">
                  碳水 (克/公斤)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={carbsMult}
                  onChange={(e) => setCarbsMult(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-carbs"
                />
              </div>
              <div className="rounded-2xl border border-line bg-canvas p-3">
                <label className="block text-xs font-medium text-protein-strong">
                  蛋白质 (克/公斤)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={proteinMult}
                  onChange={(e) => setProteinMult(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-protein"
                />
              </div>
              <div className="rounded-2xl border border-line bg-canvas p-3">
                <label className="block text-xs font-medium text-fat">
                  脂肪 (克/公斤)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={fatMult}
                  onChange={(e) => setFatMult(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-fat"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-sunken/70 px-3 py-2 text-xs text-muted">
                <span>快捷插入：</span>
                {['weight', ' + ', ' - ', ' * ', ' / ', '(', ')'].map((tk) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => insertToken(tk)}
                    className="rounded-lg border border-line bg-white px-2 py-0.5 font-mono text-ink hover:bg-canvas"
                  >
                    {tk.trim()}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 flex justify-between text-xs font-medium text-carbs">
                  <span>碳水化合物公式 (g)</span>
                  <span className="text-muted">示例: (weight * 24 - 300) * 0.4 / 4</span>
                </label>
                <input
                  type="text"
                  value={carbsExpr}
                  onFocus={() => setFocusedField('carbs')}
                  onChange={(e) => setCarbsExpr(e.target.value)}
                  className="w-full rounded-xl border border-line bg-canvas px-3 py-2 font-mono text-sm outline-none focus:border-carbs"
                />
                {!validation.c.valid && (
                  <p className="mt-1 text-xs text-protein">{validation.c.error}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-protein">
                  蛋白质公式 (g)
                </label>
                <input
                  type="text"
                  value={proteinExpr}
                  onFocus={() => setFocusedField('protein')}
                  onChange={(e) => setProteinExpr(e.target.value)}
                  className="w-full rounded-xl border border-line bg-canvas px-3 py-2 font-mono text-sm outline-none focus:border-protein"
                />
                {!validation.p.valid && (
                  <p className="mt-1 text-xs text-protein">{validation.p.error}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-fat">
                  脂肪公式 (g)
                </label>
                <input
                  type="text"
                  value={fatExpr}
                  onFocus={() => setFocusedField('fat')}
                  onChange={(e) => setFatExpr(e.target.value)}
                  className="w-full rounded-xl border border-line bg-canvas px-3 py-2 font-mono text-sm outline-none focus:border-fat"
                />
                {!validation.f.valid && (
                  <p className="mt-1 text-xs text-protein">{validation.f.error}</p>
                )}
              </div>
            </div>
          )}

          {/* 蒸米饭加水/熟重系数（仅对生米饭生效） */}
          <div className="rounded-2xl border border-carbs/30 bg-subtle p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <label className="block text-xs font-semibold text-carbs-strong">
                  🍚 蒸米饭公式系数（仅对生米饭有效，对其他食物无效）
                </label>
                <p className="mt-0.5 text-xs text-muted">
                  公式：生米饭 × {Number(riceWaterRatio) > 0 ? riceWaterRatio : '1.5'} = 需加水量 / 熟米饭重（例：100g 生米需加{' '}
                  <strong>
                    {Math.round(
                      100 *
                        (Number(riceWaterRatio) > 0
                          ? Number(riceWaterRatio)
                          : 1.5) *
                        10
                    ) / 10}
                    g
                  </strong>{' '}
                  水）
                </p>
              </div>
              <input
                type="number"
                step="0.1"
                min="0.5"
                max="5"
                value={riceWaterRatio}
                onChange={(e) => setRiceWaterRatio(e.target.value)}
                aria-label="蒸米饭系数"
                className="w-24 rounded-xl border border-carbs/40 bg-white px-3 py-1.5 text-sm font-semibold text-ink outline-none focus:border-carbs"
              />
            </div>
          </div>

          {/* 实时试算预览卡 */}
          <div className="rounded-2xl border border-line bg-sunken/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              按当前体重 {profile.currentWeightKg} kg 实时试算：
            </div>
            {validation.preview ? (
              <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl bg-white py-2">
                  <div className="text-xs text-muted">总热量</div>
                  <div className="text-sm font-semibold text-ink">
                    {validation.preview.caloriesKcal} kcal
                  </div>
                </div>
                <div className="rounded-xl bg-white py-2">
                  <div className="text-xs text-carbs">碳水</div>
                  <div className="text-sm font-semibold text-ink">
                    {validation.preview.carbsG} g
                  </div>
                </div>
                <div className="rounded-xl bg-white py-2">
                  <div className="text-xs text-protein">蛋白质</div>
                  <div className="text-sm font-semibold text-ink">
                    {validation.preview.proteinG} g
                  </div>
                </div>
                <div className="rounded-xl bg-white py-2">
                  <div className="text-xs text-fat">脂肪</div>
                  <div className="text-sm font-semibold text-ink">
                    {validation.preview.fatG} g
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-1 text-xs text-protein">
                存在语法或参数错误，请修正后查看试算结果
              </p>
            )}
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="flex-1 rounded-xl border border-line bg-white py-2.5 text-sm font-medium text-muted hover:bg-canvas"
            >
              返回列表
            </button>
            <button
              type="submit"
              disabled={saving || !validation.preview}
              className="flex-1 rounded-xl bg-accent py-2.5 text-sm font-medium text-white transition hover:bg-accent-strong disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存并使用'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
