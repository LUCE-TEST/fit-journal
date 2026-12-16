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

  const diffToTarget =
    Math.round((profile.currentWeightKg - profile.targetWeightKg) * 10) / 10;

  return (
    <div className="space-y-6">
      {/* 顶部标题与周期切换 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            统计与体重归因分析
          </h1>
          <p className="mt-1 text-xs text-muted">
            结合每日饮食宏量达成率与 30 分钟爬楼梯执行度，分析体重变化原因
          </p>
        </div>

        <div className="inline-flex self-start rounded-2xl border border-line bg-sunken p-1">
          {([7, 30, 90] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                rangeDays === days
                  ? 'bg-white text-ink'
                  : 'text-muted'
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
          className="flex items-center justify-between gap-3 rounded-3xl border border-line bg-white p-4"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/12 text-accent">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-muted">记录今日体重 (同步更新饮食公式)</div>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.1"
                  min="25"
                  max="300"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="w-24 rounded-xl border border-line bg-canvas px-3 py-1.5 text-sm font-semibold outline-none focus:border-accent"
                />
                <span className="text-xs text-muted">kg</span>
              </div>
            </div>
          </div>
          <button
            type="submit"
            className="shrink-0 whitespace-nowrap rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-strong"
          >
            打卡体重
          </button>
        </form>

        <form
          onSubmit={handleUpdateTarget}
          className="flex items-center justify-between gap-3 rounded-3xl border border-line bg-white p-4"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-carbs/12 text-carbs">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-muted">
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
                  className="w-24 rounded-xl border border-line bg-canvas px-3 py-1.5 text-sm font-semibold outline-none focus:border-carbs"
                />
                <span className="text-xs text-muted">kg</span>
              </div>
            </div>
          </div>
          <button
            type="submit"
            className="shrink-0 whitespace-nowrap rounded-xl border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-sunken"
          >
            保存目标
          </button>
        </form>
      </div>

      {/* 4 项核心摘要指标 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-3xl border border-line bg-white p-4">
          <div className="text-xs text-muted">周期体重变化</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xl font-semibold text-ink">
            {analysis.summary.weightDeltaKg !== null ? (
              <>
                {analysis.summary.weightDeltaKg <= 0 ? (
                  <TrendingDown className="h-5 w-5 text-accent" />
                ) : (
                  <TrendingUp className="h-5 w-5 text-protein" />
                )}
                <span>
                  {analysis.summary.weightDeltaKg > 0 ? '+' : ''}
                  {analysis.summary.weightDeltaKg} kg
                </span>
              </>
            ) : (
              <span className="text-base text-muted">待积累</span>
            )}
          </div>
          <div className="mt-1 text-xs text-muted">
            {analysis.summary.weeklyRateKg !== null
              ? `折合 ${analysis.summary.weeklyRateKg > 0 ? '+' : ''}${analysis.summary.weeklyRateKg} kg/周`
              : '至少需 2 天体重数据'}
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-white p-4">
          <div className="text-xs text-muted">饮食热量达标率</div>
          <div className="mt-1.5 text-xl font-semibold text-ink">
            {analysis.summary.dietAdherenceRate}%
          </div>
          <div className="mt-1 text-xs text-muted">
            已记 {analysis.summary.dietDaysLogged} 天 · 均摄入{' '}
            {analysis.summary.avgCalorieRatio}%
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-white p-4">
          <div className="text-xs text-muted">爬楼梯 30m 达标率</div>
          <div className="mt-1.5 text-xl font-semibold text-accent">
            {analysis.summary.stairCompletionRate}%
          </div>
          <div className="mt-1 text-xs text-muted">
            达标 {analysis.summary.stairCompletedDays} 天 · 共{' '}
            {analysis.summary.totalStairMinutes} 分钟
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-white p-4">
          <div className="text-xs text-muted">宏量结构平均达成</div>
          <div className="mt-1.5 text-sm font-semibold text-ink">
            碳 {analysis.summary.avgCarbsRatio}% · 蛋{' '}
            {analysis.summary.avgProteinRatio}%
          </div>
          <div className="mt-1 text-xs text-muted">
            脂肪平均达成 {analysis.summary.avgFatRatio}%
          </div>
        </div>
      </div>

      {/* 智能归因分析面板 */}
      <div className="rounded-3xl border border-line bg-white p-5">
        <div className="mb-3.5 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          <h2 className="text-base font-semibold text-ink">
            运动 × 饮食综合体重分析
          </h2>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {analysis.insights.map((item) => {
            const tone =
              item.status === 'positive'
                ? {
                    wrap: 'border-accent/25 bg-accent-soft/60',
                    icon: <CheckCircle2 className="h-4 w-4 text-accent" />,
                    title: 'text-accent-strong',
                  }
                : item.status === 'warning'
                  ? {
                      wrap: 'border-protein/25 bg-protein-soft/75',
                      icon: <AlertCircle className="h-4 w-4 text-protein" />,
                      title: 'text-protein-strong',
                    }
                  : {
                      wrap: 'border-line bg-canvas',
                      icon: <Info className="h-4 w-4 text-carbs" />,
                      title: 'text-ink',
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
                    <p className="mt-1 text-xs text-muted">
                      <span className="font-medium text-ink">依据：</span>
                      {item.evidence}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink">
                      <span className="font-medium text-accent">建议：</span>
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
        <div className="rounded-3xl border border-line bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink">
                体重变化与 7 日均线
              </h2>
              <p className="text-xs text-muted">
                实线为 7 日平滑均线，虚线为目标体重 ({profile.targetWeightKg} kg)
              </p>
            </div>
          </div>

          {weightLogs.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-subtle px-5 text-center">
              <Scale className="h-7 w-7 text-accent" />
              <p className="mt-2.5 text-sm font-semibold text-ink">
                尚未记录真实体重
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                在上方输入今天的真实体重点击「打卡体重」，连续记录 2 天即可生成趋势曲线与 7 日均线。
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="#EBE4D8" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#655E55' }}
                    axisLine={{ stroke: '#E2DACE' }}
                  />
                  <YAxis
                    domain={['dataMin - 1.5', 'dataMax + 1.5']}
                    tick={{ fontSize: 12, fill: '#655E55' }}
                    axisLine={{ stroke: '#E2DACE' }}
                    width={38}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2DACE',
                      borderRadius: '14px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine
                    y={profile.targetWeightKg}
                    stroke="#B56E00"
                    strokeDasharray="4 4"
                  />
                  <Line
                    type="monotone"
                    dataKey="weightKg"
                    name="当日体重(kg)"
                    stroke="#C44530"
                    strokeWidth={1.75}
                    dot={{ r: 3.5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="weight7dAvg"
                    name="7日均线(kg)"
                    stroke="#345C40"
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-line bg-white p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-ink">
              每日热量摄入 vs 公式预算
            </h2>
            <p className="text-xs text-muted">
              对比实际摄入热量与体重公式算出的每日预算
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="#EBE4D8" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#655E55' }}
                  axisLine={{ stroke: '#E2DACE' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#655E55' }}
                  axisLine={{ stroke: '#E2DACE' }}
                  width={42}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2DACE',
                    borderRadius: '14px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="targetKcal"
                  name="目标预算(kcal)"
                  fill="#E2DACE"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="intakeKcal"
                  name="实际摄入(kcal)"
                  fill="#B56E00"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 近 28 天爬楼梯打卡热力图 */}
      <div className="rounded-3xl border border-line bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">
              近 28 天爬楼梯打卡热力日历
            </h2>
            <p className="text-xs text-muted">
              每日完成 30 分钟爬楼梯即显示深鼠尾草绿
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-sunken" />
              未打卡
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-accent-line" />
              部分完成
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-accent" />
              已达标 (≥30m)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:grid-cols-14">
          {analysis.heatmap28.map((cell) => (
            <div
              key={cell.date}
              title={`${cell.date} · 爬楼梯 ${cell.minutes} 分钟`}
              className={`flex flex-col items-center justify-center rounded-xl py-2.5 text-xs font-medium transition ${
                cell.level === 'complete'
                  ? 'bg-accent text-white'
                  : cell.level === 'partial'
                    ? 'bg-accent-line text-ink'
                    : 'bg-sunken text-muted'
              }`}
            >
              <span>{formatShortMonthDay(cell.date)}</span>
              <span className="mt-0.5 text-xs opacity-85">
                {cell.minutes > 0 ? `${Math.round(cell.minutes)}m` : '-'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
