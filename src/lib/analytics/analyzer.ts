import type {
  DietFormula,
  MealLog,
  UserProfile,
  WeightLog,
  WorkoutLog,
} from '../../types/domain';
import { getLastNDates, shiftDate, todayString } from '../date';
import { calculateMacroTargets } from '../formula/evaluator';

export interface DailyAnalyticsPoint {
  date: string;
  weightKg: number | null;
  weight7dAvg: number | null;
  targetWeightKg: number;
  intakeKcal: number;
  targetKcal: number;
  carbsG: number;
  targetCarbsG: number;
  proteinG: number;
  targetProteinG: number;
  fatG: number;
  targetFatG: number;
  stairMinutes: number;
  stairGoalMinutes: number;
  stairCompleted: boolean;
}

export interface HeatmapCell {
  date: string;
  minutes: number;
  level: 'none' | 'partial' | 'complete';
}

export interface DiagnosticInsight {
  id: string;
  status: 'positive' | 'warning' | 'neutral' | 'info';
  title: string;
  evidence: string;
  suggestion: string;
}

export interface AnalyticsSummary {
  latestWeightKg: number | null;
  startWeightKg: number | null;
  weightDeltaKg: number | null;
  weeklyRateKg: number | null;
  dietDaysLogged: number;
  dietAdherenceRate: number;
  avgCalorieRatio: number;
  avgCarbsRatio: number;
  avgProteinRatio: number;
  avgFatRatio: number;
  stairCompletedDays: number;
  stairCompletionRate: number;
  totalStairMinutes: number;
  currentStreak: number;
}

export interface ProgressAnalysis {
  series: DailyAnalyticsPoint[];
  heatmap28: HeatmapCell[];
  summary: AnalyticsSummary;
  insights: DiagnosticInsight[];
}

export interface AnalyzeProgressInput {
  weightLogs: WeightLog[];
  mealLogs: MealLog[];
  workoutLogs: WorkoutLog[];
  formulas: DietFormula[];
  profile: UserProfile;
  rangeDays: number;
  today?: string;
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((acc, n) => acc + n, 0) / nums.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function analyzeProgress(input: AnalyzeProgressInput): ProgressAnalysis {
  const {
    weightLogs,
    mealLogs,
    workoutLogs,
    formulas,
    profile,
    rangeDays,
    today = todayString(),
  } = input;

  const activeFormula =
    formulas.find((f) => f.id === profile.activeFormulaId) ?? formulas[0] ?? null;
  const stairGoalMin = profile.dailyStairGoalMin || 30;

  // 按日期索引原始日志
  const weightMap = new Map<string, number>();
  for (const w of weightLogs) {
    weightMap.set(w.logDate, w.weightKg);
  }

  const mealByDate = new Map<
    string,
    { kcal: number; carbs: number; protein: number; fat: number }
  >();
  for (const m of mealLogs) {
    const cur = mealByDate.get(m.logDate) ?? { kcal: 0, carbs: 0, protein: 0, fat: 0 };
    cur.kcal += m.caloriesKcal;
    cur.carbs += m.carbsG;
    cur.protein += m.proteinG;
    cur.fat += m.fatG;
    mealByDate.set(m.logDate, cur);
  }

  const stairSecondsByDate = new Map<string, number>();
  for (const wk of workoutLogs) {
    stairSecondsByDate.set(
      wk.logDate,
      (stairSecondsByDate.get(wk.logDate) ?? 0) + wk.durationSeconds
    );
  }

  // 计算范围前 6 天以便平滑窗口首日的 7 日均线
  const extendedDates = getLastNDates(rangeDays + 6, today);
  const weightSeriesForMa = extendedDates.map((d) => weightMap.get(d) ?? null);

  const rangeDates = extendedDates.slice(6);
  let lastKnownWeight = profile.currentWeightKg;

  const series: DailyAnalyticsPoint[] = rangeDates.map((date, idx) => {
    const extIdx = idx + 6;
    const rawWeight = weightMap.get(date) ?? null;
    if (rawWeight !== null) {
      lastKnownWeight = rawWeight;
    }

    // 7日移动平均（仅统计窗口内非空体重）
    const windowWeights = weightSeriesForMa
      .slice(Math.max(0, extIdx - 6), extIdx + 1)
      .filter((v): v is number => v !== null);
    const weight7dAvg = windowWeights.length > 0 ? round1(mean(windowWeights)) : null;

    const refWeight = rawWeight ?? lastKnownWeight;
    const targets = activeFormula
      ? calculateMacroTargets(activeFormula, refWeight)
      : { carbsG: 130, proteinG: 115, fatG: 45, caloriesKcal: 1385 };

    const intake = mealByDate.get(date) ?? { kcal: 0, carbs: 0, protein: 0, fat: 0 };
    const stairMin = round1((stairSecondsByDate.get(date) ?? 0) / 60);

    return {
      date,
      weightKg: rawWeight,
      weight7dAvg,
      targetWeightKg: profile.targetWeightKg,
      intakeKcal: Math.round(intake.kcal),
      targetKcal: targets.caloriesKcal,
      carbsG: round1(intake.carbs),
      targetCarbsG: targets.carbsG,
      proteinG: round1(intake.protein),
      targetProteinG: targets.proteinG,
      fatG: round1(intake.fat),
      targetFatG: targets.fatG,
      stairMinutes: stairMin,
      stairGoalMinutes: stairGoalMin,
      stairCompleted: stairMin >= stairGoalMin,
    };
  });

  // 计算连续爬楼梯达标天数（从今天或昨天开始回溯）
  let currentStreak = 0;
  let cursor = today;
  const todayMin = (stairSecondsByDate.get(today) ?? 0) / 60;
  if (todayMin < stairGoalMin) {
    cursor = shiftDate(today, -1);
  }
  while (true) {
    const min = (stairSecondsByDate.get(cursor) ?? 0) / 60;
    if (min >= stairGoalMin) {
      currentStreak++;
      cursor = shiftDate(cursor, -1);
    } else {
      break;
    }
  }

  // 近 28 天热力图
  const heatmapDates = getLastNDates(28, today);
  const heatmap28: HeatmapCell[] = heatmapDates.map((d) => {
    const minutes = round1((stairSecondsByDate.get(d) ?? 0) / 60);
    const level: HeatmapCell['level'] =
      minutes >= stairGoalMin ? 'complete' : minutes > 0 ? 'partial' : 'none';
    return { date: d, minutes, level };
  });

  // 汇总统计指标
  const loggedWeights = series.filter((p) => p.weightKg !== null);
  const latestWeightKg =
    loggedWeights.length > 0 ? loggedWeights[loggedWeights.length - 1].weightKg : null;
  const startWeightKg = loggedWeights.length > 0 ? loggedWeights[0].weightKg : null;

  let weightDeltaKg: number | null = null;
  let weeklyRateKg: number | null = null;
  if (loggedWeights.length >= 2 && latestWeightKg !== null && startWeightKg !== null) {
    weightDeltaKg = round1(latestWeightKg - startWeightKg);
    const firstDate = new Date(loggedWeights[0].date).getTime();
    const lastDate = new Date(loggedWeights[loggedWeights.length - 1].date).getTime();
    const spanDays = Math.max(1, (lastDate - firstDate) / (1000 * 60 * 60 * 24));
    weeklyRateKg = round1((weightDeltaKg / spanDays) * 7);
  }

  const dietLoggedPoints = series.filter((p) => p.intakeKcal > 0);
  const dietAdherentPoints = dietLoggedPoints.filter(
    (p) => p.intakeKcal <= p.targetKcal * 1.1 && p.intakeKcal >= p.targetKcal * 0.7
  );

  const avgCalorieRatio =
    dietLoggedPoints.length > 0
      ? round1(mean(dietLoggedPoints.map((p) => p.intakeKcal / Math.max(1, p.targetKcal))) * 100)
      : 0;
  const avgCarbsRatio =
    dietLoggedPoints.length > 0
      ? round1(mean(dietLoggedPoints.map((p) => p.carbsG / Math.max(1, p.targetCarbsG))) * 100)
      : 0;
  const avgProteinRatio =
    dietLoggedPoints.length > 0
      ? round1(mean(dietLoggedPoints.map((p) => p.proteinG / Math.max(1, p.targetProteinG))) * 100)
      : 0;
  const avgFatRatio =
    dietLoggedPoints.length > 0
      ? round1(mean(dietLoggedPoints.map((p) => p.fatG / Math.max(1, p.targetFatG))) * 100)
      : 0;

  const dietAdherenceRate =
    dietLoggedPoints.length > 0
      ? Math.round((dietAdherentPoints.length / dietLoggedPoints.length) * 100)
      : 0;

  const stairCompletedDays = series.filter((p) => p.stairCompleted).length;
  const stairCompletionRate = Math.round((stairCompletedDays / Math.max(1, series.length)) * 100);
  const totalStairMinutes = Math.round(series.reduce((acc, p) => acc + p.stairMinutes, 0));

  const summary: AnalyticsSummary = {
    latestWeightKg,
    startWeightKg,
    weightDeltaKg,
    weeklyRateKg,
    dietDaysLogged: dietLoggedPoints.length,
    dietAdherenceRate,
    avgCalorieRatio,
    avgCarbsRatio,
    avgProteinRatio,
    avgFatRatio,
    stairCompletedDays,
    stairCompletionRate,
    totalStairMinutes,
    currentStreak,
  };

  const insights = generateDiagnosticInsights(summary, series.length, profile);

  return {
    series,
    heatmap28,
    summary,
    insights,
  };
}

function generateDiagnosticInsights(
  summary: AnalyticsSummary,
  rangeDays: number,
  profile: UserProfile
): DiagnosticInsight[] {
  const insights: DiagnosticInsight[] = [];

  if (summary.dietDaysLogged < 2 && summary.totalStairMinutes === 0) {
    return [
      {
        id: 'onboarding',
        status: 'info',
        title: '继续积累 3~7 天打卡数据，即可生成深度体重归因',
        evidence: '当前周期内的饮食与体重关联样本较少。',
        suggestion:
          '每天记录 1 次晨起空腹体重，在饮食模块记入三餐，并完成 30 分钟爬楼梯（110~150 BPM），系统会自动结合饮食与运动分析体重变化原因。',
      },
    ];
  }

  // 1. 体重变化速率 + 整体健康减脂评估
  if (summary.weeklyRateKg !== null) {
    if (summary.weeklyRateKg < -1.2) {
      insights.push({
        id: 'rapid-loss',
        status: 'warning',
        title: '体重下降偏快，注意防范肌肉流失与代谢适应',
        evidence: `近 ${rangeDays} 天折合周均变化 ${summary.weeklyRateKg} kg/周，超过推荐安全区间（0.3 ~ 1.0 kg/周）。`,
        suggestion:
          '建议在饮食模块适当上调碳水公式系数（如 +0.3~0.5 g/kg），并保证蛋白质充分摄入，避免过度节食反弹。',
      });
    } else if (
      summary.weeklyRateKg <= -0.25 &&
      summary.weeklyRateKg >= -1.0 &&
      summary.dietAdherenceRate >= 65 &&
      summary.stairCompletionRate >= 50
    ) {
      insights.push({
        id: 'healthy-cut',
        status: 'positive',
        title: '减脂节奏非常健康，饮食与爬楼梯形成正向合力',
        evidence: `周均下降 ${Math.abs(summary.weeklyRateKg)} kg/周；饮食达标率 ${summary.dietAdherenceRate}%，爬楼梯达标 ${summary.stairCompletedDays}/${rangeDays} 天。`,
        suggestion:
          '当前公式与 30 分钟爬楼梯组合效果良好，无需大幅调整，保持稳定作息与饮水即可。',
      });
    }
  }

  // 2. 碳水 / 总热量超标归因
  if (summary.dietDaysLogged >= 2 && (summary.avgCalorieRatio > 115 || summary.avgCarbsRatio > 120)) {
    insights.push({
      id: 'calorie-carb-surplus',
      status: 'warning',
      title: '饮食热量或碳水摄入偏高，可能抵消爬楼梯消耗',
      evidence: `已记录天数平均热量达成 ${summary.avgCalorieRatio}%（碳水达成 ${summary.avgCarbsRatio}%），高于公式目标线。`,
      suggestion:
        '优先排查精制主食、含糖饮品或零食；可在饮食模块切换为「低碳燃脂日」公式，或将晚间主食替换为高纤维低卡食材。',
    });
  }

  // 3. 蛋白质不足提醒
  if (summary.dietDaysLogged >= 2 && summary.avgProteinRatio < 80) {
    insights.push({
      id: 'low-protein',
      status: 'warning',
      title: '蛋白质摄入不足，易出现掉肌或饥饿反弹',
      evidence: `平均蛋白质仅达成目标的 ${summary.avgProteinRatio}%（建议至少达到 85% 以上）。`,
      suggestion:
        '在食物库中选择鸡胸肉、鸡蛋、无糖希腊酸奶或豆腐等高蛋白食物补齐缺口，能提升饱腹感并保护基础代谢。',
    });
  }

  // 4. 爬楼梯有氧执行不足
  if (summary.stairCompletionRate < 50) {
    insights.push({
      id: 'low-cardio',
      status: 'neutral',
      title: '爬楼梯达标率偏低，有氧缺口尚未充分打开',
      evidence: `近 ${rangeDays} 天中仅 ${summary.stairCompletedDays} 天完成 30 分钟爬楼梯（达标率 ${summary.stairCompletionRate}%）。`,
      suggestion:
        '建议每天固定时段打开计时器完成 30 分钟爬楼梯，并将心率控制在 110 ~ 150 BPM 的高效燃脂区间；也可分两次各 15 分钟累计完成。',
    });
  } else if (summary.stairCompletionRate >= 70) {
    insights.push({
      id: 'cardio-solid',
      status: 'positive',
      title: '爬楼梯运动习惯稳定，有氧耐力正在建立',
      evidence: `近 ${rangeDays} 天累计爬楼梯 ${summary.totalStairMinutes} 分钟，达标率 ${summary.stairCompletionRate}%（当前连续达标 ${summary.currentStreak} 天）。`,
      suggestion:
        '若心率低于 110 BPM 可略微加快步频；若超过 150 BPM 请放慢节奏并注意膝盖缓冲。',
    });
  }

  // 5. 疑似平台期排查（执行度高但体重几乎停滞）
  if (
    summary.weightDeltaKg !== null &&
    Math.abs(summary.weightDeltaKg) <= 0.25 &&
    summary.dietDaysLogged >= 5 &&
    summary.dietAdherenceRate >= 75 &&
    summary.stairCompletionRate >= 70 &&
    (summary.latestWeightKg ?? profile.currentWeightKg) > profile.targetWeightKg + 0.5
  ) {
    insights.push({
      id: 'plateau-check',
      status: 'info',
      title: '高执行度下的疑似体重平台期',
      evidence: `饮食达标 ${summary.dietAdherenceRate}% 且爬楼梯达标 ${summary.stairCompletionRate}%，但体重波动仅 ${summary.weightDeltaKg} kg。`,
      suggestion:
        '① 排查炒菜用油、酱料等隐形热量是否漏记；② 检查是否处于高盐饮食或生理期储水；③ 可尝试在饮食模块自建公式微调碳水系数（如 -0.2 g/kg）或安排 1 天高碳恢复日激活代谢。',
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'steady-state',
      status: 'info',
      title: '各项指标处于平稳积累阶段',
      evidence: `已记录 ${summary.dietDaysLogged} 天饮食、累计 ${summary.totalStairMinutes} 分钟爬楼梯。`,
      suggestion: '继续保持连续 7 天每日记录晨起体重，以获得更精确的 7 日趋势均线对比。',
    });
  }

  return insights;
}
