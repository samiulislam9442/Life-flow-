import React, { useCallback, useEffect, useState } from 'react';
import { Check, Pause, Play, Plus, SkipForward, Timer } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatClockTime, formatDurationMinutes, formatDurationSeconds, formatHMS } from '../lib/time.ts';
import type { Activity } from '../types/lifeflow.ts';

export function RunningActivityPage() {
  const {
    todayStr,
    settings,
    categories,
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
  } = useAuth();
  const { showToast } = useToast();

  const [todayActivities, setTodayActivities] = useState<Activity[]>([]);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCatId, setQuickCatId] = useState('');
  const [quickMinutes, setQuickMinutes] = useState(45);
  const [creating, setCreating] = useState(false);

  const loadToday = useCallback(async () => {
    try {
      const res = await apiFetch<{ activities: Activity[] }>(`/api/routines?date=${todayStr}`);
      setTodayActivities(res.activities);
    } catch {
      // handled gracefully
    }
  }, [todayStr]);

  useEffect(() => {
    loadToday();
  }, [loadToday, dataRevision]);

  useEffect(() => {
    if (!quickCatId && categories.length > 0) {
      setQuickCatId(categories[0].id);
    }
  }, [categories, quickCatId]);

  const handleQuickUnscheduledStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !quickCatId) return;
    setCreating(true);
    try {
      const now = new Date();
      const startTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const endMs = now.getTime() + quickMinutes * 60000;
      const end = new Date(endMs);
      const endTime = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;

      const res = await apiFetch<{ activity: Activity }>('/api/activities', {
        method: 'POST',
        body: JSON.stringify({
          date: todayStr,
          title: quickTitle.trim(),
          categoryId: quickCatId,
          startTime,
          endTime: endTime > startTime ? endTime : '23:59',
          priority: 'medium',
          isUnscheduled: true,
        }),
      });
      setQuickTitle('');
      bumpRevision();
      await startActivityTimer(res.activity.id);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to start unscheduled activity', 'error');
    } finally {
      setCreating(false);
    }
  };

  const plannedSec = activeActivity ? activeActivity.plannedMinutes * 60 : 0;
  const remainingSec = plannedSec - liveElapsedSeconds;
  const pct = plannedSec > 0 ? Math.min(100, Math.round((liveElapsedSeconds / plannedSec) * 100)) : 0;
  const timeFmt = settings?.timeFormat || '12h';

  const pendingActivities = todayActivities.filter((a) => a.status === 'planned' || a.status === 'paused');
  const finishedActivities = todayActivities.filter((a) => a.status === 'completed' || a.status === 'skipped');

  return (
    <div className="space-y-6">
      {/* Primary Focus Console */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        {activeSession && activeActivity ? (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: activeActivity.categoryColorSnapshot }}
                />
                <span>{activeActivity.categoryNameSnapshot}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {activeSession.state === 'running' ? 'Focus Active' : 'Paused (not counting break time)'}
                </span>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Planned {formatDurationMinutes(activeActivity.plannedMinutes)}
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {activeActivity.title}
              </h1>
              {activeActivity.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300">{activeActivity.description}</p>
              )}
            </div>

            <div className="p-6 sm:p-8 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <p className="font-mono text-5xl sm:text-6xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatHMS(liveElapsedSeconds)}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                {remainingSec >= 0
                  ? `${formatDurationSeconds(remainingSec)} remaining of planned block`
                  : `${formatDurationSeconds(Math.abs(remainingSec))} beyond planned duration`}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Completion Progress</span>
                <span>{pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${remainingSec < 0 ? 'bg-amber-500' : 'bg-[#0D904F]'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {activeSession.state === 'running' ? (
                <button
                  type="button"
                  onClick={pauseTimer}
                  className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause Timer</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resumeTimer}
                  className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-sm font-semibold text-white"
                >
                  <Play className="w-4 h-4" />
                  <span>Resume Timer</span>
                </button>
              )}

              <button
                type="button"
                onClick={completeTimer}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-sm font-semibold text-white"
              >
                <Check className="w-4 h-4" />
                <span>Complete Activity</span>
              </button>

              <button
                type="button"
                onClick={skipTimer}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <SkipForward className="w-4 h-4" />
                <span>Skip Activity</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-xl mx-auto text-center space-y-5 py-4">
            <Timer className="w-10 h-10 text-[#0D904F] mx-auto" />
            <div className="space-y-1.5">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                No Activity Timer Running
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Select a scheduled task below or start an unscheduled focus block right away. Only one timer can run at a time, and your timestamp persists across browser refreshes.
              </p>
            </div>

            <form
              onSubmit={handleQuickUnscheduledStart}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left space-y-3"
            >
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Start Quick Unscheduled Focus Session
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  required
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="What are you working on right now?"
                  className="sm:col-span-6 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <select
                  value={quickCatId}
                  onChange={(e) => setQuickCatId(e.target.value)}
                  className="sm:col-span-3 px-2.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={5}
                  max={360}
                  value={quickMinutes}
                  onChange={(e) => setQuickMinutes(Number(e.target.value) || 30)}
                  aria-label="Planned minutes"
                  className="sm:col-span-3 px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={creating}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>{creating ? 'Starting...' : 'Create & Start Timer'}</span>
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Queue & Logged Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Up Next Today ({pendingActivities.length})
          </h2>
          {pendingActivities.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              All planned activities for today have been completed or skipped.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingActivities.map((act) => (
                <div key={act.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{act.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {act.isUnscheduled
                        ? 'Unscheduled'
                        : `${formatClockTime(act.startTime, timeFmt)} – ${formatClockTime(act.endTime, timeFmt)}`}{' '}
                      · {formatDurationMinutes(act.plannedMinutes)} · {act.categoryNameSnapshot}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(activeSession)}
                    onClick={() => startActivityTimer(act.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] disabled:opacity-40 text-white text-xs font-medium shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Start</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Logged Today ({finishedActivities.length})
          </h2>
          {finishedActivities.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Completed and skipped activities will appear here with planned vs actual times.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {finishedActivities.map((act) => (
                <div key={act.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{act.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {act.categoryNameSnapshot} · Planned {formatDurationMinutes(act.plannedMinutes)} · Actual{' '}
                      {formatDurationSeconds(act.actualSeconds)}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium capitalize shrink-0 ${
                      act.status === 'completed'
                        ? 'text-[#0D904F] dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {act.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
