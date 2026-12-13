import { describe, expect, it } from 'vitest';
import { parseNutritionLabel } from './nutritionParser';

describe('GB 28050 Nutrition Label OCR Parser', () => {
  it('parses standard per-100g label with kJ and NRV%', () => {
    const raw = `
      营养成分表
      项目        每100克(g)    营养素参考值%
      能量        1540千焦      18%
      蛋白质      12.5克        21%
      脂肪        6.8克         11%
      碳水化合物  62.0克        21%
      钠          180毫克       9%
    `;
    const res = parseNutritionLabel(raw);
    expect(res.basisType).toBe('per_100g');
    expect(res.energyKj).toBe(1540);
    expect(res.caloriesKcal).toBe(Math.round(1540 / 4.184));
    expect(res.proteinG).toBe(12.5);
    expect(res.fatG).toBe(6.8);
    expect(res.carbsG).toBe(62);
    expect(res.confidence).toBe('high');
  });

  it('parses per-100ml beverage label accurately', () => {
    const raw = `
      营养成分表
      项目 每100毫升(mL) NRV%
      能量 188 kJ 2%
      蛋白质 3.2 g 5%
      脂肪 0 g 0%
      碳水化合物 4.8 g 2%
    `;
    const res = parseNutritionLabel(raw);
    expect(res.basisType).toBe('per_100ml');
    expect(res.energyKj).toBe(188);
    expect(res.caloriesKcal).toBe(45);
    expect(res.proteinG).toBe(3.2);
    expect(res.fatG).toBe(0);
    expect(res.carbsG).toBe(4.8);
  });

  it('parses per-serving label with serving gram weight', () => {
    const raw = `
      营养成分表
      项目 每份(35克) NRV%
      能量 620千焦 7%
      蛋白质 8.4克 14%
      脂肪 3.1克 5%
      碳水化合物 20.5克 7%
    `;
    const res = parseNutritionLabel(raw);
    expect(res.basisType).toBe('per_serving');
    expect(res.servingSizeG).toBe(35);
    expect(res.proteinG).toBe(8.4);
    expect(res.fatG).toBe(3.1);
    expect(res.carbsG).toBe(20.5);
  });

  it('handles common OCR typos and missing g units without confusing NRV%', () => {
    const raw = `
      营养成分表 每100g NRV%
      能 量 1120 kJ 13%
      蛋自质 22.0 37%
      脂防 2.5 4%
      碳水化台物 36.2 12%
    `;
    const res = parseNutritionLabel(raw);
    expect(res.proteinG).toBe(22);
    expect(res.fatG).toBe(2.5);
    expect(res.carbsG).toBe(36.2);
    expect(res.caloriesKcal).toBe(Math.round(1120 / 4.184));
  });

  it('uses explicit kcal when both kcal and kJ are printed', () => {
    const raw = `
      Nutrition Facts Per 100g
      Energy 250 kcal / 1046 kJ
      Protein 18.0g
      Fat 5.0g
      Carbohydrate 33.0g
    `;
    const res = parseNutritionLabel(raw);
    expect(res.caloriesKcal).toBe(250);
    expect(res.proteinG).toBe(18);
    expect(res.fatG).toBe(5);
    expect(res.carbsG).toBe(33);
  });

  it('emits mismatch warning when kcal deviates significantly from macros', () => {
    const raw = `
      每100克
      能量 2500千焦 30%
      蛋白质 2.0克 3%
      脂肪 1.0克 2%
      碳水化合物 3.0克 1%
    `;
    const res = parseNutritionLabel(raw);
    expect(res.warnings.some((w) => w.includes('存在较大差异'))).toBe(true);
  });

  it('handles noisy Chinese punctuation and fullwidth digits', () => {
    const raw = `
      项目｜每100克｜NRV%
      能量：８５０千焦｜１０％
      蛋白质：１５，６克｜２６％
      脂肪：２．４克｜４％
      碳水化合物：２８．０克｜９％
    `;
    const res = parseNutritionLabel(raw);
    expect(res.energyKj).toBe(850);
    expect(res.proteinG).toBe(15.6);
    expect(res.fatG).toBe(2.4);
    expect(res.carbsG).toBe(28);
  });

  it('falls back gracefully on empty or unreadable text', () => {
    const res = parseNutritionLabel('模糊反光无法辨认');
    expect(res.confidence).toBe('low');
    expect(res.warnings.length).toBeGreaterThanOrEqual(3);
  });
});
