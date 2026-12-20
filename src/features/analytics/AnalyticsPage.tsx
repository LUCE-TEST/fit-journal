import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Scale,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyzeProgress } from '../../lib/analytics/analyzer';
import { formatShortMonthDay, todayString } from '../../lib/date';
import { useApp } from '../../store/AppContext';

export const AnalyticsPage: React.FC = () => {
  const {
    profile,
    formulas,
    mealLogs,
    workoutLogs,
    weightLogs,
    updateWeight,
    updateTargetWeight,
  } = useApp();

  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [weightInput, setWeightInput] = useState(
    String(profile.currentWeightKg)
  );
  const [targetInput, setTargetInput] = useState(
    String(profile.targetWeightKg)
  );

  const analysis = useMemo(() => {
    return analyzeProgress({
      weightLogs,
      mealLogs,
      workoutLogs,
      formulas,
      profile,
      rangeDays,
      today: todayString(),
    });
  }, [formulas, mealLogs, profile, rangeDays, weightLogs, workoutLogs]);

  const chartData = useMemo(() => {
    return analysis.series.map((p) => ({
      ...p,
      label: formatShortMonthDay(p.date),
    }));
  }, [analysis.series]);

  const handleLogWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(weightInput);
    if (!Number.isFinite(num) || num < 25 || num > 300) return;
    await updateWeight(Math.round(num * 10) / 10, todayString());
  };

  const handleUpdateTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetInput);
    if (!Number.isFinite(num) || num < 25 || num > 300) return;
    await updateTargetWeight(Math.round(num * 10) / 10);
  };

  const weightStats = useMemo(() => {
    const vals = analysis.series
      .map((p) => p.weightKg)
      .filter((v): v is number => v !== null);
    if (vals.length === 0) {
      return { count: 0, min: 0, max: 0, showTargetLine: false };
    }
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const distToTarget = Math.min(
      Math.abs(min - profile.targetWeightKg),
      Math.abs(max - profile.targetWeightKg)
    );
    return {
      count: vals.length,
      min,
      max,
      showTargetLine: distToTarget <= 15,
    };
  }, [analysis.series, profile.targetWeightKg]);

  const yDomain: [number, number] = useMemo(() => {
    if (weightStats.count === 0) return [50, 75];
    const lo = weightStats.showTargetLine
      ? Math.min(weightStats.min, profile.targetWeightKg)
      : weightStats.min;
    const hi = weightStats.showTargetLine
      ? Math.max(weightStats.max, profile.targetWeightKg)
      : weightStats.max;
    return [Math.floor(lo - 1.5), Math.ceil(hi + 1.5)];
  }, [profile.targetWeightKg, weightStats]);

  const hasDietLogsInRange = analysis.summary.dietDaysLogged > 0;
  const hasWorkoutLogsInRange = analysis.summary.totalStairMinutes > 0;

  const diffToTarget =
    Math.round((profile.currentWeightKg - profile.targetWeightKg) * 10) / 10;

  return (
    <div className="space-y-6">
      {/* 顶部标题与周期切换 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#2D2823]">
            统计与体重归因分析
          </h1>
          <p className="mt-1 text-xs text-[#655E55]">
            结合每日饮食宏量达成率与 30 分钟爬楼梯执行度，分析体重变化原因
          </p>
        </div>

        <div className="inline-flex self-start rounded-2xl border border-[#E8E0D5] bg-[#F3EDE4] p-1">
          {([7, 30, 90] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                rangeDays === days
                  ? 'bg-white text-[#2D2823] shadow-2xs'
                  : 'text-[#655E55]'
              }`}
            >
              近 {days} 天
            </button>
          ))}
        </div>
      </div>

      {/* 体重记录 & 目标体重设定 */}
      <div className="grid gap-3 md:grid-cols-2">
        <form
          onSubmit={handleLogWeight}
          className="flex items-center justify-between gap-3 rounded-3xl border border-[#E8E0D5] bg-white p-4 shadow-2xs"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#5C7C5E]/12 text-[#5C7C5E]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-[#655E55]">记录今日体重 (同步更新饮食公式)</div>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.1"
                  min="25"
                  max="300"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="w-24 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-sm font-semibold outline-none focus:border-[#5C7C5E]"
                />
                <span className="text-xs text-[#655E55]">kg</span>
              </div>
            </div>
          </div>
          <button
            type="submit"
            className="shrink-0 whitespace-nowrap rounded-xl bg-[#5C7C5E] px-4 py-2 text-xs font-medium text-white hover:bg-[#4E6B50]"
          >
            打卡体重
          </button>
        </form>

        <form
          onSubmit={handleUpdateTarget}
          className="flex items-center justify-between gap-3 rounded-3xl border border-[#E8E0D5] bg-white p-4 shadow-2xs"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#C98A3E]/12 text-[#C98A3E]">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-[#655E55]">
                目标体重 ·{' '}
                {diffToTarget > 0
                  ? `还差 ${diffToTarget} kg`
                  : diffToTarget < 0
                    ? `已低于目标 ${Math.abs(diffToTarget)} kg`
                    : '已达成目标'}
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.1"
                  min="25"
                  max="300"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="w-24 rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-3 py-1.5 text-sm font-semibold outline-none focus:border-[#C98A3E]"
                />
                <span className="text-xs text-[#655E55]">kg</span>
              </div>
            </div>
          </div>
          <button
            type="submit"
            className="shrink-0 whitespace-nowrap rounded-xl border border-[#E8E0D5] bg-[#F8F5F0] px-4 py-2 text-xs font-medium text-[#2D2823] hover:bg-[#F3EDE4]"
          >
            保存目标
          </button>
        </form>
      </div>

      {/* 4 项核心摘要指标 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4">
          <div className="text-[13px] text-[#655E55]">周期体重变化</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xl font-semibold tabular-nums text-[#2D2823]">
            {analysis.summary.weightDeltaKg !== null ? (
              <>
                {analysis.summary.weightDeltaKg <= 0 ? (
                  <TrendingDown className="h-5 w-5 text-[#5C7C5E]" />
                ) : (
                  <TrendingUp className="h-5 w-5 text-[#B85D43]" />
                )}
                <span>
                  {analysis.summary.weightDeltaKg > 0 ? '+' : ''}
                  {analysis.summary.weightDeltaKg} kg
                </span>
              </>
            ) : (
              <span className="text-base font-medium text-[#655E55]">暂无记录</span>
            )}
          </div>
          <div className="mt-1 text-xs text-[#655E55]">
            {analysis.summary.weeklyRateKg !== null
              ? `折合 ${analysis.summary.weeklyRateKg > 0 ? '+' : ''}${analysis.summary.weeklyRateKg} kg/周`
              : weightLogs.length === 0
                ? '尚未记录真实体重'
                : '至少需 2 天体重数据'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4">
          <div className="text-[13px] text-[#655E55]">饮食热量达标率</div>
          <div className="mt-1.5 text-xl font-semibold tabular-nums text-[#2D2823]">
            {hasDietLogsInRange ? (
              `${analysis.summary.dietAdherenceRate}%`
            ) : (
              <span className="text-base font-medium text-[#655E55]">暂无记录</span>
            )}
          </div>
          <div className="mt-1 text-xs text-[#655E55]">
            {hasDietLogsInRange
              ? `已记 ${analysis.summary.dietDaysLogged} 天 · 均摄入 ${analysis.summary.avgCalorieRatio}%`
              : '记下第 1 餐后自动统计'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4">
          <div className="text-[13px] text-[#655E55]">爬楼梯达标率</div>
          <div className="mt-1.5 text-xl font-semibold tabular-nums text-[#3F5D41]">
            {hasWorkoutLogsInRange ? (
              `${analysis.summary.stairCompletionRate}%`
            ) : (
              <span className="text-base font-medium text-[#655E55]">暂无记录</span>
            )}
          </div>
          <div className="mt-1 text-xs text-[#655E55]">
            {hasWorkoutLogsInRange
              ? `达标 ${analysis.summary.stairCompletedDays} 天 · 共 ${analysis.summary.totalStairMinutes} 分钟`
              : '完成第 1 次爬楼后自动统计'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4">
          <div className="text-[13px] text-[#655E55]">宏量结构平均达成</div>
          <div className="mt-1.5 text-sm font-semibold tabular-nums text-[#2D2823]">
            {hasDietLogsInRange ? (
              <>
                碳 {analysis.summary.avgCarbsRatio}% · 蛋{' '}
                {analysis.summary.avgProteinRatio}%
              </>
            ) : (
              <span className="text-base font-medium text-[#655E55]">暂无记录</span>
            )}
          </div>
          <div className="mt-1 text-xs text-[#655E55]">
            {hasDietLogsInRange
              ? `脂肪平均达成 ${analysis.summary.avgFatRatio}%`
              : '暂无饮食宏量记录'}
          </div>
        </div>
      </div>

      {/* 智能归因分析面板 */}
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs">
        <div className="mb-3.5 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#5C7C5E]" />
          <h2 className="text-base font-semibold text-[#2D2823]">
            运动 × 饮食综合体重分析
          </h2>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {analysis.insights.map((item) => {
            const tone =
              item.status === 'positive'
                ? {
                    wrap: 'border-[#5C7C5E]/25 bg-[#EEF4EE]/60',
                    icon: <CheckCircle2 className="h-4 w-4 text-[#5C7C5E]" />,
                    title: 'text-[#365338]',
                  }
                : item.status === 'warning'
                  ? {
                      wrap: 'border-[#B85D43]/25 bg-[#FDF2EE]/75',
                      icon: <AlertCircle className="h-4 w-4 text-[#B85D43]" />,
                      title: 'text-[#8E402B]',
                    }
                  : {
                      wrap: 'border-[#E8E0D5] bg-[#F8F5F0]',
                      icon: <Info className="h-4 w-4 text-[#C98A3E]" />,
                      title: 'text-[#2D2823]',
                    };

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 ${tone.wrap}`}
              >
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 shrink-0">{tone.icon}</div>
                  <div>
                    <h3 className={`text-sm font-semibold ${tone.title}`}>
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#655E55]">
                      <span className="font-medium text-[#2D2823]">依据：</span>
                      {item.evidence}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#2D2823]">
                      <span className="font-medium text-[#5C7C5E]">建议：</span>
                      {item.suggestion}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 体重趋势 + 热量对比双图 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#2D2823]">
                体重变化与 7 日均线
              </h2>
              <p className="mt-0.5 text-[13px] text-[#655E55]">
                {weightStats.count < 2
                  ? '记录至少 2 天体重后自动生成趋势曲线与 7 日均线'
                  : weightStats.showTargetLine
                    ? `实线为 7 日均线，虚线为目标体重 (${profile.targetWeightKg} kg)`
                    : `实线为 7 日均线 · 目标体重 ${profile.targetWeightKg} kg（在当前纵轴范围外）`}
              </p>
            </div>
          </div>

          {weightStats.count === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] px-5 text-center">
              <Scale className="h-7 w-7 text-[#655E55]" />
              <p className="mt-3 text-sm font-semibold text-[#2D2823]">
                还没有真实体重记录
              </p>
              <p className="mt-1 text-[13px] text-[#655E55]">
                默认值 {profile.currentWeightKg} kg 仅作示例，未计入趋势。点击上方「打卡体重」记录第一次真实数据。
              </p>
            </div>
          ) : weightStats.count === 1 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#D8CEC0] bg-[#FAF7F2] px-5 text-center">
              <div className="text-3xl font-bold tabular-nums text-[#2D2823]">
                {weightStats.min}{' '}
                <span className="text-sm font-medium text-[#655E55]">kg</span>
              </div>
              <p className="mt-2 text-sm font-medium text-[#2D2823]">
                已记录 1 天体重
              </p>
              <p className="mt-1 text-[13px] text-[#655E55]">
                再记录 1 天即可对比变化方向并画出趋势曲线（目标 {profile.targetWeightKg} kg）。
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="#EFE8DD" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#655E55' }}
                    axisLine={{ stroke: '#E8E0D5' }}
                  />
                  <YAxis
                    domain={yDomain}
                    tick={{ fontSize: 12, fill: '#655E55' }}
                    axisLine={{ stroke: '#E8E0D5' }}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E8E0D5',
                      borderRadius: '14px',
                      fontSize: '13px',
                    }}
                  />
                  {weightStats.showTargetLine && (
                    <ReferenceLine
                      y={profile.targetWeightKg}
                      stroke="#C98A3E"
                      strokeDasharray="4 4"
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="weightKg"
                    name="当日体重(kg)"
                    stroke="#B85D43"
                    strokeWidth={1.5}
                    dot={{ r: 3 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="weight7dAvg"
                    name="7日均线(kg)"
                    stroke="#5C7C5E"
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#2D2823]">
              每日热量摄入 vs 公式预算
            </h2>
            <p className="text-xs text-[#655E55]">
              对比实际摄入热量与体重公式算出的每日预算
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="#EFE8DD" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#655E55' }}
                  axisLine={{ stroke: '#E8E0D5' }}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#655E55' }}
                  axisLine={{ stroke: '#E8E0D5' }}
                  width={42}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E8E0D5',
                    borderRadius: '14px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="targetKcal"
                  name="目标预算(kcal)"
                  fill="#E8E0D5"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="intakeKcal"
                  name="实际摄入(kcal)"
                  fill="#C98A3E"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 近 28 天爬楼梯打卡热力图 */}
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#2D2823]">
              近 28 天爬楼梯打卡热力日历
            </h2>
            <p className="text-xs text-[#655E55]">
              每日完成 30 分钟爬楼梯即显示深鼠尾草绿
            </p>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#655E55]">
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-[#F3EDE4]" />
              未打卡
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-[#B9CBB9]" />
              部分完成
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-[#5C7C5E]" />
              已达标 (≥30m)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:grid-cols-14">
          {analysis.heatmap28.map((cell) => (
            <div
              key={cell.date}
              title={`${cell.date} · 爬楼梯 ${cell.minutes} 分钟`}
              className={`flex flex-col items-center justify-center rounded-xl py-2.5 text-[11px] font-medium transition ${
                cell.level === 'complete'
                  ? 'bg-[#5C7C5E] text-white'
                  : cell.level === 'partial'
                    ? 'bg-[#C4D4C4] text-[#2D2823]'
                    : 'bg-[#F3EDE4] text-[#655E55]'
              }`}
            >
              <span>{formatShortMonthDay(cell.date)}</span>
              <span className="mt-0.5 text-[10px] opacity-85">
                {cell.minutes > 0 ? `${Math.round(cell.minutes)}m` : '-'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
