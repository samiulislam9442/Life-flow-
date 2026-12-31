import { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { Activity, ActivityStatus } from '../types/lifeflow.ts';

const OPTIONS: { value: ActivityStatus; label: string; active: string }[] = [
  { value: 'completed', label: 'Completed', active: 'bg-[#0D904F] border-[#0D904F] text-white' },
  { value: 'partial', label: 'Partial', active: 'bg-amber-500 border-amber-500 text-white' },
  { value: 'missed', label: 'Not done', active: 'bg-red-600 border-red-600 text-white' },
];

export function StatusButtons({ activity }: { activity: Activity }) {
  const { bumpRevision } = useAuth();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  const choose = async (value: ActivityStatus) => {
    setSaving(true);
    try {
      // Clicking the selected option again resets it
      const status = activity.status === value ? 'planned' : value;
      await apiFetch(`/api/activities/${activity.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      bumpRevision();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update activity', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="group" aria-label={`Status for ${activity.title}`} className="flex flex-wrap gap-1">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={saving}
          aria-pressed={activity.status === o.value}
          onClick={() => choose(o.value)}
          className={`px-2 py-1 text-xs font-medium rounded-md border transition-colors disabled:opacity-50 ${
            activity.status === o.value
              ? o.active
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
