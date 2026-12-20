import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  RotateCw,
  Settings2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { inferFoodCategory } from '../../lib/diet/foodCategory';
import {
  preprocessNutritionImage,
  readFileAsDataUrl,
} from '../../lib/ocr/imagePreprocess';
import { parseNutritionLabel } from '../../lib/ocr/nutritionParser';
import { recognizeNutritionText } from '../../lib/ocr/ocrEngine';
import {
  getVisionConfig,
  recognizeNutritionViaVision,
  saveVisionConfig,
  type VisionConfigStatus,
  type VisionProviderId,
} from '../../services/selfHostedClient';
import { useApp } from '../../store/AppContext';
import {
  FOOD_CATEGORY_LABELS,
  type FoodBasisType,
  type FoodCategory,
  type FoodItem,
} from '../../types/domain';

interface OcrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (food: FoodItem) => void;
}

const PROVIDER_PRESETS: Record<
  VisionProviderId,
  { label: string; baseUrl: string; model: string; hint: string }
> = {
  dashscope: {
    label: '阿里云百炼 · 通义千问 VL',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen3-vl-plus',
    hint: '登录阿里云百炼控制台 (bailian.console.aliyun.com) → API-KEY 管理 → 创建密钥（新用户自带免费额度）',
  },
  zhipu: {
    label: '智谱 · GLM-4V-Flash（免费）',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4v-flash',
    hint: '登录智谱开放平台 (bigmodel.cn) → API 密钥 → 复制 Key，glm-4v-flash 模型完全免费',
  },
  custom: {
    label: '自定义 OpenAI 兼容',
    baseUrl: '',
    model: '',
    hint: '填写任意支持多模态识图的 OpenAI 兼容 /v1 接口地址与模型名',
  },
};

export const OcrScannerModal: React.FC<OcrScannerModalProps> = ({
  open,
  onClose,
  onSaved,
}) => {
  const { backendProvider, saveFood, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const supportsVision = backendProvider === 'selfhosted';

  const [engineMode, setEngineMode] = useState<'ai' | 'offline'>(() =>
    supportsVision ? 'ai' : 'offline'
  );
  const [visionCfg, setVisionCfg] = useState<VisionConfigStatus | null>(null);
  const [showCfgPanel, setShowCfgPanel] = useState(false);
  const [cfgProvider, setCfgProvider] = useState<VisionProviderId>('dashscope');
  const [cfgBaseUrl, setCfgBaseUrl] = useState(PROVIDER_PRESETS.dashscope.baseUrl);
  const [cfgModel, setCfgModel] = useState(PROVIDER_PRESETS.dashscope.model);
  const [cfgApiKey, setCfgApiKey] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  const [rawImageUrl, setRawImageUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [highContrast, setHighContrast] = useState(true);

  const [recognizing, setRecognizing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStatus, setProgressStatus] = useState('');
  const [rawOcrText, setRawOcrText] = useState<string | null>(null);
  const [showRawText, setShowRawText] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);

  // 表单字段
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<FoodCategory>('staple');
  const [basisType, setBasisType] = useState<FoodBasisType>('per_100g');
  const [servingSizeG, setServingSizeG] = useState('100');
  const [carbsG, setCarbsG] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [fatG, setFatG] = useState('');
  const [caloriesKcal, setCaloriesKcal] = useState('');
  const [energyKjHint, setEnergyKjHint] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && supportsVision) {
      setEngineMode('ai');
      void getVisionConfig()
        .then((cfg) => {
          setVisionCfg(cfg);
          setCfgProvider(cfg.provider);
          setCfgBaseUrl(cfg.baseUrl);
          setCfgModel(cfg.model);
          setShowCfgPanel(!cfg.configured);
        })
        .catch(() => undefined);
    }
    if (!open) {
      setRawImageUrl(null);
      setPreviewUrl(null);
      setRotateDeg(0);
      setHighContrast(true);
      setRecognizing(false);
      setProgressPct(0);
      setProgressStatus('');
      setRawOcrText(null);
      setShowRawText(false);
      setWarnings([]);
      setName('');
      setBrand('');
      setCategory('staple');
      setBasisType('per_100g');
      setServingSizeG('100');
      setCarbsG('');
      setProteinG('');
      setFatG('');
      setCaloriesKcal('');
      setEnergyKjHint(null);
      setCfgApiKey('');
    }
  }, [open, supportsVision]);

  // 预处理预览同步刷新：AI 模式保持原彩清晰图，离线模式允许高对比二值化
  useEffect(() => {
    if (!rawImageUrl) {
      setPreviewUrl(null);
      return;
    }
    let cancelled = false;
    const useContrast = engineMode === 'offline' ? highContrast : false;
    const maxDim = engineMode === 'ai' ? 1400 : 1600;
    void preprocessNutritionImage(rawImageUrl, {
      rotateDeg,
      highContrast: useContrast,
      maxDimension: maxDim,
    })
      .then((processed) => {
        if (!cancelled) setPreviewUrl(processed);
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(rawImageUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [rawImageUrl, rotateDeg, highContrast, engineMode]);

  // 支持 Mac 端直接 Ctrl/Cmd+V 粘贴营养表截图
  useEffect(() => {
    if (!open) return;
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const dataUrl = await readFileAsDataUrl(blob);
            setRawImageUrl(dataUrl);
            setRotateDeg(0);
            setRawOcrText(null);
            setWarnings([]);
          }
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [open]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setRawImageUrl(dataUrl);
      setRotateDeg(0);
      setRawOcrText(null);
      setWarnings([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '读取图片失败', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectPreset = (id: VisionProviderId) => {
    setCfgProvider(id);
    if (id !== 'custom') {
      setCfgBaseUrl(PROVIDER_PRESETS[id].baseUrl);
      setCfgModel(PROVIDER_PRESETS[id].model);
    }
  };

  const handleSaveVisionConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      const updated = await saveVisionConfig({
        provider: cfgProvider,
        baseUrl: cfgBaseUrl.trim(),
        model: cfgModel.trim(),
        apiKey: cfgApiKey.trim() || undefined,
      });
      setVisionCfg(updated);
      setCfgApiKey('');
      setShowCfgPanel(false);
      showToast('AI 视觉识图 Key 已保存到你的账号，三端通用');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleRunOcr = async () => {
    const target = previewUrl ?? rawImageUrl;
    if (!target) return;

    if (engineMode === 'ai' && supportsVision) {
      if (!visionCfg?.configured) {
        setShowCfgPanel(true);
        showToast('请先填入阿里云百炼或智谱 API Key', 'info');
        return;
      }
      setRecognizing(true);
      setProgressPct(45);
      setProgressStatus(`正在调用 ${visionCfg.model} 精准识别营养表...`);
      setWarnings([]);
      try {
        const res = await recognizeNutritionViaVision(target);
        setProgressPct(100);
        if (res.name) setName(res.name);
        if (res.brand) setBrand(res.brand);
        setCategory(
          res.category ??
            inferFoodCategory({
              name: res.name || '',
              carbsG: res.carbsG,
              proteinG: res.proteinG,
              fatG: res.fatG,
              caloriesKcal: res.caloriesKcal,
            })
        );
        setBasisType(res.basisType);
        setServingSizeG(String(res.servingSizeG ?? 100));
        setCarbsG(String(res.carbsG));
        setProteinG(String(res.proteinG));
        setFatG(String(res.fatG));
        setCaloriesKcal(String(res.caloriesKcal));
        setEnergyKjHint(res.energyKj);
        setWarnings(res.warnings);
        setRawOcrText(res.rawText);

        if (res.warnings.length === 0) {
          showToast('AI 视觉识图完成！已自动提取食品名称与全部营养素');
        } else {
          showToast('已提取数值，请核对提醒项后保存', 'info');
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'AI 识别失败，请检查 Key 或图片',
          'error'
        );
      } finally {
        setRecognizing(false);
      }
      return;
    }

    setRecognizing(true);
    setProgressPct(5);
    setProgressStatus('准备离线识别引擎...');
    setWarnings([]);

    try {
      const text = await recognizeNutritionText(target, (p) => {
        setProgressStatus(p.status);
        setProgressPct(p.progress);
      });
      setRawOcrText(text);
      const parsed = parseNutritionLabel(text);
      setBasisType(parsed.basisType);
      setCategory(
        inferFoodCategory({
          name,
          carbsG: parsed.carbsG,
          proteinG: parsed.proteinG,
          fatG: parsed.fatG,
          caloriesKcal: parsed.caloriesKcal,
        })
      );
      setServingSizeG(String(parsed.servingSizeG ?? 100));
      setCarbsG(String(parsed.carbsG));
      setProteinG(String(parsed.proteinG));
      setFatG(String(parsed.fatG));
      setCaloriesKcal(String(parsed.caloriesKcal));
      setEnergyKjHint(parsed.energyKj);
      setWarnings(parsed.warnings);

      if (parsed.confidence === 'high') {
        showToast('营养成分表识别完成，请确认食品名称后保存');
      } else {
        showToast('已提取营养数值，请对照包装核对修正', 'info');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : '离线识别失败，请检查网络或图片清晰度',
        'error'
      );
    } finally {
      setRecognizing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('请填写该食品名称（如 榴莲千层、全麦吐司）', 'error');
      return;
    }
    setSaving(true);
    try {
      const c = Math.max(0, Number(carbsG) || 0);
      const p = Math.max(0, Number(proteinG) || 0);
      const f = Math.max(0, Number(fatG) || 0);
      const kcal =
        caloriesKcal.trim() !== ''
          ? Math.max(0, Number(caloriesKcal) || 0)
          : Math.round(c * 4 + p * 4 + f * 9);

      const saved = await saveFood({
        name: name.trim(),
        brand: brand.trim(),
        category,
        basisType,
        servingSizeG:
          basisType === 'per_serving'
            ? Math.max(1, Number(servingSizeG) || 100)
            : 100,
        caloriesKcal: kcal,
        carbsG: c,
        proteinG: p,
        fatG: f,
        source: 'ocr',
        rawOcrText,
      });
      onClose();
      if (onSaved) onSaved(saved);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="包装袋营养成分表 · 智能识别"
      subtitle="支持 AI 视觉大模型（98%+ 准确率，自动提取名称/品牌/营养表）与本地离线识别"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* 识别引擎切换栏（仅在阿里云自建后端可用时显示 AI 视觉模式） */}
        {supportsVision && (
          <div className="space-y-2.5">
            <div className="flex gap-1.5 rounded-2xl bg-[#F3EDE4] p-1">
              <button
                type="button"
                onClick={() => setEngineMode('ai')}
                className={`flex-1 rounded-xl py-2 text-xs font-medium transition ${
                  engineMode === 'ai'
                    ? 'bg-white text-[#2D2823] shadow-2xs'
                    : 'text-[#655E55]'
                }`}
              >
                AI 视觉识图（推荐 · 精准）
              </button>
              <button
                type="button"
                onClick={() => setEngineMode('offline')}
                className={`flex-1 rounded-xl py-2 text-xs font-medium transition ${
                  engineMode === 'offline'
                    ? 'bg-white text-[#2D2823] shadow-2xs'
                    : 'text-[#655E55]'
                }`}
              >
                本地离线 OCR（免费兜底）
              </button>
            </div>

            {engineMode === 'ai' && (
              <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-xs">
                    {visionCfg?.configured ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5C7C5E]" />
                        <span className="truncate font-medium text-[#2D2823]">
                          已启用 {visionCfg.model}（{visionCfg.keyMask}）
                        </span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="h-4 w-4 shrink-0 text-[#C98A3E]" />
                        <span className="font-medium text-[#7D531E]">
                          请先填入阿里云百炼或智谱免费 API Key，即可精准识图
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCfgPanel((s) => !s)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
                  >
                    <Settings2 className="h-3 w-3" />
                    {showCfgPanel ? '收起设置' : visionCfg?.configured ? '修改 Key' : '去配置'}
                  </button>
                </div>

                {showCfgPanel && (
                  <form
                    onSubmit={handleSaveVisionConfig}
                    className="mt-3 space-y-2.5 border-t border-[#E8E0D5] pt-3"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(PROVIDER_PRESETS) as VisionProviderId[]).map(
                        (pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => handleSelectPreset(pid)}
                            className={`rounded-xl px-2.5 py-1 text-[11px] font-medium transition ${
                              cfgProvider === pid
                                ? 'bg-[#5C7C5E] text-white'
                                : 'border border-[#E8E0D5] bg-white text-[#655E55]'
                            }`}
                          >
                            {PROVIDER_PRESETS[pid].label}
                          </button>
                        )
                      )}
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#655E55]">
                      {PROVIDER_PRESETS[cfgProvider].hint}
                    </p>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-[#655E55]">
                          接口地址 (Base URL)
                        </label>
                        <input
                          type="url"
                          required
                          value={cfgBaseUrl}
                          onChange={(e) => setCfgBaseUrl(e.target.value)}
                          placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                          className="w-full rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#5C7C5E]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#655E55]">
                          视觉模型名称
                        </label>
                        <input
                          type="text"
                          required
                          value={cfgModel}
                          onChange={(e) => setCfgModel(e.target.value)}
                          placeholder="qwen-vl-plus"
                          className="w-full rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#5C7C5E]"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={cfgApiKey}
                        onChange={(e) => setCfgApiKey(e.target.value)}
                        required={!visionCfg?.configured}
                        placeholder={
                          visionCfg?.configured
                            ? `留空沿用当前 Key (${visionCfg.keyMask})`
                            : '粘贴 sk- 开头的 API Key'
                        }
                        className="flex-1 rounded-xl border border-[#E8E0D5] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#5C7C5E]"
                      />
                      <button
                        type="submit"
                        disabled={savingCfg}
                        className="shrink-0 rounded-xl bg-[#5C7C5E] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#4E6B50] disabled:opacity-60"
                      >
                        {savingCfg ? '保存中...' : '保存配置'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* 上传/拍照区 */}
        {!rawImageUrl ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#D8CEC0] bg-[#F8F5F0] px-6 py-10 text-center transition hover:border-[#5C7C5E] hover:bg-[#F3EDE4]/70"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5C7C5E]/12 text-[#5C7C5E]">
              <Camera className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#2D2823]">
              点击拍照或上传包装袋「营养成分表」照片
            </p>
            <p className="mt-1 text-xs text-[#655E55]">
              支持整张包装贴纸或营养表特写；Mac 端也可直接 Cmd+V 粘贴截图
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white">
              <Upload className="h-3.5 w-3.5" />
              选择图片 / 调用相机
            </span>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRotateDeg((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  旋转 90°
                </button>
                {engineMode === 'offline' && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-xs text-[#2D2823]">
                    <input
                      type="checkbox"
                      checked={highContrast}
                      onChange={(e) => setHighContrast(e.target.checked)}
                      className="accent-[#5C7C5E]"
                    />
                    增强对比度（抗反光）
                  </label>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-[#655E55] hover:text-[#2D2823]"
              >
                重选照片
              </button>
            </div>

            {previewUrl && (
              <div className="flex max-h-56 justify-center overflow-hidden rounded-xl bg-white p-2">
                <img
                  src={previewUrl}
                  alt="待识别营养成分表预览"
                  className="max-h-52 object-contain"
                />
              </div>
            )}

            {recognizing ? (
              <div className="space-y-1.5 rounded-xl bg-white p-3">
                <div className="flex justify-between text-xs font-medium text-[#2D2823]">
                  <span>{progressStatus}</span>
                  <span>{progressPct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#EFE8DD]">
                  <div
                    className="h-full rounded-full bg-[#5C7C5E] transition-all"
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleRunOcr()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5C7C5E] py-2.5 text-sm font-medium text-white transition hover:bg-[#4E6B50]"
              >
                <Sparkles className="h-4 w-4" />
                {engineMode === 'ai' && supportsVision
                  ? rawOcrText
                    ? '重新用 AI 视觉识图'
                    : '开始 AI 视觉精准识别'
                  : rawOcrText
                    ? '重新离线识别当前画面'
                    : '开始免费离线 OCR 识别'}
              </button>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* 识别警告提醒 */}
        {warnings.length > 0 && (
          <div className="rounded-2xl border border-[#C98A3E]/30 bg-[#C98A3E]/10 p-3 text-xs text-[#7D531E]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              请核对以下识别项：
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 识别结果微调入库表单 */}
        <form onSubmit={handleSave} className="space-y-3.5 border-t border-[#E8E0D5] pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#655E55]">
                食品名称 *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：榴莲千层 / 高蛋白燕麦脆"
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#655E55]">
                品牌（可选）
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="例如：Angelia 安旗"
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#655E55]">
                食物分类
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F3EDE4] p-1">
                {(['staple', 'meat_egg', 'vegetable'] as FoodCategory[]).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-lg py-1.5 text-xs font-medium transition ${
                        category === cat
                          ? 'bg-white text-[#2D2823] shadow-2xs'
                          : 'text-[#655E55]'
                      }`}
                    >
                      {FOOD_CATEGORY_LABELS[cat]}
                    </button>
                  )
                )}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#655E55]">
                识别基准
              </label>
              <select
                value={basisType}
                onChange={(e) => setBasisType(e.target.value as FoodBasisType)}
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
              >
                <option value="per_100g">每 100 克 (g)</option>
                <option value="per_100ml">每 100 毫升 (mL)</option>
                <option value="per_serving">每份</option>
              </select>
            </div>
            {basisType === 'per_serving' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#655E55]">
                  每份重量 (g)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  value={servingSizeG}
                  onChange={(e) => setServingSizeG(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-2.5">
              <label className="block text-[11px] font-medium text-[#C98A3E]">
                碳水 (g)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={carbsG}
                onChange={(e) => setCarbsG(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8E0D5] bg-white px-2 py-1.5 text-sm font-semibold outline-none"
              />
            </div>
            <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-2.5">
              <label className="block text-[11px] font-medium text-[#B85D43]">
                蛋白质 (g)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={proteinG}
                onChange={(e) => setProteinG(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8E0D5] bg-white px-2 py-1.5 text-sm font-semibold outline-none"
              />
            </div>
            <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-2.5">
              <label className="block text-[11px] font-medium text-[#8C7A6B]">
                脂肪 (g)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={fatG}
                onChange={(e) => setFatG(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8E0D5] bg-white px-2 py-1.5 text-sm font-semibold outline-none"
              />
            </div>
            <div className="rounded-2xl border border-[#E8E0D5] bg-[#F8F5F0] p-2.5">
              <label className="block text-[11px] font-medium text-[#5C7C5E]">
                热量 (kcal)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={caloriesKcal}
                onChange={(e) => setCaloriesKcal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8E0D5] bg-white px-2 py-1.5 text-sm font-semibold outline-none"
              />
              {energyKjHint !== null && (
                <div className="mt-0.5 text-[10px] text-[#655E55]">
                  原表 {energyKjHint} kJ
                </div>
              )}
            </div>
          </div>

          {rawOcrText && (
            <div className="rounded-xl border border-[#E8E0D5] bg-[#F8F5F0]">
              <button
                type="button"
                onClick={() => setShowRawText((s) => !s)}
                className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-medium text-[#655E55]"
              >
                <span>查看原始识别返回内容</span>
                {showRawText ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showRawText && (
                <pre className="max-h-36 overflow-auto border-t border-[#E8E0D5] p-3 font-mono text-[11px] whitespace-pre-wrap text-[#2D2823]">
                  {rawOcrText}
                </pre>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-[#5C7C5E] py-3 text-sm font-medium text-white transition hover:bg-[#4E6B50] disabled:opacity-60"
          >
            {saving ? '入库中...' : '确认无误，保存到食物库'}
          </button>
        </form>
      </div>
    </Modal>
  );
};
