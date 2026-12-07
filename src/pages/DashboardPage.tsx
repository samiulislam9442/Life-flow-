import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Pause,
  Play,
  Plus,
  SkipForward,
  Edit3,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import {
  formatClockTime,
  formatDayName,
  formatDisplayDate,
  formatDurationMinutes,
  formatDurationSeconds,
  formatHMS,
  getGreeting,
} from '../lib/time.ts';
import type { Activity, DailyRoutine, DaySummaryStats } from '../types/lifeflow.ts';
import type { NavSection } from '../components/AppShell.tsx';

interface DashboardPageProps {
  onQuickAdd: () => void;
  onEditActivity: (act: Activity) => void;
  onNavigate: (section: NavSection) => void;
}

export function DashboardPage({ onQuickAdd, onEditActivity, onNavigate }: DashboardPageProps) {
  const {
    user,
    settings,
    todayStr,
    activeSession,
    activeActivity,
    liveElapsedSeconds,
    startActivityTimer,
    pauseTimer,
    resumeTimer,
    completeTimer,
    skipTimer,
    dataRevision,
    bumpRevision,
    isDark,
  } = useAuth();
  const { showToast } = useToast();

  const [routine, setRoutine] = useState<DailyRoutine | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [stats, setStats] = useState<DaySummaryStats | null>(null);
  const [loading, setLoading] = useState(true);

  const loadToday = useCallback(async () => {
    try {
      const res = await apiFetch<{
        routine: DailyRoutine | null;
        activities: Activity[];
        stats: DaySummaryStats;
      }>(`/api/routines?date=${todayStr}`);
      setRoutine(res.routine);
      setActivities(res.activities);
      setStats(res.stats);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load today’s schedule', 'error');
    } finally {
      setLoading(false);
    }
  }, [todayStr, showToast]);

  useEffect(() => {
    loadToday();
  }, [loadToday, dataRevision]);

  const handleQuickComplete = async (act: Activity) => {
    try {
      await apiFetch(`/api/activities/${act.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' }),
      });
      bumpRevision();
      showToast(`Completed: ${act.title}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update activity', 'error');
    }
  };

  const handleQuickSkip = async (act: Activity) => {
    try {
      await apiFetch(`/api/activities/${act.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'skipped' }),
      });
      bumpRevision();
      showToast(`Skipped: ${act.title}`, 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not skip activity', 'error');
    }
  };

  const nextPlanned = useMemo(
    () => activities.find((a) => a.status === 'planned') || null,
    [activities]
  );

  const chartTimeComparison = useMemo(() => {
    return activities.slice(0, 8).map((a) => ({
      name: a.title.length > 14 ? `${a.title.slice(0, 14)}…` : a.title,
      Planned: a.plannedMinutes,
      Actual:
        activeActivity?.id === a.id
          ? Math.round(liveElapsedSeconds / 60)
          : Math.round(a.actualSeconds / 60),
    }));
  }, [activities, activeActivity, liveElapsedSeconds]);

  const categoryDistribution = useMemo(() => {
    const map = new Map<string, { name: string; value: number; color: string }>();
    for (const a of activities) {
      const secs = activeActivity?.id === a.id ? liveElapsedSeconds : a.actualSeconds;
      const mins = secs > 0 ? Math.max(1, Math.round(secs / 60)) : a.plannedMinutes;
      const existing = map.get(a.categoryNameSnapshot) || {
        name: a.categoryNameSnapshot,
        value: 0,
        color: a.categoryColorSnapshot,
      };
      existing.value += mins;
      map.set(a.categoryNameSnapshot, existing);
    }
    return Array.from(map.values());
  }, [activities, activeActivity, liveElapsedSeconds]);

  const greeting = getGreeting(settings?.timezone);
  const timeFmt = settings?.timeFormat || '12h';

  // Active timer progress
  const activePlannedSec = activeActivity ? activeActivity.plannedMinutes * 60 : 0;
  const activeProgressPct =
    activePlannedSec > 0 ? Math.min(100, Math.round((liveElapsedSeconds / activePlannedSec) * 100)) : 0;
  const activeRemainingSec = activePlannedSec - liveElapsedSeconds;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{formatDayName(todayStr)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDisplayDate(todayStr, settings?.dateFormat)}</span>
            {routine?.dailyGoal && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#0D904F] dark:text-emerald-400 font-medium">Goal: {routine.dailyGoal}</span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            {greeting}, {user?.displayName.split(' ')[0]}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Small, timed focus blocks compound every week. Keep your attention on one task at a time.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('routine')}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Edit Routine
          </button>
          <button
            type="button"
            onClick={onQuickAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Quick Add Activity</span>
          </button>
        </div>
      </section>

      {/* Daily Statistics (8 concise metrics) */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <section aria-label="Daily Statistics" className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Planned Activities" value={String(stats?.totalPlannedActivities ?? 0)} />
          <StatCard label="Completed" value={String(stats?.completedActivities ?? 0)} accent />
          <StatCard label="Remaining" value={String(stats?.remainingActivities ?? 0)} />
          <StatCard label="Completion Rate" value={`${stats?.completionPercentage ?? 0}%`} accent />
          <StatCard label="Planned Study Time" value={formatDurationMinutes(stats?.totalPlannedStudyMinutes ?? 0)} />
          <StatCard label="Actual Study Time" value={formatDurationSeconds(stats?.actualStudySeconds ?? 0)} />
          <StatCard label="Productive Time" value={formatDurationSeconds(stats?.productiveSeconds ?? 0)} />
          <StatCard label="Break & Rest Time" value={formatDurationSeconds(stats?.breakSeconds ?? 0)} />
        </section>
      )}

      {/* Main Split: Today's Schedule & Current Activity Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Current Activity / Live Timer */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Current Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('running')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D904F] dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              <span>Focus View</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeSession && activeActivity ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: activeActivity.categoryColorSnapshot }}
                  />
                  <span>{activeActivity.categoryNameSnapshot}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeSession.state === 'running' ? 'Running' : 'Paused'}</span>
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-1">
                  {activeActivity.title}
                </h3>
              </div>

              <div className="py-4 px-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-1">
                <p className="font-mono text-4xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {formatHMS(liveElapsedSeconds)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Planned {formatDurationMinutes(activeActivity.plannedMinutes)}
                  {' · '}
                  {activeRemainingSec >= 0
                    ? `${formatDurationSeconds(activeRemainingSec)} remaining`
                    : `${formatDurationSeconds(Math.abs(activeRemainingSec))} overtime`}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Progress</span>
                  <span>{activeProgressPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#0D904F] transition-all"
                    style={{ width: `${activeProgressPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                {activeSession.state === 'running' ? (
                  <button
                    type="button"
                    onClick={pauseTimer}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resumeTimer}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-sm font-medium text-white"
                  >
                    <Play className="w-4 h-4" />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={completeTimer}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-sm font-medium text-white"
                >
                  <Check className="w-4 h-4" />
                  <span>Complete</span>
                </button>

                <button
                  type="button"
                  onClick={skipTimer}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>Skip</span>
                </button>
              </div>
            </div>
          ) : nextPlanned ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: nextPlanned.categoryColorSnapshot }}
                  />
                  <span>Next Scheduled</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatClockTime(nextPlanned.startTime, timeFmt)} – {formatClockTime(nextPlanned.endTime, timeFmt)}
                  </span>
                </div>
                <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {nextPlanned.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {nextPlanned.categoryNameSnapshot} · Planned {formatDurationMinutes(nextPlanned.plannedMinutes)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startActivityTimer(nextPlanned.id)}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-sm font-medium transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Activity Timer</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickComplete(nextPlanned)}
                  title="Mark completed"
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center space-y-3">
              <Clock className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900 dark:text-white">No pending activities</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add a study block or apply a saved routine template to start tracking.
                </p>
              </div>
              <button
                type="button"
                onClick={onQuickAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>Add Activity</span>
              </button>
            </div>
          )}
        </section>

        {/* Today's Schedule Timeline */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Today’s Schedule
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {routine?.title || 'Daily Timeline'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('routine')}
              className="text-xs font-medium text-[#0D904F] dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Manage Full Routine
            </button>
          </div>

          {activities.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No activities planned for today yet.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onQuickAdd}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white"
                >
                  Add First Activity
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('routine')}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Load Template
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activities.map((act) => {
                const isRunningThis = activeActivity?.id === act.id;
                const displayActual = isRunningThis ? liveElapsedSeconds : act.actualSeconds;
                return (
                  <div
                    key={act.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                        style={{ backgroundColor: act.categoryColorSnapshot }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            act.status === 'completed'
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {act.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          <span>
                            {act.isUnscheduled
                              ? 'Unscheduled'
                              : `${formatClockTime(act.startTime, timeFmt)} – ${formatClockTime(act.endTime, timeFmt)}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Planned {formatDurationMinutes(act.plannedMinutes)}</span>
                          {displayActual > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#0D904F] dark:text-emerald-400 font-medium">
                                Actual {formatDurationSeconds(displayActual)}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{act.categoryNameSnapshot}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{act.priority} priority</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize font-medium">{act.status}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pl-5 sm:pl-0">
                      {(act.status === 'planned' || act.status === 'paused') && !isRunningThis && (
                        <button
                          type="button"
                          onClick={() => startActivityTimer(act.id)}
                          title="Start timer"
                          aria-label={`Start timer for ${act.title}`}
                          className="p-2 rounded-lg text-[#0D904F] dark:text-emerald-400 hover:bg-[#0D904F]/10 transition-colors"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      )}
                      {act.status !== 'completed' && !isRunningThis && (
                        <button
                          type="button"
                          onClick={() => handleQuickComplete(act)}
                          title="Mark completed"
                          aria-label={`Complete ${act.title}`}
                          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                      {act.status === 'planned' && !isRunningThis && (
                        <button
                          type="button"
                          onClick={() => handleQuickSkip(act)}
                          title="Skip activity"
                          aria-label={`Skip ${act.title}`}
                          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <SkipForward className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditActivity(act)}
                        title="Edit activity"
                        aria-label={`Edit ${act.title}`}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Progress Overview Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Planned vs Actual Time (Minutes)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compare scheduled time blocks against actual logged work
              </p>
            </div>
          </div>

          {chartTimeComparison.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              Schedule activities today to compare planned vs actual minutes.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartTimeComparison} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Planned" fill={isDark ? '#334155' : '#CBD5E1'} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Actual" fill="#0D904F" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Category Time Distribution
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Where your time goes across today’s categories
            </p>
          </div>

          {categoryDistribution.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              No category data logged yet today.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {categoryDistribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => [`${val} min`, 'Time']}
                      contentStyle={{
                        backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                        borderColor: isDark ? '#1E293B' : '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {categoryDistribution.map((c) => (
                  <div key={c.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate text-slate-700 dark:text-slate-300">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {formatDurationMinutes(c.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1.5">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{label}</p>
      <p
        className={`font-display text-2xl font-bold tabular-nums ${
          accent ? 'text-[#0D904F] dark:text-emerald-400' : 'text-slate-900 dark:text-white'
        }`}
      >
        {value}
      </p>
    </div>
  );
}
