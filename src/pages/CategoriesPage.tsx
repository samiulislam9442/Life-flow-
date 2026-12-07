import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { format, subDays } from 'date-fns';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDurationMinutes } from '../lib/time.ts';
import type { Category, CategoryType } from '../types/lifeflow.ts';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from '../components/CategoryIcon.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';

const COLOR_PRESETS = [
  '#0D904F',
  '#0284C7',
  '#4F46E5',
  '#7C3AED',
  '#0D9488',
  '#059669',
  '#65A30D',
  '#D97706',
  '#DC2626',
  '#475569',
  '#64748B',
  '#78716C',
];

export function CategoriesPage() {
  const { categories, refreshCategories, todayStr, dataRevision, bumpRevision } = useAuth();
  const { showToast } = useToast();

  const [todayUsage, setTodayUsage] = useState<Map<string, number>>(new Map());
  const [weekUsage, setWeekUsage] = useState<Map<string, number>>(new Map());
  const [editing, setEditing] = useState<Category | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('BookOpen');
  const [color, setColor] = useState('#0D904F');
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState(60);
  const [type, setType] = useState<CategoryType>('productive');
  const [saving, setSaving] = useState(false);

  const loadCategoryReports = useCallback(async () => {
    try {
      const weekStart = format(subDays(new Date(`${todayStr}T12:00:00Z`), 6), 'yyyy-MM-dd');
      const [todayRes, weekRes] = await Promise.all([
        apiFetch<{ categoryBreakdown: Array<{ name: string; actualMinutes: number }> }>(
          `/api/analytics?startDate=${todayStr}&endDate=${todayStr}`
        ),
        apiFetch<{ categoryBreakdown: Array<{ name: string; actualMinutes: number }> }>(
          `/api/analytics?startDate=${weekStart}&endDate=${todayStr}`
        ),
      ]);
      setTodayUsage(new Map(todayRes.categoryBreakdown.map((c) => [c.name, c.actualMinutes])));
      setWeekUsage(new Map(weekRes.categoryBreakdown.map((c) => [c.name, c.actualMinutes])));
    } catch {
      // handled gracefully
    }
  }, [todayStr]);

  useEffect(() => {
    loadCategoryReports();
  }, [loadCategoryReports, dataRevision]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setIcon('BookOpen');
    setColor('#0D904F');
    setDailyTargetMinutes(60);
    setType('productive');
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description);
    setIcon(cat.icon);
    setColor(cat.color);
    setDailyTargetMinutes(cat.dailyTargetMinutes);
    setType(cat.type);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        icon,
        color,
        dailyTargetMinutes,
        type,
      };
      if (editing) {
        await apiFetch(`/api/categories/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('Category updated.', 'success');
      } else {
        await apiFetch('/api/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Category created.', 'success');
      }
      setModalOpen(false);
      await refreshCategories();
      bumpRevision();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save category', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/categories/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await refreshCategories();
      bumpRevision();
      showToast('Category archived. Historical activity records are preserved.', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete category', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Activity Categories ({categories.length})
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Organize your time, set daily targets, and track category-specific reports without losing past records.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white text-sm font-medium whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Category</span>
        </button>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const todayMins = todayUsage.get(cat.name) ?? 0;
          const weekMins = weekUsage.get(cat.name) ?? 0;
          const pct =
            cat.dailyTargetMinutes > 0
              ? Math.min(100, Math.round((todayMins / cat.dailyTargetMinutes) * 100))
              : 0;

          return (
            <article
              key={cat.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${cat.color}18`, color: cat.color }}
                  >
                    <CategoryIcon name={cat.icon} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                      {cat.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                      {cat.type} · Daily target {formatDurationMinutes(cat.dailyTargetMinutes)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(cat)}
                    aria-label={`Edit ${cat.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cat)}
                    aria-label={`Delete ${cat.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 min-h-[2rem]">
                {cat.description || 'No description provided.'}
              </p>

              <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">
                    Today: <strong className="text-slate-900 dark:text-slate-100">{formatDurationMinutes(todayMins)}</strong>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    7d total: <strong className="text-slate-900 dark:text-slate-100">{formatDurationMinutes(weekMins)}</strong>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: cat.color }}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Create / Edit Category Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {editing ? 'Edit Category' : 'Create Category'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Type
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CategoryType)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="productive">Productive</option>
                    <option value="personal">Personal</option>
                    <option value="rest">Rest</option>
                    <option value="distraction">Distraction</option>
                    <option value="neutral">Neutral</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Daily Target (min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={dailyTargetMinutes}
                    onChange={(e) => setDailyTargetMinutes(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Color
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Choose color ${c}`}
                      className={`w-6 h-6 rounded-full border-2 ${
                        color === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    aria-label="Custom color picker"
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Icon
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setIcon(ic)}
                      aria-label={`Select icon ${ic}`}
                      className={`p-2 rounded-lg border ${
                        icon === ic
                          ? 'border-[#0D904F] bg-[#0D904F]/10 text-[#0D904F]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      <CategoryIcon name={ic} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0D904F] hover:bg-[#0B7A43] text-white"
                >
                  {saving ? 'Saving...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={`Archive "${deleteTarget?.name}"? Existing activities and historical reports using this category will remain intact.`}
        confirmLabel="Delete Category"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
