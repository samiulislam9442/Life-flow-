import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { addDays, format, parseISO, subDays } from 'date-fns';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDayName, formatDisplayDate, formatDurationSeconds } from '../lib/time.ts';
import type { Activity, DailyReflection, DaySummaryStats } from '../types/lifeflow.ts';

const EMPTY_REFLECTION = {
  goodThings: {
    wentWell: '',
    learned: '',
    completedTasks: '',
    proudOf: '',
    positiveDecisions: '',
  },
  improvements: {
    mistakes: '',
    wastedTime: '',
    avoidedTasks: '',
    shouldntHaveDone: '',
    distractions: '',
  },
  tomorrowPlan: {
    doDifferently: '',
    mistakesToAvoid: '',
    topPriority: '',
    focusArea: '',
  },
  ratings: {
    study: 3,
    timeManagement: 3,
    discipline: 3,
    focus: 3,
    overall: 3,
  },
  isCompleted: false,
};

export function ReflectionPage() {
  const { todayStr, settings, bumpRevision } = useAuth();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [form, setForm] = useState(EMPTY_REFLECTION);
  const [stats, setStats] = useState<DaySummaryStats | null>(null);
  const [uncompletedActs, setUncompletedActs] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadReflection = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        reflection: DailyReflection | null;
        stats: DaySummaryStats;
        activities: Activity[];
      }>(`/api/reflections?date=${selectedDate}`);

      if (res.reflection) {
        setForm({
          goodThings: res.reflection.goodThings,
          improvements: res.reflection.improvements,
          tomorrowPlan: res.reflection.tomorrowPlan,
          ratings: res.reflection.ratings,
          isCompleted: res.reflection.isCompleted,
        });
      } else {
        setForm(EMPTY_REFLECTION);
      }
      setStats(res.stats);
      setUncompletedActs(res.activities.filter((a) => a.status !== 'completed'));
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load reflection', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, showToast]);

  useEffect(() => {
    loadReflection();
  }, [loadReflection]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/reflections/${selectedDate}`, {
        method: 'PUT',
        body: JSON.stringify({ ...form, isCompleted: true }),
      });
      setForm((prev) => ({ ...prev, isCompleted: true }));
      bumpRevision();
      showToast(`Reflection saved for ${selectedDate}.`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save reflection', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-5xl mx-auto">
      {/* Header & Date Selector */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(format(subDays(parseISO(selectedDate), 1), 'yyyy-MM-dd'))}
            aria-label="Previous day"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
            <Calendar className="w-4 h-4 text-slate-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="bg-transparent text-sm font-mono tabular-nums focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(format(addDays(parseISO(selectedDate), 1), 'yyyy-MM-dd'))}
            aria-label="Next day"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="text-sm text-slate-600 dark:text-slate-300 ml-2">
            {formatDayName(selectedDate)} · {formatDisplayDate(selectedDate, settings?.dateFormat)}
          </span>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-sm font-medium disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Reflection'}</span>
        </button>
      </section>

      {/* Section E: Daily Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            E. Daily Performance Summary
          </h2>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Status: {form.isCompleted ? 'Completed' : 'Draft / Not Saved'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Completed Tasks</p>
            <p className="font-mono text-xl font-bold tabular-nums text-[#0D904F]">
              {stats?.completedActivities ?? 0} / {stats?.totalPlannedActivities ?? 0}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Productive Time</p>
            <p className="font-mono text-xl font-bold tabular-nums">
              {formatDurationSeconds(stats?.productiveSeconds ?? 0)}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Distraction Time</p>
            <p className="font-mono text-xl font-bold tabular-nums text-amber-600">
              {formatDurationSeconds(stats?.distractionSeconds ?? 0)}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Uncompleted</p>
            <p className="font-mono text-xl font-bold tabular-nums">{uncompletedActs.length}</p>
          </div>
        </div>

        {uncompletedActs.length > 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Uncompleted today: {uncompletedActs.map((a) => a.title).join(', ')}
          </p>
        )}
      </section>

      {loading ? (
        <div className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      ) : (
        <>
          {/* Section A: Good Things Today */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              A. Good Things Today
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PromptArea
                label="What did I do well today?"
                value={form.goodThings.wentWell}
                onChange={(v) => setForm({ ...form, goodThings: { ...form.goodThings, wentWell: v } })}
              />
              <PromptArea
                label="What did I learn today?"
                value={form.goodThings.learned}
                onChange={(v) => setForm({ ...form, goodThings: { ...form.goodThings, learned: v } })}
              />
              <PromptArea
                label="Which tasks did I complete successfully?"
                value={form.goodThings.completedTasks}
                onChange={(v) => setForm({ ...form, goodThings: { ...form.goodThings, completedTasks: v } })}
              />
              <PromptArea
                label="What am I proud of today?"
                value={form.goodThings.proudOf}
                onChange={(v) => setForm({ ...form, goodThings: { ...form.goodThings, proudOf: v } })}
              />
              <div className="md:col-span-2">
                <PromptArea
                  label="What positive decisions did I make?"
                  value={form.goodThings.positiveDecisions}
                  onChange={(v) => setForm({ ...form, goodThings: { ...form.goodThings, positiveDecisions: v } })}
                />
              </div>
            </div>
          </section>

          {/* Section B: Things I Need to Improve */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              B. Things I Need to Improve
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PromptArea
                label="What mistakes did I make today?"
                value={form.improvements.mistakes}
                onChange={(v) => setForm({ ...form, improvements: { ...form.improvements, mistakes: v } })}
              />
              <PromptArea
                label="Where did I waste time?"
                value={form.improvements.wastedTime}
                onChange={(v) => setForm({ ...form, improvements: { ...form.improvements, wastedTime: v } })}
              />
              <PromptArea
                label="Which planned tasks did I avoid?"
                value={form.improvements.avoidedTasks}
                onChange={(v) => setForm({ ...form, improvements: { ...form.improvements, avoidedTasks: v } })}
              />
              <PromptArea
                label="What should I not have done?"
                value={form.improvements.shouldntHaveDone}
                onChange={(v) => setForm({ ...form, improvements: { ...form.improvements, shouldntHaveDone: v } })}
              />
              <div className="md:col-span-2">
                <PromptArea
                  label="What distracted me?"
                  value={form.improvements.distractions}
                  onChange={(v) => setForm({ ...form, improvements: { ...form.improvements, distractions: v } })}
                />
              </div>
            </div>
          </section>

          {/* Section C: Tomorrow's Improvement Plan */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              C. Tomorrow’s Improvement Plan
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PromptArea
                label="What should I do differently tomorrow?"
                value={form.tomorrowPlan.doDifferently}
                onChange={(v) => setForm({ ...form, tomorrowPlan: { ...form.tomorrowPlan, doDifferently: v } })}
              />
              <PromptArea
                label="Which mistakes should I avoid?"
                value={form.tomorrowPlan.mistakesToAvoid}
                onChange={(v) => setForm({ ...form, tomorrowPlan: { ...form.tomorrowPlan, mistakesToAvoid: v } })}
              />
              <PromptArea
                label="What is my most important priority?"
                value={form.tomorrowPlan.topPriority}
                onChange={(v) => setForm({ ...form, tomorrowPlan: { ...form.tomorrowPlan, topPriority: v } })}
              />
              <PromptArea
                label="What should I focus on?"
                value={form.tomorrowPlan.focusArea}
                onChange={(v) => setForm({ ...form, tomorrowPlan: { ...form.tomorrowPlan, focusArea: v } })}
              />
            </div>
          </section>

          {/* Section D: Daily Self-Rating */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              D. Daily Self-Rating (1–5)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {(
                [
                  ['study', 'Study Performance'],
                  ['timeManagement', 'Time Management'],
                  ['discipline', 'Discipline'],
                  ['focus', 'Focus'],
                  ['overall', 'Day Satisfaction'],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</p>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setForm({ ...form, ratings: { ...form.ratings, [key]: n } })
                        }
                        className={`flex-1 py-1.5 text-xs font-mono font-semibold rounded-md border transition-colors ${
                          form.ratings[key] === n
                            ? 'bg-[#0D904F] border-[#0D904F] text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </form>
  );
}

function PromptArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
        {label}
      </label>
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Write honestly..."
        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
      />
    </div>
  );
}
