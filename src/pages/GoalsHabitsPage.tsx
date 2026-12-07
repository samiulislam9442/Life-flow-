import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Flame, Plus, Trash2 } from 'lucide-react';
import { addDays, eachDayOfInterval, endOfMonth, format, parseISO, startOfMonth, subDays } from 'date-fns';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { Goal, GoalTimeframe, Habit, HabitLog } from '../types/lifeflow.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';

export function GoalsHabitsPage() {
  const { categories, todayStr, dataRevision, bumpRevision } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'goals' | 'habits'>('habits');
  const [goals, setGoals] = useState<Goal[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Goal form
  const [timeframeFilter, setTimeframeFilter] = useState<'all' | GoalTimeframe>('all');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDesc, setGoalDesc] = useState('');
  const [goalTimeframe, setGoalTimeframe] = useState<GoalTimeframe>('weekly');
  const [goalCategoryId, setGoalCategoryId] = useState<string>('');
  const [goalTargetDate, setGoalTargetDate] = useState(format(addDays(parseISO(todayStr), 7), 'yyyy-MM-dd'));
  const [showGoalForm, setShowGoalForm] = useState(false);

  // Habit form
  const [habitTitle, setHabitTitle] = useState('');
  const [habitDesc, setHabitDesc] = useState('');
  const [habitTargetPerWeek, setHabitTargetPerWeek] = useState(5);
  const [showHabitForm, setShowHabitForm] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);

  const [deleteGoalTarget, setDeleteGoalTarget] = useState<Goal | null>(null);
  const [deleteHabitTarget, setDeleteHabitTarget] = useState<Habit | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, hRes] = await Promise.all([
        apiFetch<{ goals: Goal[] }>('/api/goals'),
        apiFetch<{ habits: Habit[]; logs: HabitLog[] }>('/api/habits'),
      ]);
      setGoals(gRes.goals);
      setHabits(hRes.habits);
      setHabitLogs(hRes.logs);
      if (!selectedHabitId && hRes.habits.length > 0) {
        setSelectedHabitId(hRes.habits[0].id);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load goals & habits', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, selectedHabitId]);

  useEffect(() => {
    loadAll();
  }, [loadAll, dataRevision]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          title: goalTitle.trim(),
          description: goalDesc.trim(),
          categoryId: goalCategoryId || null,
          timeframe: goalTimeframe,
          startDate: todayStr,
          targetDate: goalTargetDate,
          progress: 0,
        }),
      });
      setGoalTitle('');
      setGoalDesc('');
      setShowGoalForm(false);
      bumpRevision();
      showToast('Goal created.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to create goal', 'error');
    }
  };

  const handleGoalProgress = async (goal: Goal, progress: number) => {
    try {
      await apiFetch(`/api/goals/${goal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          progress,
          status: progress === 100 ? 'completed' : 'active',
        }),
      });
      bumpRevision();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update progress', 'error');
    }
  };

  const handleDeleteGoal = async () => {
    if (!deleteGoalTarget) return;
    try {
      await apiFetch(`/api/goals/${deleteGoalTarget.id}`, { method: 'DELETE' });
      setDeleteGoalTarget(null);
      bumpRevision();
      showToast('Goal deleted.', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete goal', 'error');
    }
  };

  const handleCreateHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ habit: Habit }>('/api/habits', {
        method: 'POST',
        body: JSON.stringify({
          title: habitTitle.trim(),
          description: habitDesc.trim(),
          targetPerWeek: habitTargetPerWeek,
        }),
      });
      setHabitTitle('');
      setHabitDesc('');
      setShowHabitForm(false);
      setSelectedHabitId(res.habit.id);
      bumpRevision();
      showToast('Habit added.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to create habit', 'error');
    }
  };

  const handleToggleHabit = async (habitId: string, date: string) => {
    try {
      await apiFetch(`/api/habits/${habitId}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ date }),
      });
      bumpRevision();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update habit log', 'error');
    }
  };

  const handleDeleteHabit = async () => {
    if (!deleteHabitTarget) return;
    try {
      await apiFetch(`/api/habits/${deleteHabitTarget.id}`, { method: 'DELETE' });
      if (selectedHabitId === deleteHabitTarget.id) setSelectedHabitId(null);
      setDeleteHabitTarget(null);
      bumpRevision();
      showToast('Habit deleted.', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete habit', 'error');
    }
  };

  // Last 7 days ending today
  const last7Days = useMemo(() => {
    const today = parseISO(todayStr);
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = subDays(today, 6 - idx);
      return {
        date: format(d, 'yyyy-MM-dd'),
        short: format(d, 'EEE'),
        dayNum: format(d, 'd'),
      };
    });
  }, [todayStr]);

  const monthDays = useMemo(() => {
    const today = parseISO(todayStr);
    return eachDayOfInterval({ start: startOfMonth(today), end: endOfMonth(today) }).map((d) =>
      format(d, 'yyyy-MM-dd')
    );
  }, [todayStr]);

  const computeStreaks = (habitId: string) => {
    const completedSet = new Set(
      habitLogs.filter((l) => l.habitId === habitId && l.completed).map((l) => l.date)
    );
    // Current streak walking backward from today (or yesterday if today isn't logged yet)
    let current = 0;
    const todayDate = parseISO(todayStr);
    let cursor = completedSet.has(todayStr) ? todayDate : subDays(todayDate, 1);
    while (completedSet.has(format(cursor, 'yyyy-MM-dd'))) {
      current += 1;
      cursor = subDays(cursor, 1);
    }

    // Longest streak across all recorded dates
    const sorted = Array.from(completedSet).sort();
    let longest = 0;
    let run = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (i === 0) {
        run = 1;
      } else {
        const prevNext = format(addDays(parseISO(sorted[i - 1]), 1), 'yyyy-MM-dd');
        run = prevNext === sorted[i] ? run + 1 : 1;
      }
      if (run > longest) longest = run;
    }

    const monthCompleted = monthDays.filter((d) => completedSet.has(d)).length;
    const elapsedDaysInMonth = Math.max(1, parseISO(todayStr).getDate());
    const completionPct = Math.min(100, Math.round((monthCompleted / elapsedDaysInMonth) * 100));

    return { current, longest, completionPct, completedSet };
  };

  const filteredGoals = goals.filter((g) => timeframeFilter === 'all' || g.timeframe === timeframeFilter);
  const selectedHabit = habits.find((h) => h.id === selectedHabitId) || habits[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('habits')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
              tab === 'habits'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Habits ({habits.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('goals')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
              tab === 'goals'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Goals ({goals.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => (tab === 'habits' ? setShowHabitForm((v) => !v) : setShowGoalForm((v) => !v))}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          <span>{tab === 'habits' ? 'New Habit' : 'New Goal'}</span>
        </button>
      </div>

      {tab === 'habits' ? (
        <div className="space-y-6">
          {showHabitForm && (
            <form
              onSubmit={handleCreateHabit}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Create Daily Habit
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  placeholder="e.g., Practice coding 45m"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={habitDesc}
                  onChange={(e) => setHabitDesc(e.target.value)}
                  placeholder="Realistic daily cue or minimum bar"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={habitTargetPerWeek}
                  onChange={(e) => setHabitTargetPerWeek(Number(e.target.value))}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {[3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      Target: {n} days / week
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowHabitForm(false)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0D904F] text-white"
                >
                  Save Habit
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="h-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ) : habits.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No habits created yet. Start with 1–3 realistic daily habits.
              </p>
              <button
                type="button"
                onClick={() => setShowHabitForm(true)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0D904F] text-white"
              >
                Add First Habit
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Weekly Habit Grid */}
              <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 overflow-x-auto">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Weekly Habit Overview
                </h2>

                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-4 font-medium">Habit</th>
                      {last7Days.map((d) => (
                        <th key={d.date} className="py-2 px-2 text-center font-medium tabular-nums">
                          <div>{d.short}</div>
                          <div className="text-[11px]">{d.dayNum}</div>
                        </th>
                      ))}
                      <th className="py-2 pl-3 text-right font-medium">Streak</th>
                      <th className="py-2 pl-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {habits.map((h) => {
                      const { current, longest, completionPct, completedSet } = computeStreaks(h.id);
                      return (
                        <tr
                          key={h.id}
                          onClick={() => setSelectedHabitId(h.id)}
                          className={`cursor-pointer transition-colors ${
                            selectedHabit?.id === h.id
                              ? 'bg-slate-50 dark:bg-slate-800/40'
                              : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/20'
                          }`}
                        >
                          <td className="py-3 pr-4">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{h.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {completionPct}% this month · Best {longest}d
                            </p>
                          </td>
                          {last7Days.map((d) => {
                            const done = completedSet.has(d.date);
                            return (
                              <td
                                key={d.date}
                                className="py-3 px-2 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleToggleHabit(h.id, d.date)}
                                  aria-label={`Toggle ${h.title} on ${d.date}`}
                                  className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors ${
                                    done
                                      ? 'bg-[#0D904F] border-[#0D904F] text-white'
                                      : 'border-slate-200 dark:border-slate-700 text-transparent hover:border-slate-400'
                                  }`}
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                              </td>
                            );
                          })}
                          <td className="py-3 pl-3 text-right font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                            <span className="inline-flex items-center gap-1">
                              <Flame className="w-3.5 h-3.5 text-[#0D904F]" />
                              {current}d
                            </span>
                          </td>
                          <td className="py-3 pl-2 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setDeleteHabitTarget(h)}
                              aria-label={`Delete ${h.title}`}
                              className="p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>

              {/* Monthly Habit Calendar */}
              <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                {selectedHabit ? (
                  <>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Monthly Habit Calendar</p>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {selectedHabit.title}
                      </h3>
                    </div>
                    {(() => {
                      const info = computeStreaks(selectedHabit.id);
                      return (
                        <>
                          <div className="grid grid-cols-3 gap-2 text-center p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                            <div>
                              <p className="text-[11px] text-slate-500">Current</p>
                              <p className="font-mono text-base font-semibold tabular-nums">{info.current}d</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500">Longest</p>
                              <p className="font-mono text-base font-semibold tabular-nums">{info.longest}d</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500">Month %</p>
                              <p className="font-mono text-base font-semibold tabular-nums text-[#0D904F]">
                                {info.completionPct}%
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-7 gap-1.5">
                            {monthDays.map((d) => {
                              const done = info.completedSet.has(d);
                              const dayNum = d.slice(-2);
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() => handleToggleHabit(selectedHabit.id, d)}
                                  title={d}
                                  className={`h-8 rounded-md text-xs font-mono tabular-nums transition-colors ${
                                    done
                                      ? 'bg-[#0D904F] text-white font-semibold'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {Number(dayNum)}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      );
                    })()}
                  </>
                ) : null}
              </section>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {showGoalForm && (
            <form
              onSubmit={handleCreateGoal}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Create Goal
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Goal title"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={goalDesc}
                  onChange={(e) => setGoalDesc(e.target.value)}
                  placeholder="Measurable outcome"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={goalTimeframe}
                  onChange={(e) => setGoalTimeframe(e.target.value as GoalTimeframe)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="daily">Daily Goal</option>
                  <option value="weekly">Weekly Goal</option>
                  <option value="monthly">Monthly Goal</option>
                  <option value="long_term">Long-Term Goal</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={goalCategoryId}
                    onChange={(e) => setGoalCategoryId(e.target.value)}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">Any category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={goalTargetDate}
                    onChange={(e) => setGoalTargetDate(e.target.value)}
                    className="px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGoalForm(false)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0D904F] text-white"
                >
                  Save Goal
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'daily', 'weekly', 'monthly', 'long_term'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframeFilter(tf)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border capitalize ${
                  timeframeFilter === tf
                    ? 'bg-[#0D904F] border-[#0D904F] text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tf.replace('_', '-')}
              </button>
            ))}
          </div>

          {filteredGoals.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              No goals in this timeframe yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredGoals.map((g) => {
                const cat = categories.find((c) => c.id === g.categoryId);
                return (
                  <article
                    key={g.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                          {g.timeframe.replace('_', ' ')} · Target {g.targetDate}
                          {cat ? ` · ${cat.name}` : ''}
                        </p>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                          {g.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteGoalTarget(g)}
                        aria-label={`Delete ${g.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {g.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{g.description}</p>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400 capitalize">
                          Status: {g.status}
                        </span>
                        <span className="font-mono font-semibold text-[#0D904F] dark:text-emerald-400">
                          {g.progress}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={g.progress}
                        onChange={(e) => handleGoalProgress(g, Number(e.target.value))}
                        aria-label={`Progress for ${g.title}`}
                        className="w-full accent-[#0D904F]"
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteGoalTarget)}
        title="Delete Goal"
        message={`Delete "${deleteGoalTarget?.title}"?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteGoal}
        onCancel={() => setDeleteGoalTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteHabitTarget)}
        title="Delete Habit"
        message={`Delete "${deleteHabitTarget?.title}" and its check-in history?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteHabit}
        onCancel={() => setDeleteHabitTarget(null)}
      />
    </div>
  );
}
