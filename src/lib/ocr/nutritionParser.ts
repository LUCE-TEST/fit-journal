import type { FoodBasisType } from '../../types/domain';

export interface ParsedNutritionResult {
  basisType: FoodBasisType;
  servingSizeG: number | null;
  energyKj: number | null;
  caloriesKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
}

function normalizeOcrText(rawText: string): string {
  return rawText
    .replace(/[，、]/g, '.')
    .replace(/[。．]/g, '.')
    .replace(/：/g, ':')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/[|丨¦]/g, ' ')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/O(?=\d)|(?<=\d)O/g, '0')
    .replace(/千\s*焦/gi, '千焦')
    .replace(/千\s*卡/gi, '千卡')
    .replace(/k\s*J/gi, 'kJ')
    .replace(/k\s*cal/gi, 'kcal')
    .replace(/\r/g, '\n');
}

function detectBasis(normalized: string): {
  basisType: FoodBasisType;
  servingSizeG: number | null;
} {
  // 优先检查 "每份 (XXg / XX克)"
  const servingWithGrams =
    /每\s*份\s*(?:\(|\/|:)?\s*(\d+(?:\.\d+)?)\s*(?:克|毫升|g\b|ml\b)/i.exec(normalized);
  if (servingWithGrams) {
    return {
      basisType: 'per_serving',
      servingSizeG: Number(servingWithGrams[1]),
    };
  }

  if (/每\s*100\s*(?:毫升|ml\b)/i.test(normalized)) {
    return { basisType: 'per_100ml', servingSizeG: 100 };
  }

  if (/每\s*100\s*(?:克|g\b)/i.test(normalized)) {
    return { basisType: 'per_100g', servingSizeG: 100 };
  }

  if (/每\s*份|per\s*serving/i.test(normalized)) {
    return { basisType: 'per_serving', servingSizeG: null };
  }

  return { basisType: 'per_100g', servingSizeG: 100 };
}

/**
 * 去除一行内的 NRV 百分比（如 "12%", "8 %"），防止误把 NRV% 当成营养素克数。
 */
function stripNrvPercentages(line: string): string {
  return line.replace(/\d+(?:\.\d+)?\s*%/g, ' ');
}

function extractFirstNumber(text: string): number | null {
  const m = /(\d+(?:\.\d+)?)/.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function extractNutrientGram(lines: string[], pattern: RegExp): number | null {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!pattern.test(line)) continue;

    // 截取关键字之后的内容并去掉 NRV%
    const afterKeyword = line.replace(pattern, ' ');
    const cleaned = stripNrvPercentages(afterKeyword);

    // 优先匹配带 g/克 的数字
    const withUnit = /(\d+(?:\.\d+)?)\s*(?:克|g\b)/i.exec(cleaned);
    if (withUnit) {
      return Number(withUnit[1]);
    }

    // 若 OCR 漏掉了单位 g，在去掉 % 后的剩余部分取第一个数字
    const num = extractFirstNumber(cleaned);
    if (num !== null) {
      return num;
    }

    // 某些竖版表可能换行打印数值，检查下一行
    if (i + 1 < lines.length) {
      const nextCleaned = stripNrvPercentages(lines[i + 1]);
      const nextWithUnit = /(\d+(?:\.\d+)?)\s*(?:克|g\b)/i.exec(nextCleaned);
      if (nextWithUnit) return Number(nextWithUnit[1]);
      const nextNum = extractFirstNumber(nextCleaned);
      if (nextNum !== null) return nextNum;
    }
  }
  return null;
}

function extractEnergy(lines: string[]): { energyKj: number | null; caloriesKcal: number | null } {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/(?:能\s*量|热\s*量|energy|calories)/i.test(line)) continue;

    const candidate = stripNrvPercentages(
      line.replace(/(?:能\s*量|热\s*量|energy|calories)/i, ' ')
    );

    const kcalMatch = /(\d+(?:\.\d+)?)\s*(?:千卡|大卡|kcal\b)/i.exec(candidate);
    const kjMatch = /(\d+(?:\.\d+)?)\s*(?:千焦|kj\b)/i.exec(candidate);

    if (kcalMatch || kjMatch) {
      const kj = kjMatch ? Number(kjMatch[1]) : null;
      const kcal = kcalMatch
        ? Number(kcalMatch[1])
        : kj !== null
          ? Math.round(kj / 4.184)
          : null;
      return { energyKj: kj, caloriesKcal: kcal };
    }

    // 如果未识别出 kJ 或 kcal 单位，结合数字量级合理推断（国内营养表默认千焦，通常远大于 100）
    const fallbackNum = extractFirstNumber(candidate);
    if (fallbackNum !== null) {
      return {
        energyKj: fallbackNum,
        caloriesKcal: Math.round(fallbackNum / 4.184),
      };
    }
  }
  return { energyKj: null, caloriesKcal: null };
}

/**
 * 解析中国 GB 28050 预包装食品营养成分表 OCR 文本。
 */
export function parseNutritionLabel(rawText: string): ParsedNutritionResult {
  const normalized = normalizeOcrText(rawText);
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const { basisType, servingSizeG } = detectBasis(normalized);
  const { energyKj, caloriesKcal: parsedKcal } = extractEnergy(lines);

  const protein = extractNutrientGram(
    lines,
    /(?:蛋\s*白\s*质?|蛋\s*自\s*质?|protein)/i
  );
  const fat = extractNutrientGram(lines, /(?:脂\s*肪|脂\s*防|fat)/i);
  const carbs = extractNutrientGram(
    lines,
    /(?:碳\s*水\s*化\s*[合台]?\s*物?|碳\s*水|carbohydrate|carbs?)/i
  );

  const proteinG = protein ?? 0;
  const fatG = fat ?? 0;
  const carbsG = carbs ?? 0;

  const macroDerivedKcal = Math.round(carbsG * 4 + proteinG * 4 + fatG * 9);
  const caloriesKcal = parsedKcal ?? macroDerivedKcal;

  const warnings: string[] = [];
  let foundCount = 0;
  if (parsedKcal !== null) foundCount++;
  if (protein !== null) foundCount++;
  if (fat !== null) foundCount++;
  if (carbs !== null) foundCount++;

  if (protein === null) warnings.push('未识别到蛋白质数值，请核对后手动补充');
  if (fat === null) warnings.push('未识别到脂肪数值，请核对后手动补充');
  if (carbs === null) warnings.push('未识别到碳水化合物数值，请核对后手动补充');

  if (parsedKcal !== null && macroDerivedKcal > 0) {
    const diffRatio = Math.abs(parsedKcal - macroDerivedKcal) / Math.max(parsedKcal, 1);
    if (diffRatio > 0.25 && Math.abs(parsedKcal - macroDerivedKcal) > 25) {
      warnings.push(
        `标注热量 (${parsedKcal} kcal) 与三大营养素估算值 (${macroDerivedKcal} kcal) 存在较大差异，建议核对识别数字`
      );
    }
  }

  let confidence: 'high' | 'medium' | 'low' = 'low';
  if (foundCount === 4 && warnings.length === 0) {
    confidence = 'high';
  } else if (foundCount >= 2) {
    confidence = 'medium';
  }

  return {
    basisType,
    servingSizeG,
    energyKj,
    caloriesKcal,
    proteinG,
    fatG,
    carbsG,
    confidence,
    warnings,
  };
}
