import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  RotateCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  preprocessNutritionImage,
  readFileAsDataUrl,
} from '../../lib/ocr/imagePreprocess';
import { parseNutritionLabel } from '../../lib/ocr/nutritionParser';
import { recognizeNutritionText } from '../../lib/ocr/ocrEngine';
import { useApp } from '../../store/AppContext';
import type { FoodBasisType } from '../../types/domain';

interface OcrScannerModalProps {
  open: boolean;
  onClose: () => void;
}

export const OcrScannerModal: React.FC<OcrScannerModalProps> = ({
  open,
  onClose,
}) => {
  const { saveFood, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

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
  const [basisType, setBasisType] = useState<FoodBasisType>('per_100g');
  const [servingSizeG, setServingSizeG] = useState('100');
  const [carbsG, setCarbsG] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [fatG, setFatG] = useState('');
  const [caloriesKcal, setCaloriesKcal] = useState('');
  const [energyKjHint, setEnergyKjHint] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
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
      setBasisType('per_100g');
      setServingSizeG('100');
      setCarbsG('');
      setProteinG('');
      setFatG('');
      setCaloriesKcal('');
      setEnergyKjHint(null);
    }
  }, [open]);

  // 预处理预览同步刷新
  useEffect(() => {
    if (!rawImageUrl) {
      setPreviewUrl(null);
      return;
    }
    let cancelled = false;
    void preprocessNutritionImage(rawImageUrl, { rotateDeg, highContrast })
      .then((processed) => {
        if (!cancelled) setPreviewUrl(processed);
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(rawImageUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [rawImageUrl, rotateDeg, highContrast]);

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

  const handleRunOcr = async () => {
    const target = previewUrl ?? rawImageUrl;
    if (!target) return;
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
      showToast('请填写该食品名称（如 鸡肉丸、全麦饼干）', 'error');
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

      await saveFood({
        name: name.trim(),
        brand: brand.trim(),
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
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="包装袋营养成分表 · 离线 OCR 识别"
      subtitle="纯本地免费识别（支持拍照、相册选图或 Mac 粘贴截图），自动过滤 NRV% 与换算千焦"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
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
            <p className="mt-1 text-xs text-[#7A7066]">
              尽量拍正、拉近只拍表格区域；Mac 端也可直接 Cmd+V 粘贴截图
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
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white px-2.5 py-1.5 text-xs text-[#2D2823]">
                  <input
                    type="checkbox"
                    checked={highContrast}
                    onChange={(e) => setHighContrast(e.target.checked)}
                    className="accent-[#5C7C5E]"
                  />
                  增强对比度（抗反光）
                </label>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-[#7A7066] hover:text-[#2D2823]"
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
                {rawOcrText ? '重新识别当前画面' : '开始免费离线 OCR 识别'}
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
              <label className="mb-1 block text-xs font-medium text-[#7A7066]">
                食品名称 *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：高蛋白燕麦脆"
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#7A7066]">
                品牌（可选）
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="例如：桂格"
                className="w-full rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-2 text-sm outline-none focus:border-[#5C7C5E]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#7A7066]">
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
                <label className="mb-1 block text-xs font-medium text-[#7A7066]">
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
                <div className="mt-0.5 text-[10px] text-[#7A7066]">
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
                className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-medium text-[#7A7066]"
              >
                <span>查看原始 OCR 识别文本</span>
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
