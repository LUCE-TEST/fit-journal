export const DEFAULT_RICE_WATER_RATIO = 1.5;

const COOKED_OR_OTHER_STAPLE_RE =
  /熟|米饭|炒饭|盖饭|粥|米粉|米线|年糕|挂面|面条|吐司|面包|贝果|燕麦|红薯|紫薯|土豆|玉米|山药|芋头|南瓜|馒头|窝窝头|藜麦|红豆|绿豆|千层/;

const RAW_RICE_RE =
  /生大米|生米|粳米|籼米|香米|五常大米|东北大米|丝苗米|糙米|黑米|红米|胚芽米|大米/;

/**
 * 蒸米饭公式仅对「生米类」（生大米、糙米生、黑米生等）生效，
 * 对熟白米饭、面条、吐司、红薯等其他一切食物无效。
 */
export function isRawRiceFood(food: { name: string }): boolean {
  const name = String(food?.name ?? '').trim();
  if (!name) return false;
  if (COOKED_OR_OTHER_STAPLE_RE.test(name)) return false;
  return RAW_RICE_RE.test(name);
}

export interface SteamedRiceCalculation {
  rawRiceG: number;
  waterG: number;
  cookedRiceG: number;
  ratio: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * 按「生米饭 × 系数 = 熟米饭重 / 需加水量」计算蒸米饭用量：
 * 例如 100g 生米 + 系数 1.5 → 需加 150g 水，出锅约 150g 熟米饭（部分版本按 1.5 倍计）。
 */
export function calculateSteamedRice(
  rawRiceGrams: number,
  ratio: number = DEFAULT_RICE_WATER_RATIO
): SteamedRiceCalculation {
  const safeRatio =
    Number.isFinite(ratio) && ratio > 0
      ? Math.round(ratio * 100) / 100
      : DEFAULT_RICE_WATER_RATIO;
  const rawRiceG = Math.max(0, round1(rawRiceGrams));
  const amount = round1(rawRiceG * safeRatio);
  return {
    rawRiceG,
    waterG: amount,
    cookedRiceG: amount,
    ratio: safeRatio,
  };
}
