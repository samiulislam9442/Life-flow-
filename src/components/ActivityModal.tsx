import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { Activity, ActivityPriority } from '../types/lifeflow.ts';

const formSchema = z.object({
  title: z.string().trim().min(1, 'Activity title is required').max(140),
  description: z.string().trim().max(400),
  categoryId: z.string().min(1, 'Please choose a category'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid start time'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid end time'),
  priority: z.enum(['low', 'medium', 'high']),
  notes: z.string().trim().max(500),
  isUnscheduled: z.boolean(),
});

interface ActivityModalProps {
  open: boolean;
  date: string;
  initialActivity?: Activity | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ActivityModal({ open, date, initialActivity, onClose, onSaved }: ActivityModalProps) {
  const { categories, settings, bumpRevision } = useAuth();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [priority, setPriority] = useState<ActivityPriority>('medium');
  const [notes, setNotes] = useState('');
  const [isUnscheduled, setIsUnscheduled] = useState(false);
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAllowOverlap(false);
    if (initialActivity) {
      setTitle(initialActivity.title);
      setDescription(initialActivity.description);
      setCategoryId(initialActivity.categoryId);
      setStartTime(initialActivity.startTime);
      setEndTime(initialActivity.endTime);
      setPriority(initialActivity.priority);
      setNotes(initialActivity.notes);
      setIsUnscheduled(initialActivity.isUnscheduled);
    } else {
      setTitle('');
      setDescription('');
      setCategoryId(categories[0]?.id || '');
      const defStart = settings?.defaultStartTime || '09:00';
      const [h, m] = defStart.split(':').map(Number);
      const nextH = Math.min(23, h + 1);
      setStartTime(defStart);
      setEndTime(`${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      setPriority('medium');
      setNotes('');
      setIsUnscheduled(false);
    }
  }, [open, initialActivity, categories, settings]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = formSchema.safeParse({
      title,
      description,
      categoryId,
      startTime,
      endTime,
      priority,
      notes,
      isUnscheduled,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check form inputs');
      return;
    }

    if (!isUnscheduled && endTime <= startTime) {
      setError('End time must be after start time.');
      return;
    }

    setSaving(true);
    try {
      if (initialActivity) {
        await apiFetch(`/api/activities/${initialActivity.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...parsed.data, allowOverlap }),
        });
        showToast('Activity updated.', 'success');
      } else {
        await apiFetch('/api/activities', {
          method: 'POST',
          body: JSON.stringify({ ...parsed.data, date, allowOverlap }),
        });
        showToast('Activity added to schedule.', 'success');
      }
      bumpRevision();
      onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save activity.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-modal-title"
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 id="activity-modal-title" className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {initialActivity ? 'Edit Activity' : `Add Activity (${date})`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="px-3.5 py-2.5 text-sm rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 space-y-2">
              <p>{error}</p>
              {error.toLowerCase().includes('overlap') && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowOverlap}
                    onChange={(e) => setAllowOverlap(e.target.checked)}
                    className="rounded border-slate-300 text-[#0D904F] focus:ring-[#0D904F]"
                  />
                  <span>Save anyway as an overlapping activity</span>
                </label>
              )}
            </div>
          )}

          <div>
            <label htmlFor="act-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Activity Title
            </label>
            <input
              id="act-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Linear Algebra Problem Set"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="act-cat" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                id="act-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="act-priority" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                id="act-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as ActivityPriority)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isUnscheduled}
              onChange={(e) => setIsUnscheduled(e.target.checked)}
              className="rounded border-slate-300 text-[#0D904F] focus:ring-[#0D904F]"
            />
            <span>Unscheduled / flexible activity</span>
          </label>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="act-start" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Time
              </label>
              <input
                id="act-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
              />
            </div>

            <div>
              <label htmlFor="act-end" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Time
              </label>
              <input
                id="act-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="act-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <input
              id="act-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional target or focus details"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
            />
          </div>

          <div>
            <label htmlFor="act-notes" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <textarea
              id="act-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional preparation notes or links"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0D904F]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : initialActivity ? 'Save Changes' : 'Add Activity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
