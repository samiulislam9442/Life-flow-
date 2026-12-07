import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { endOfMonth, format, parseISO, startOfMonth, subDays } from 'date-fns';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDurationMinutes } from '../lib/time.ts';

type RangeMode = 'daily' | 'weekly' | 'monthly' | 'custom';

interface AnalyticsResponse {
  summary: {
    totalActivities: number;
    completedActivities: number;
    missedOrSkippedActivities: number;
    plannedTotalMinutes: number;
    actualTotalMinutes: number;
    studyMinutes: number;
    productiveMinutes: number;
    breakMinutes: number;
    distractionMinutes: number;
    completionPercentage: number;
    habitCheckIns: number;
    habitPossible: number;
    goalsTotal: number;
    goalsCompleted: number;
  };
  dailySeries: Array<{
    date: string;
    label: string;
    plannedMinutes: number;
    actualMinutes: number;
    productiveMinutes: number;
    studyMinutes: number;
    breakMinutes: number;
    distractionMinutes: number;
    completionRate: number;
    completedCount: number;
    missedCount: number;
    totalCount: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    color: string;
    type: string;
    actualMinutes: number;
    plannedMinutes: number;
    targetMinutes: number;
  }>;
  mostProductiveDay: { date: string; label: string; productiveMinutes: number } | null;
  leastProductiveDay: { date: string; label: string; productiveMinutes: number } | null;
  previousComparison: {
    productiveMinutes: number;
    studyMinutes: number;
    completionPercentage: number;
    completedActivities: number;
  } | null;
}

export function AnalyticsPage() {
  const { todayStr, isDark, dataRevision } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<RangeMode>('weekly');
  const [customStart, setCustomStart] = useState(format(subDays(parseISO(todayStr), 6), 'yyyy-MM-dd'));
  const [customEnd, setCustomEnd] = useState(todayStr);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const getDates = useCallback(() => {
    const today = parseISO(todayStr);
    if (mode === 'daily') {
      const prev = format(subDays(today, 1), 'yyyy-MM-dd');
      return { startDate: todayStr, endDate: todayStr, prevStartDate: prev, prevEndDate: prev };
    }
    if (mode === 'weekly') {
      const start = format(subDays(today, 6), 'yyyy-MM-dd');
      const prevEnd = format(subDays(today, 7), 'yyyy-MM-dd');
      const prevStart = format(subDays(today, 13), 'yyyy-MM-dd');
      return { startDate: start, endDate: todayStr, prevStartDate: prevStart, prevEndDate: prevEnd };
    }
    if (mode === 'monthly') {
      const start = format(startOfMonth(today), 'yyyy-MM-dd');
      const end = format(endOfMonth(today), 'yyyy-MM-dd');
      const prevMonthAnchor = subDays(startOfMonth(today), 1);
      const prevStart = format(startOfMonth(prevMonthAnchor), 'yyyy-MM-dd');
      const prevEnd = format(endOfMonth(prevMonthAnchor), 'yyyy-MM-dd');
      return { startDate: start, endDate: end, prevStartDate: prevStart, prevEndDate: prevEnd };
    }
    return { startDate: customStart, endDate: customEnd, prevStartDate: null, prevEndDate: null };
  }, [mode, todayStr, customStart, customEnd]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const { startDate, endDate, prevStartDate, prevEndDate } = getDates();
      const params = new URLSearchParams({ startDate, endDate });
      if (prevStartDate && prevEndDate) {
        params.set('prevStartDate', prevStartDate);
        params.set('prevEndDate', prevEndDate);
      }
      const res = await apiFetch<AnalyticsResponse>(`/api/analytics?${params.toString()}`);
      setData(res);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load analytics', 'error');
    } finally {
      setLoading(false);
    }
  }, [getDates, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, dataRevision]);

  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#1E293B' : '#E2E8F0',
    borderRadius: '8px',
    fontSize: '12px',
  };

  const axisTick = { fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' };

  const habitConsistencyPct =
    data && data.summary.habitPossible > 0
      ? Math.round((data.summary.habitCheckIns / data.summary.habitPossible) * 100)
      : 0;

  const prodDelta =
    data?.previousComparison
      ? data.summary.productiveMinutes - data.previousComparison.productiveMinutes
      : null;

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['daily', 'weekly', 'monthly', 'custom'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                mode === m
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {mode === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
            />
          </div>
        )}
      </section>

      {loading || !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBox
              label="Productive Time"
              value={formatDurationMinutes(data.summary.productiveMinutes)}
              sub={
                prodDelta !== null
                  ? `${prodDelta >= 0 ? '+' : ''}${formatDurationMinutes(Math.abs(prodDelta))} vs prior period`
                  : undefined
              }
              accent
            />
            <MetricBox
              label="Study & Coding Time"
              value={formatDurationMinutes(data.summary.studyMinutes)}
              sub={`Distraction: ${formatDurationMinutes(data.summary.distractionMinutes)}`}
            />
            <MetricBox
              label="Task Completion"
              value={`${data.summary.completionPercentage}%`}
              sub={`${data.summary.completedActivities} done · ${data.summary.missedOrSkippedActivities} missed/skipped`}
              accent
            />
            <MetricBox
              label="Habit Consistency"
              value={`${habitConsistencyPct}%`}
              sub={`Goals completed: ${data.summary.goalsCompleted}/${data.summary.goalsTotal}`}
            />
          </section>

          {/* Productive Day Insights */}
          {(data.mostProductiveDay || data.leastProductiveDay) && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {data.mostProductiveDay && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Most Productive Day</p>
                    <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {data.mostProductiveDay.date}
                    </p>
                  </div>
                  <p className="font-mono text-lg font-bold text-[#0D904F] tabular-nums">
                    {formatDurationMinutes(data.mostProductiveDay.productiveMinutes)}
                  </p>
                </div>
              )}
              {data.leastProductiveDay && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Lowest Productive Day</p>
                    <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {data.leastProductiveDay.date}
                    </p>
                  </div>
                  <p className="font-mono text-lg font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    {formatDurationMinutes(data.leastProductiveDay.productiveMinutes)}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bar Chart: Daily Productive vs Distraction/Break Time */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Daily Productive vs Distraction Time (min)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailySeries}>
                    <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="productiveMinutes" name="Productive" fill="#0D904F" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="distractionMinutes" name="Distraction" fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Line Chart: Completion Rate Trend */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Task Completion Rate (%)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.dailySeries}>
                    <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line
                      type="monotone"
                      dataKey="completionRate"
                      name="Completion %"
                      stroke="#0D904F"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Area Chart: Study Hours Trend */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Study & Coding Trend (min)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailySeries}>
                    <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area
                      type="monotone"
                      dataKey="studyMinutes"
                      name="Study Minutes"
                      stroke="#0284C7"
                      fill="#0284C7"
                      fillOpacity={0.18}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Planned vs Actual Comparison */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Planned vs Actual Total Time (min)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailySeries}>
                    <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="plannedMinutes" name="Planned" fill={isDark ? '#334155' : '#CBD5E1'} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actualMinutes" name="Actual" fill="#0D904F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Category Distribution Pie + Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Category Distribution (Saved Activity Records)
            </h2>
            {data.categoryBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No recorded activities in this date range.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5 h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.categoryBreakdown}
                        dataKey="actualMinutes"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {data.categoryBreakdown.map((c) => (
                          <Cell key={c.name} fill={c.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => [`${val} min`, 'Actual']} contentStyle={tooltipStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="lg:col-span-7 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-4 font-medium">Category</th>
                        <th className="py-2 px-3 font-medium">Type</th>
                        <th className="py-2 px-3 text-right font-medium">Planned</th>
                        <th className="py-2 pl-3 text-right font-medium">Actual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.categoryBreakdown.map((c) => (
                        <tr key={c.name}>
                          <td className="py-2.5 pr-4 flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                            <span className="font-medium text-slate-900 dark:text-slate-100">{c.name}</span>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-500 capitalize">{c.type}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-500">
                            {formatDurationMinutes(c.plannedMinutes)}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatDurationMinutes(c.actualMinutes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function MetricBox({
  label,
  value,
  sub,
  accent = false,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p
        className={`font-display text-2xl font-bold tabular-nums ${
          accent ? 'text-[#0D904F] dark:text-emerald-400' : 'text-slate-900 dark:text-white'
        }`}
      >
        {value}
      </p>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{sub}</p>}
    </div>
  );
}
