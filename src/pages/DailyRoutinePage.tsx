import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Play,
  Plus,
  Repeat,
  Save,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { addDays, format, parseISO, subDays } from 'date-fns';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatClockTime, formatDayName, formatDisplayDate, formatDurationMinutes, formatDurationSeconds } from '../lib/time.ts';
import type { Activity, DailyRoutine, RepeatRule, RoutineTemplate } from '../types/lifeflow.ts';
import { ActivityModal } from '../components/ActivityModal.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';

const WEEKDAYS = [
  { idx: 1, label: 'Mon' },
  { idx: 2, label: 'Tue' },
  { idx: 3, label: 'Wed' },
  { idx: 4, label: 'Thu' },
  { idx: 5, label: 'Fri' },
  { idx: 6, label: 'Sat' },
  { idx: 0, label: 'Sun' },
];

export function DailyRoutinePage() {
  const { todayStr, settings, startActivityTimer, activeActivity, bumpRevision, dataRevision } = useAuth();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [routineTitle, setRoutineTitle] = useState('');
  const [routineDesc, setRoutineDesc] = useState('');
  const [dailyGoal, setDailyGoal] = useState('');
  const [activities, setActivities] = useState<Activity[]>([]);
  const [templates, setTemplates] = useState<RoutineTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingMeta, setSavingMeta] = useState(false);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);

  // Copy & Template state
  const [copySourceDate, setCopySourceDate] = useState(format(subDays(parseISO(todayStr), 1), 'yyyy-MM-dd'));
  const [selectedCopyIds, setSelectedCopyIds] = useState<string[]>([]);
  const [replaceOnCopy, setReplaceOnCopy] = useState(false);

  const [tplTitle, setTplTitle] = useState('');
  const [tplRepeatRule, setTplRepeatRule] = useState<RepeatRule>('none');
  const [tplWeekdays, setTplWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [tplCustomDates, setTplCustomDates] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [routineRes, tplRes] = await Promise.all([
        apiFetch<{ routine: DailyRoutine | null; activities: Activity[] }>(
          `/api/routines?date=${selectedDate}`
        ),
        apiFetch<{ templates: RoutineTemplate[] }>('/api/templates'),
      ]);
      setRoutineTitle(routineRes.routine?.title || `Daily Plan — ${selectedDate}`);
      setRoutineDesc(routineRes.routine?.description || '');
      setDailyGoal(routineRes.routine?.dailyGoal || '');
      setActivities(routineRes.activities);
      setTemplates(tplRes.templates);
      setSelectedCopyIds([]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load routine', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, dataRevision]);

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    try {
      await apiFetch(`/api/routines/${selectedDate}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: routineTitle.trim() || `Daily Plan — ${selectedDate}`,
          description: routineDesc.trim(),
          dailyGoal: dailyGoal.trim(),
        }),
      });
      showToast('Routine details saved.', 'success');
      bumpRevision();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save routine details', 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= activities.length) return;
    const reordered = [...activities];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setActivities(reordered);
    try {
      await apiFetch('/api/activities/reorder', {
        method: 'POST',
        body: JSON.stringify({ orderedIds: reordered.map((a) => a.id) }),
      });
      bumpRevision();
    } catch {
      loadData();
    }
  };

  const handleStatusChange = async (act: Activity, status: 'completed' | 'skipped' | 'planned') => {
    try {
      await apiFetch(`/api/activities/${act.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      bumpRevision();
      showToast(`Marked "${act.title}" as ${status}.`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  const handleDeleteActivity = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/activities/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      bumpRevision();
      showToast('Activity deleted.', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleCopyRoutine = async () => {
    try {
      await apiFetch('/api/routines/copy', {
        method: 'POST',
        body: JSON.stringify({
          sourceDate: copySourceDate,
          targetDate: selectedDate,
          activityIds: selectedCopyIds.length > 0 ? selectedCopyIds : undefined,
          replaceExisting: replaceOnCopy,
        }),
      });
      bumpRevision();
      showToast(`Copied independent activities from ${copySourceDate} to ${selectedDate}.`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Copy failed', 'error');
    }
  };

  const handleSaveAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activities.length === 0) {
      showToast('Add at least one activity before saving a template.', 'error');
      return;
    }
    const customDates = tplCustomDates
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

    try {
      await apiFetch('/api/templates', {
        method: 'POST',
        body: JSON.stringify({
          title: tplTitle.trim() || routineTitle || `Template (${selectedDate})`,
          description: routineDesc,
          dailyGoal,
          repeatRule: tplRepeatRule,
          repeatWeekdays: tplRepeatRule === 'weekly' ? tplWeekdays : tplRepeatRule === 'weekdays' ? [1, 2, 3, 4, 5] : [],
          repeatDates: tplRepeatRule === 'custom' ? customDates : [],
          items: activities.map((a, idx) => ({
            title: a.title,
            description: a.description,
            categoryId: a.categoryId,
            startTime: a.startTime,
            endTime: a.endTime,
            plannedMinutes: a.plannedMinutes,
            priority: a.priority,
            notes: a.notes,
            isUnscheduled: a.isUnscheduled,
            sortOrder: idx,
          })),
        }),
      });
      setShowSaveTemplate(false);
      setTplTitle('');
      showToast('Routine saved as reusable template.', 'success');
      loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save template', 'error');
    }
  };

  const handleApplyTemplate = async (templateId: string) => {
    try {
      await apiFetch('/api/routines/apply-template', {
        method: 'POST',
        body: JSON.stringify({ templateId, targetDate: selectedDate, replaceExisting: false }),
      });
      bumpRevision();
      showToast(`Applied template independently to ${selectedDate}.`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to apply template', 'error');
    }
  };

  const handleGenerateRecurring = async (templateId: string) => {
    const start = selectedDate;
    const end = format(addDays(parseISO(selectedDate), 13), 'yyyy-MM-dd');
    try {
      const res = await apiFetch<{ createdDates: string[] }>(`/api/templates/${templateId}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ startDate: start, endDate: end }),
      });
      bumpRevision();
      if (res.createdDates.length === 0) {
        showToast('No empty matching dates found in the next 14 days.', 'info');
      } else {
        showToast(`Scheduled routine on ${res.createdDates.length} upcoming matching days.`, 'success');
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to generate recurring dates', 'error');
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await apiFetch(`/api/templates/${id}`, { method: 'DELETE' });
      showToast('Template deleted.', 'info');
      loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete template', 'error');
    }
  };

  const timeFmt = settings?.timeFormat || '12h';

  return (
    <div className="space-y-6">
      {/* Date Navigation Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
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
              aria-label="Select routine date"
              className="bg-transparent text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none"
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
          {selectedDate !== todayStr && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Jump to Today
            </button>
          )}
        </div>

        <div className="text-sm text-slate-600 dark:text-slate-300">
          <span className="font-medium text-slate-900 dark:text-white">{formatDayName(selectedDate)}</span>
          {' · '}
          <span className="tabular-nums">{formatDisplayDate(selectedDate, settings?.dateFormat)}</span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Routine Details & Activity Builder */}
        <div className="lg:col-span-8 space-y-6">
          <form
            onSubmit={handleSaveMeta}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Routine Overview
              </h2>
              <button
                type="submit"
                disabled={savingMeta}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-xs font-medium disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingMeta ? 'Saving...' : 'Save Overview'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Routine Title
                </label>
                <input
                  type="text"
                  value={routineTitle}
                  onChange={(e) => setRoutineTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Daily Goal
                </label>
                <input
                  type="text"
                  value={dailyGoal}
                  onChange={(e) => setDailyGoal(e.target.value)}
                  placeholder="Primary objective for this date"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Description
              </label>
              <input
                type="text"
                value={routineDesc}
                onChange={(e) => setRoutineDesc(e.target.value)}
                placeholder="Context or energy strategy for this day"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
              />
            </div>
          </form>

          {/* Activities List */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Activities ({activities.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Changes here only affect {selectedDate}. Select rows to copy specific items.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activities.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTplTitle(routineTitle);
                      setShowSaveTemplate((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Save as Template</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingActivity(null);
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Activity</span>
                </button>
              </div>
            </div>

            {showSaveTemplate && (
              <form
                onSubmit={handleSaveAsTemplate}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3"
              >
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Save Routine as Reusable Template
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={tplTitle}
                    onChange={(e) => setTplTitle(e.target.value)}
                    placeholder="Template name"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <select
                    value={tplRepeatRule}
                    onChange={(e) => setTplRepeatRule(e.target.value as RepeatRule)}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="none">No repetition</option>
                    <option value="daily">Every day</option>
                    <option value="weekdays">Weekdays (Mon–Fri)</option>
                    <option value="weekly">Selected weekdays</option>
                    <option value="custom">Custom dates</option>
                  </select>
                </div>

                {tplRepeatRule === 'weekly' && (
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((d) => {
                      const active = tplWeekdays.includes(d.idx);
                      return (
                        <button
                          key={d.idx}
                          type="button"
                          onClick={() =>
                            setTplWeekdays((prev) =>
                              prev.includes(d.idx) ? prev.filter((x) => x !== d.idx) : [...prev, d.idx]
                            )
                          }
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border ${
                            active
                              ? 'bg-[#0D904F] border-[#0D904F] text-white'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {tplRepeatRule === 'custom' && (
                  <input
                    type="text"
                    value={tplCustomDates}
                    onChange={(e) => setTplCustomDates(e.target.value)}
                    placeholder="Comma-separated YYYY-MM-DD dates (e.g. 2026-12-10, 2026-12-14)"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSaveTemplate(false)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0D904F] text-white"
                  >
                    Save Template
                  </button>
                </div>
              </form>
            )}

            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                ))}
              </div>
            ) : activities.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No routine planned for {selectedDate}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add activities manually, copy from another day, or apply a saved template on the right.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.map((act, idx) => {
                  const isRunning = activeActivity?.id === act.id;
                  const checkedForCopy = selectedCopyIds.includes(act.id);
                  return (
                    <div key={act.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checkedForCopy}
                          onChange={(e) =>
                            setSelectedCopyIds((prev) =>
                              e.target.checked ? [...prev, act.id] : prev.filter((id) => id !== act.id)
                            )
                          }
                          aria-label={`Select ${act.title} for duplication`}
                          className="mt-1 rounded border-slate-300 text-[#0D904F] focus:ring-[#0D904F]"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                          style={{ backgroundColor: act.categoryColorSnapshot }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {act.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            <span>
                              {act.isUnscheduled
                                ? 'Unscheduled'
                                : `${formatClockTime(act.startTime, timeFmt)} – ${formatClockTime(act.endTime, timeFmt)}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDurationMinutes(act.plannedMinutes)}</span>
                            {act.actualSeconds > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#0D904F] dark:text-emerald-400">
                                  Logged {formatDurationSeconds(act.actualSeconds)}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{act.categoryNameSnapshot}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{act.priority}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize font-medium">{act.status}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pl-7 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move up"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 1)}
                          disabled={idx === activities.length - 1}
                          aria-label="Move down"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>

                        {!isRunning && act.status === 'planned' && (
                          <button
                            type="button"
                            onClick={() => startActivityTimer(act.id)}
                            title="Start timer"
                            className="p-1.5 rounded-md text-[#0D904F] dark:text-emerald-400 hover:bg-[#0D904F]/10"
                          >
                            <Play className="w-4 h-4" />
                          </button>
                        )}
                        {act.status !== 'completed' ? (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(act, 'completed')}
                            title="Mark completed"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#0D904F] hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(act, 'planned')}
                            title="Reopen as planned"
                            className="px-2 py-1 text-xs rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Reopen
                          </button>
                        )}
                        {act.status === 'planned' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(act, 'skipped')}
                            title="Skip"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <SkipForward className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingActivity(act);
                            setModalOpen(true);
                          }}
                          title="Edit"
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(act)}
                          title="Delete"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right: Copy Routine & Saved Templates */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Copy From Another Date
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Creates independent records on {selectedDate}. Editing them will never change the source date.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Source Date
              </label>
              <input
                type="date"
                value={copySourceDate}
                onChange={(e) => setCopySourceDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={replaceOnCopy}
                onChange={(e) => setReplaceOnCopy(e.target.checked)}
                className="rounded border-slate-300 text-[#0D904F] focus:ring-[#0D904F]"
              />
              <span>Replace existing activities on {selectedDate}</span>
            </label>
            <button
              type="button"
              onClick={handleCopyRoutine}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium"
            >
              <Copy className="w-4 h-4" />
              <span>Copy Routine to {selectedDate}</span>
            </button>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Routine Templates ({templates.length})
            </h2>

            {templates.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save any day’s routine as a template to reuse or repeat it across weekdays.
              </p>
            ) : (
              <div className="space-y-3">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{tpl.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {tpl.items.length} activities · Repeat: {tpl.repeatRule}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        aria-label={`Delete template ${tpl.title}`}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleApplyTemplate(tpl.id)}
                        className="flex-1 py-1.5 px-3 text-xs font-medium rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white whitespace-nowrap"
                      >
                        Apply to {selectedDate}
                      </button>
                      {tpl.repeatRule !== 'none' && (
                        <button
                          type="button"
                          onClick={() => handleGenerateRecurring(tpl.id)}
                          className="py-1.5 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Schedule Next 14d
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ActivityModal
        open={modalOpen}
        date={selectedDate}
        initialActivity={editingActivity}
        onClose={() => setModalOpen(false)}
        onSaved={loadData}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Activity"
        message={`Remove "${deleteTarget?.title}" from ${selectedDate}?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteActivity}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
