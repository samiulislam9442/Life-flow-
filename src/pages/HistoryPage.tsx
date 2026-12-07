import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Calendar, EyeOff, Eye } from 'lucide-react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import {
  formatClockTime,
  formatDayName,
  formatDisplayDate,
  formatDurationMinutes,
  formatDurationSeconds,
} from '../lib/time.ts';
import type { Activity, DailyReflection, DailyRoutine, DaySummaryStats } from '../types/lifeflow.ts';

interface CalendarDaySummary extends DaySummaryStats {
  hasReflection: boolean;
}












interface ReflectionFieldProps {
  label: string;
  value: string;
}

function ReflectionField({ label, value }: ReflectionFieldProps) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-2">
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
        {label}
      </p>

      <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-6">
        {value?.trim() || (
          <span className="italic text-slate-400">Not provided</span>
        )}
      </p>
    </div>
  );
}













export function HistoryPage() {
  const { todayStr, settings, categories, dataRevision } = useAuth();
  const { showToast } = useToast();

  const [monthDate, setMonthDate] = useState(() => startOfMonth(parseISO(todayStr)));
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [calendarDays, setCalendarDays] = useState<CalendarDaySummary[]>([]);
  const [matchingActivities, setMatchingActivities] = useState<Activity[]>([]);

  // Historical detail for selectedDate
  const [detailRoutine, setDetailRoutine] = useState<DailyRoutine | null>(null);
  const [detailActivities, setDetailActivities] = useState<Activity[]>([]);
  const [detailReflection, setDetailReflection] = useState<DailyReflection | null>(null);
  const [detailStats, setDetailStats] = useState<DaySummaryStats | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(true);

  const [showFullReflection, setShowFullReflection] = useState(false);

  const monthStr = format(monthDate, 'yyyy-MM');

  const loadHistoryIndex = useCallback(async () => {
    try {
      const params = new URLSearchParams({ month: monthStr });
      if (query.trim()) params.set('q', query.trim());
      if (catFilter) params.set('categoryId', catFilter);
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiFetch<{
        calendarDays: CalendarDaySummary[];
        matchingActivities: Activity[];
      }>(`/api/history?${params.toString()}`);
      setCalendarDays(res.calendarDays);
      setMatchingActivities(res.matchingActivities);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load history', 'error');
    }
  }, [monthStr, query, catFilter, statusFilter, showToast]);

  const loadDayDetail = useCallback(async (date: string) => {
    setLoadingDetail(true);
    try {
      const res = await apiFetch<{
        routine: DailyRoutine | null;
        activities: Activity[];
        reflection: DailyReflection | null;
        stats: DaySummaryStats;
      }>(`/api/history/day/${date}`);
      setDetailRoutine(res.routine);
      setDetailActivities(res.activities);
      setDetailReflection(res.reflection);
      setDetailStats(res.stats);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load day details', 'error');
    } finally {
      setLoadingDetail(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHistoryIndex();
  }, [loadHistoryIndex, dataRevision]);

  useEffect(() => {
    loadDayDetail(selectedDate);
  }, [selectedDate, loadDayDetail, dataRevision]);

  const dayLookup = useMemo(() => {
    return new Map(calendarDays.map((d) => [d.date, d]));
  }, [calendarDays]);

  const calendarGrid = useMemo(() => {
    const start = startOfMonth(monthDate);
    const end = endOfMonth(monthDate);
    const days = eachDayOfInterval({ start, end });
    const leadingBlanks = getDay(start);
    return { days, leadingBlanks };
  }, [monthDate]);

  const timeFmt = settings?.timeFormat || '12h';

  return (
    <div className="space-y-6">
      {/* Search & Filter Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search activities or notes..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          aria-label="Filter by category"
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by completion status"
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="missed">Missed</option>
          <option value="skipped">Skipped</option>
          <option value="planned">Planned</option>
        </select>

        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
          <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (!e.target.value) return;
              setSelectedDate(e.target.value);
              setMonthDate(startOfMonth(parseISO(e.target.value)));
            }}
            aria-label="Jump to date"
            className="w-full bg-transparent text-sm font-mono tabular-nums focus:outline-none"
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar + Search Results */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {format(monthDate, 'MMMM yyyy')}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMonthDate(subMonths(monthDate, 1))}
                  aria-label="Previous month"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMonthDate(addMonths(monthDate, 1))}
                  aria-label="Next month"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: calendarGrid.leadingBlanks }).map((_, i) => (
                <div key={`blank-${i}`} />
              ))}
              {calendarGrid.days.map((d) => {
                const dateStr = format(d, 'yyyy-MM-dd');
                const info = dayLookup.get(dateStr);
                const isSelected = selectedDate === dateStr;
                const hasData = info && (info.totalPlannedActivities > 0 || info.hasReflection);
                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDate(dateStr)}
                    className={`h-11 rounded-lg border text-xs flex flex-col items-center justify-center transition-colors tabular-nums ${isSelected
                      ? 'border-[#0D904F] bg-[#0D904F] text-white font-semibold'
                      : hasData
                        ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 hover:border-[#0D904F]'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                  >
                    <span>{format(d, 'd')}</span>
                    {info && info.totalPlannedActivities > 0 && (
                      <span
                        className={`text-[10px] leading-none mt-0.5 ${isSelected ? 'text-emerald-100' : 'text-[#0D904F] dark:text-emerald-400'
                          }`}
                      >
                        {info.completionPercentage}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Filtered Activity Results */}
          {(query.trim() || catFilter || statusFilter) && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Matching Records ({matchingActivities.length})
              </h3>
              {matchingActivities.length === 0 ? (
                <p className="text-xs text-slate-500">No activities match the selected filters.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                  {matchingActivities.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setSelectedDate(act.date)}
                      className="w-full py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-md transition-colors"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {act.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {act.date} · {act.categoryNameSnapshot} · {act.status}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Historical Day Detailed Record */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Historical Daily Record · {formatDayName(selectedDate)}
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {formatDisplayDate(selectedDate, settings?.dateFormat)}
            </h2>
            {detailRoutine && (
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {detailRoutine.title}
                {detailRoutine.dailyGoal ? ` — Goal: ${detailRoutine.dailyGoal}` : ''}
              </p>
            )}
          </div>

          {loadingDetail ? (
            <div className="h-48 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Completion</p>
                  <p className="font-mono text-lg font-bold tabular-nums text-[#0D904F]">
                    {detailStats?.completionPercentage ?? 0}%
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Completed</p>
                  <p className="font-mono text-lg font-bold tabular-nums">
                    {detailStats?.completedActivities ?? 0}/{detailStats?.totalPlannedActivities ?? 0}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Planned</p>
                  <p className="font-mono text-lg font-bold tabular-nums">
                    {formatDurationMinutes(detailStats?.plannedTotalMinutes ?? 0)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Actual</p>
                  <p className="font-mono text-lg font-bold tabular-nums">
                    {formatDurationSeconds(detailStats?.actualTotalSeconds ?? 0)}
                  </p>
                </div>
              </div>

              {/* Day Activities */}
              <div className="space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Activities ({detailActivities.length})
                </h3>
                {detailActivities.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No activities recorded on {selectedDate}.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {detailActivities.map((act) => (
                      <div key={act.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                            style={{ backgroundColor: act.categoryColorSnapshot }}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {act.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatClockTime(act.startTime, timeFmt)} – {formatClockTime(act.endTime, timeFmt)} ·{' '}
                              {act.categoryNameSnapshot} · Planned {formatDurationMinutes(act.plannedMinutes)} · Actual{' '}
                              {formatDurationSeconds(act.actualSeconds)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-medium capitalize shrink-0 ${act.status === 'completed'
                            ? 'text-[#0D904F] dark:text-emerald-400'
                            : act.status === 'missed'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-500'
                            }`}
                        >
                          {act.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>


              {/* Day Reflection */}
              <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Daily Reflection
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Your complete daily thoughts and progress
                    </p>
                  </div>

                  {detailReflection && (
                    <button
                      type="button"
                      onClick={() => setShowFullReflection((prev) => !prev)}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0D904F]/10 text-[#0D904F] hover:bg-[#0D904F]/20 text-sm font-medium transition-colors"
                    >
                      {showFullReflection ? (
                        <>
                          <EyeOff className="w-4 h-4" />
                          Show Less
                        </>
                      ) : (
                        <>
                          <Eye className="w-4 h-4" />
                          View Full Reflection
                        </>
                      )}
                    </button>
                  )}
                </div>

                {!detailReflection ? (
                  <div className="text-center py-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
                    <p className="text-sm text-slate-500">
                      No reflection written for {selectedDate}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">

                    {/* Reflection Status */}
                    <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900">
                      <div>
                        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                          Reflection Saved
                        </p>
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                          {formatDisplayDate(selectedDate, settings?.dateFormat)}
                        </p>
                      </div>

                      <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300">
                        {detailReflection.isCompleted ? 'Completed' : 'Draft'}
                      </span>
                    </div>

                    {/* Ratings Summary */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Daily Performance Ratings
                      </h4>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        {[
                          { label: 'Study', value: detailReflection.ratings.study },
                          { label: 'Time Management', value: detailReflection.ratings.timeManagement },
                          { label: 'Discipline', value: detailReflection.ratings.discipline },
                          { label: 'Focus', value: detailReflection.ratings.focus },
                          { label: 'Overall', value: detailReflection.ratings.overall },
                        ].map((rating) => (
                          <div
                            key={rating.label}
                            className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                          >
                            <p className="text-xs text-slate-500 mb-2">
                              {rating.label}
                            </p>

                            <p className="text-xl font-bold font-mono text-[#0D904F]">
                              {rating.value}/5
                            </p>

                            <div className="flex gap-1 mt-2">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <div
                                  key={i}
                                  className={`h-1.5 flex-1 rounded-full ${i < rating.value
                                    ? 'bg-[#0D904F]'
                                    : 'bg-slate-200 dark:bg-slate-700'
                                    }`}
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Full Reflection Details */}
                    {showFullReflection && (
                      <div className="space-y-5">

                        {/* A. Good Things */}
                        <section className="space-y-3">
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                            A. Good Things Today
                          </h4>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <ReflectionField
                              label="What did I do well today?"
                              value={detailReflection.goodThings.wentWell}
                            />

                            <ReflectionField
                              label="What did I learn today?"
                              value={detailReflection.goodThings.learned}
                            />

                            <ReflectionField
                              label="Which tasks did I complete successfully?"
                              value={detailReflection.goodThings.completedTasks}
                            />

                            <ReflectionField
                              label="What am I proud of today?"
                              value={detailReflection.goodThings.proudOf}
                            />

                            <ReflectionField
                              label="What positive decisions did I make?"
                              value={detailReflection.goodThings.positiveDecisions}
                            />
                          </div>
                        </section>

                        {/* B. Improvements */}
                        <section className="space-y-3">
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                            B. Things I Need to Improve
                          </h4>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <ReflectionField
                              label="What mistakes did I make today?"
                              value={detailReflection.improvements.mistakes}
                            />

                            <ReflectionField
                              label="Where did I waste time?"
                              value={detailReflection.improvements.wastedTime}
                            />

                            <ReflectionField
                              label="Which planned tasks did I avoid?"
                              value={detailReflection.improvements.avoidedTasks}
                            />

                            <ReflectionField
                              label="What should I not have done?"
                              value={detailReflection.improvements.shouldntHaveDone}
                            />

                            <ReflectionField
                              label="What distracted me?"
                              value={detailReflection.improvements.distractions}
                            />
                          </div>
                        </section>

                        {/* C. Tomorrow's Plan */}
                        <section className="space-y-3">
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                            C. Tomorrow's Improvement Plan
                          </h4>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <ReflectionField
                              label="What should I do differently tomorrow?"
                              value={detailReflection.tomorrowPlan.doDifferently}
                            />

                            <ReflectionField
                              label="Which mistakes should I avoid?"
                              value={detailReflection.tomorrowPlan.mistakesToAvoid}
                            />

                            <ReflectionField
                              label="What is my most important priority?"
                              value={detailReflection.tomorrowPlan.topPriority}
                            />

                            <ReflectionField
                              label="What should I focus on?"
                              value={detailReflection.tomorrowPlan.focusArea}
                            />
                          </div>
                        </section>

                        {/* D. Saved Information */}
                        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <p className="text-xs text-slate-500">
                            Last Updated
                          </p>

                          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mt-1">
                            {format(new Date(detailReflection.updatedAt), 'PPpp')}
                          </p>
                        </div>

                      </div>
                    )}

                    {!showFullReflection && (
                      <p className="text-xs text-slate-500">
                        Click "View Full Reflection" to read all your answers.
                      </p>
                    )}

                  </div>
                )}
              </div>

            </>
          )}
        </section>
      </div>
    </div>
  );
}
